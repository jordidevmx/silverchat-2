// Global call state (7.1). Single active call per client (L12); LiveKit
// handles and tracks live here so modals and hooks share one source of truth.
// Group calls keep one entry per remote participant, keyed by LiveKit identity
// (the user id), so the grid, the audio mixer and the speaker toggle all read
// the same map.
import type { LocalAudioTrack, LocalVideoTrack, Room } from "livekit-client";
import { create } from "zustand";
import { ringDeadlineFrom } from "../lib/callState.ts";
import {
  type CallMediaState,
  type CallMember,
  type CallParticipant,
  type CallPhase,
  type CallScope,
  type CallType,
  type MediaAvailability,
  type MediaDevice,
  type MediaDiagnosis,
  type PendingCall,
  RING_TIMEOUT_MS,
} from "../types.ts";

export type { CallParticipant };

export interface ActiveCall {
  id: string;
  chatId: string;
  type: CallType;
  scope: CallScope;
  /** Group name or peer name, resolved when the call is entered. */
  title: string;
  /** Group avatar for the outgoing ring; null for direct calls. */
  avatarUrl?: string | null;
  roomName: string;
  initiatorId: string | null;
}

const defaults = {
  busyPeer: null as CallParticipant | null,
  phase: "idle" as CallPhase,
  call: null as ActiveCall | null,
  other: null as CallParticipant | null,
  selfId: null as string | null,
  /** Remote participants only; self media lives in the local* fields below. */
  participants: {} as Record<string, CallMember>,
  room: null as Room | null,
  localVideoTrack: null as LocalVideoTrack | null,
  localAudioTrack: null as LocalAudioTrack | null,
  isMicEnabled: true,
  isCameraEnabled: false,
  isSpeakerOn: true,
  /** Local capture truth. "unknown" until the call resolves it; a failed
   * publish sets isMicEnabled/isCameraEnabled false and the cause here. */
  media: {
    mic: "unknown",
    camera: "unknown",
    cameraConnecting: false,
    diagnosis: {},
    preferred: {},
    help: null,
  } as CallMediaState,
  /** A start/join the user could not complete because of media. */
  pendingCall: null as PendingCall | null,
  isMinimized: false,
  floatingVideoClosed: false,
  answeredAt: null as string | null,
  /** Monotonic deadline (performance.now()) for the ring window, so wall-clock
   * changes cannot shorten or extend it. See ringDeadlineFrom. */
  ringDeadline: null as number | null,
  /** Transient status line (the app has no toast system; same role="status"
   * pattern as ChatSettingsNotice). Cleared by the renderer after a timeout. */
  note: null as string | null,
};

type CallStore = typeof defaults;

export const useCallStore = create<CallStore>(() => ({ ...defaults }));

/** Back to idle. Callers disconnect the LiveKit room first (9.4) so no media
 * stream outlives the state reset. */
export function resetCallStore() {
  useCallStore.setState({ ...defaults, note: useCallStore.getState().note });
}

/** Reset only when the given call is still the active one. Every post-await
 * path uses this so a lost race cannot wipe out a newly arrived call
 * (Guardian round 2, AUD-003). */
export function resetCallStoreIfCurrent(callId: string): void {
  if (useCallStore.getState().call?.id !== callId) return;
  resetCallStore();
}

/** Set the transient status note. */
export function notifyCall(note: string | null) {
  useCallStore.setState({ note });
}

/** Record how a local device is doing without disturbing the other one. */
export function setMediaAvailability(device: MediaDevice, value: MediaAvailability) {
  const { media } = useCallStore.getState();
  useCallStore.setState({ media: { ...media, [device]: value } });
}

/** Store the precise cause for one device, so the guide opens with it. */
export function setMediaDiagnosis(device: MediaDevice, value: MediaDiagnosis) {
  const { media } = useCallStore.getState();
  useCallStore.setState({
    media: { ...media, diagnosis: { ...media.diagnosis, [device]: value } },
  });
}

/** Remember (or clear) the input that actually worked, per device. */
export function setPreferredDevice(device: MediaDevice, deviceId: string | undefined) {
  const { media } = useCallStore.getState();
  const preferred = { ...media.preferred };
  if (deviceId) preferred[device] = deviceId;
  else delete preferred[device];
  useCallStore.setState({ media: { ...media, preferred } });
}

/** Open the step-by-step guide for one device. Consent mode shows the
 * friendly pre-permission card instead of the error framing. */
export function openMediaHelp(device: MediaDevice, mode?: "consent") {
  const { media } = useCallStore.getState();
  useCallStore.setState({
    media: { ...media, help: mode ? { device, mode } : { device } },
  });
}

export function closeMediaHelp() {
  const { media } = useCallStore.getState();
  if (!media.help) return;
  useCallStore.setState({ media: { ...media, help: null } });
}

/** Remember (or clear) the call a media failure interrupted. */
export function setPendingCall(pending: PendingCall | null) {
  useCallStore.setState({ pendingCall: pending });
}

/** Minimize the active call so the user can navigate the app freely. */
export function minimizeActiveCall() {
  useCallStore.setState({ isMinimized: true, floatingVideoClosed: false });
}

/** Return the active call to the fullscreen modal. */
export function maximizeActiveCall() {
  useCallStore.setState({ isMinimized: false, floatingVideoClosed: false });
}

/** Collapse the floating video window into the top banner without hanging up. */
export function closeFloatingCallWindow() {
  useCallStore.setState({ floatingVideoClosed: true });
}

/** Merge a patch into one remote participant, creating the entry if needed. */
export function upsertParticipant(identity: string, patch: Partial<CallMember>) {
  const state = useCallStore.getState();
  const current: CallMember = state.participants[identity] ?? {
    id: identity,
    profile: null,
    videoTrack: null,
    audioTrack: null,
    cameraOn: false,
    micMuted: false,
    audioLevel: 0,
    joinedAt: Date.now(),
  };
  useCallStore.setState({
    participants: { ...state.participants, [identity]: { ...current, ...patch } },
  });
}

export function removeParticipant(identity: string) {
  const state = useCallStore.getState();
  if (!state.participants[identity]) return;
  const next = { ...state.participants };
  delete next[identity];
  useCallStore.setState({ participants: next });
}

/** Replace the whole remote map (used by room teardown). */
export function clearParticipants() {
  useCallStore.setState({ participants: {} });
}

/** Enter the incoming-ringing phase with the resolved peer profile. The ring
 * window comes from the server verdict, not from a local clock comparison. */
export function enterIncomingCall(
  call: ActiveCall,
  other: CallParticipant,
  expiresInMs: number,
  selfId: string | null = null,
) {
  const { media } = useCallStore.getState();
  useCallStore.setState({
    ...defaults,
    phase: "incoming-ringing",
    call,
    other,
    selfId,
    ringDeadline: ringDeadlineFrom(expiresInMs),
    media: { ...defaults.media, preferred: media.preferred },
  });
}

/** Enter the outgoing-ringing phase after start_call succeeded. */
export function enterOutgoingCall(
  call: ActiveCall,
  other: CallParticipant,
  selfId: string | null = null,
) {
  const { media } = useCallStore.getState();
  useCallStore.setState({
    ...defaults,
    phase: "outgoing-ringing",
    call,
    other,
    selfId,
    ringDeadline: ringDeadlineFrom(RING_TIMEOUT_MS),
    media: { ...defaults.media, preferred: media.preferred },
  });
}
