// LiveKit room connection lifecycle (13), extracted from useLiveKitRoom so
// the disposed-attempt guards (AUD-003, round 4) are unit-testable: the hook
// supplies the real Room/token implementations, tests inject fakes, and this
// module never imports livekit-client at runtime (types only).
//
// Group calls keep one store entry per remote participant keyed by LiveKit
// identity (the user id). Every event below is per-attempt: a disposed attempt
// never writes the map of its replacement.
import type {
  LocalAudioTrack,
  LocalVideoTrack,
  RemoteAudioTrack,
  RemoteVideoTrack,
  Room,
} from "livekit-client";
import {
  clearParticipants,
  removeParticipant,
  setPreferredDevice,
  upsertParticipant,
  useCallStore,
} from "../stores/callStore.ts";
import type { MediaAvailability, MediaDiagnosis } from "../types.ts";
import { diagnoseMedia, toAvailability } from "./mediaDiagnosis.ts";

/** Structural shape of the livekit-client Room surface this module uses.
 * The real Room satisfies it; tests pass a fake. Event names and track
 * source keys are the library's string values ("trackSubscribed",
 * "microphone", …). */
export interface RoomLike {
  on(event: string, cb: (...args: never[]) => void): RoomLike;
  connect(url: string, token: string): Promise<void>;
  disconnect(): Promise<void>;
  /** Present on the real Room; optional so tests can omit it. */
  switchActiveDevice?(kind: "audioinput" | "videoinput", deviceId: string): Promise<unknown>;
  localParticipant: {
    identity: string;
    setMicrophoneEnabled(enabled: boolean): Promise<unknown>;
    setCameraEnabled(enabled: boolean): Promise<unknown>;
    getTrackPublication(source: string): { track?: unknown } | undefined;
  };
  /** Present on the real Room; optional so tests can omit it. */
  remoteParticipants?: Map<
    string,
    {
      identity: string;
      getTrackPublication?(source: string): { track?: unknown } | undefined;
    }
  >;
}

export interface RoomConnectionDeps {
  fetchToken: (callId: string) => Promise<{ token: string; url?: string | null }>;
  createRoom: () => RoomLike;
  /** Invoked when the LIVE attempt loses its socket or fails to connect. */
  onNetworkLost: () => void;
}

interface ParticipantLike {
  identity: string;
}
interface TrackLike {
  kind?: string;
}
interface PublicationLike {
  track?: unknown;
  kind?: string;
  videoTrack?: unknown;
}
interface SpeakerLike {
  identity: string;
  audioLevel: number;
}

/** Publish local media without letting a denied or missing device end the
 * call: the room stays connected in listen-only mode and the caller records
 * why, so the UI can guide the user. A stale preferred device falls back to
 * the default instead of failing. */
async function publishTrack(
  room: RoomLike,
  device: "mic" | "camera",
  deviceId?: string,
  isDisposed?: () => boolean,
): Promise<{ status: MediaAvailability; diagnosis?: MediaDiagnosis }> {
  if (deviceId && typeof room.switchActiveDevice === "function") {
    try {
      await room.switchActiveDevice(device === "mic" ? "audioinput" : "videoinput", deviceId);
    } catch (error) {
      console.warn("[call-media] preferred device is no longer available", error);
      if (!isDisposed?.()) setPreferredDevice(device, undefined);
    }
  }
  try {
    if (device === "mic") await room.localParticipant.setMicrophoneEnabled(true);
    else await room.localParticipant.setCameraEnabled(true);
    return { status: "ok" };
  } catch (error) {
    const diagnosis = await diagnoseMedia(device, {}, { active: false, error });
    return { status: toAvailability(diagnosis), diagnosis };
  }
}

/** Start the room connection for a call. Returns the dispose function the
 * effect cleanup must call. AUD-003 (rounds 4-5): StrictMode — and any
 * remount with the same call id — runs two attempts sharing ONE call id,
 * so a call-id ownership check alone cannot tell a disposed attempt from
 * the live one. Every late callback (disconnected, media events, connect
 * failure), every post-await step and every publish checks the per-attempt
 * `disposed` flag: a disposed attempt never tears down its replacement,
 * never reports network_lost, never attaches or clears media state, never
 * starts another publish, and never overwrites the store's room. */
export function startRoomConnection(
  callId: string,
  mode: "voice" | "video",
  deps: RoomConnectionDeps,
): () => void {
  const { fetchToken, createRoom, onNetworkLost } = deps;
  let room: RoomLike | null = null;
  let disposed = false;
  // One disconnect per room: the effect cleanup and the disposed unwind
  // paths below may both run for the same room (whichever lands first);
  // Room.disconnect() twice is harmless but the second call is noise.
  let roomTornDown = false;
  const ownsStore = () => useCallStore.getState().call?.id === callId;

  const teardownRoom = async () => {
    if (!room || roomTornDown) return;
    roomTornDown = true;
    await room.disconnect();
    // The store may already have been reset or claimed by a replacement; only
    // release fields that still belong to this attempt.
    if (useCallStore.getState().room !== (room as Room)) return;
    useCallStore.setState((state) => ({
      room: null,
      localAudioTrack: null,
      localVideoTrack: null,
      isMicEnabled: false,
      isCameraEnabled: false,
      media: { ...state.media, cameraConnecting: false },
    }));
  };

  const connect = async () => {
    const { token, url } = await fetchToken(callId);
    if (disposed) return;
    if (!url) throw new Error("LiveKit URL missing");

    room = createRoom();

    // Reset the map BEFORE connecting: media events for participants already
    // in the room (or arriving while the publishes settle) must not be lost.
    clearParticipants();

    room
      .on("participantConnected", (participant: ParticipantLike) => {
        if (disposed) return;
        upsertParticipant(participant.identity, { joinedAt: Date.now() });
      })
      .on("participantDisconnected", (participant: ParticipantLike) => {
        if (disposed) return;
        removeParticipant(participant.identity);
      })
      .on(
        "trackSubscribed",
        (track: TrackLike, _publication: PublicationLike, participant: ParticipantLike) => {
          // AUD-003 (round 5): media events of a disposed attempt must never
          // reach the store — a late video subscription from the old room
          // would overwrite the replacement's tracks.
          if (disposed) return;
          if (track.kind === "video") {
            upsertParticipant(participant.identity, {
              videoTrack: track as RemoteVideoTrack,
              cameraOn: true,
              joinedAt: Date.now(),
            });
          } else if (track.kind === "audio") {
            upsertParticipant(participant.identity, {
              audioTrack: track as RemoteAudioTrack,
              joinedAt: Date.now(),
            });
          }
        },
      )
      .on("trackMuted", (publication: PublicationLike, participant: ParticipantLike) => {
        if (disposed) return;
        if (participant.identity === room?.localParticipant.identity) return;
        if (publication.kind === "audio" || publication.track === undefined) {
          upsertParticipant(participant.identity, { micMuted: true });
        }
        if (publication.track && (publication.track as TrackLike).kind === "video") {
          upsertParticipant(participant.identity, { videoTrack: null, cameraOn: false });
        }
      })
      .on("trackUnmuted", (publication: PublicationLike, participant: ParticipantLike) => {
        if (disposed) return;
        if (participant.identity === room?.localParticipant.identity) return;
        if (publication.kind === "audio") {
          upsertParticipant(participant.identity, { micMuted: false });
        }
        if (publication.videoTrack) {
          upsertParticipant(participant.identity, {
            videoTrack: publication.videoTrack as RemoteVideoTrack,
            cameraOn: true,
          });
        }
      })
      .on(
        "trackUnsubscribed",
        (track: TrackLike, _publication: PublicationLike, participant: ParticipantLike) => {
          // AUD-003 (round 5): the probe interleaving — the old room's late
          // unsubscription nulled the replacement's video. Store writes are
          // per-attempt; the track's own detach still runs so the disposed
          // room cleans up its own DOM element.
          if (!disposed && participant) {
            if (track.kind === "video") {
              upsertParticipant(participant.identity, { videoTrack: null, cameraOn: false });
            }
            if (track.kind === "audio") {
              upsertParticipant(participant.identity, { audioTrack: null, micMuted: true });
            }
          }
          (track as { detach?: () => void }).detach?.();
        },
      )
      .on("activeSpeakersChanged", (speakers: SpeakerLike[]) => {
        // AUD-003 (round 5): a disposed attempt must not drive the
        // replacement's waveforms.
        if (disposed) return;
        const localIdentity = room?.localParticipant.identity;
        const levels = new Map(
          speakers
            .filter((speaker) => speaker.identity !== localIdentity)
            .map((speaker) => [speaker.identity, Math.round((speaker.audioLevel ?? 0) * 100)]),
        );
        for (const identity of Object.keys(useCallStore.getState().participants)) {
          upsertParticipant(identity, { audioLevel: levels.get(identity) ?? 0 });
        }
      })
      .on("disconnected", () => {
        // Intentional cleanup disconnects fire this too: a disposed attempt
        // (own teardown, or the loser of a same-id remount) must never
        // report network_lost (AUD-003, round 4).
        if (disposed) return;
        // Only when THIS call still owns the store (AUD-003, round 3): a
        // late callback after the modal unmounted and a new call took over
        // must never tear down the new call.
        if (!ownsStore()) return;
        onNetworkLost();
      });

    await room.connect(url, token);
    if (disposed) {
      await teardownRoom();
      return;
    }

    // Seed participants that were already in the room: LiveKit does not emit
    // participantConnected for everyone present in the join response.
    for (const participant of room.remoteParticipants?.values() ?? []) {
      upsertParticipant(participant.identity, { joinedAt: Date.now() });
      const camera = participant.getTrackPublication?.("camera")?.track;
      const microphone = participant.getTrackPublication?.("microphone")?.track;
      if (camera) {
        upsertParticipant(participant.identity, {
          videoTrack: camera as RemoteVideoTrack,
          cameraOn: true,
        });
      }
      if (microphone) {
        upsertParticipant(participant.identity, {
          audioTrack: microphone as RemoteAudioTrack,
        });
      }
    }

    // Publish order matters on Safari: mic first, then camera (L-decision).
    // Claim the store before publishing so a failed device can be retried
    // against the live room; teardown releases it if this attempt is disposed.
    const localIdentity = room.localParticipant.identity;
    useCallStore.setState((state) => ({
      room: room as Room,
      selfId: localIdentity,
      isMicEnabled: false,
      isCameraEnabled: false,
      media: { ...state.media, cameraConnecting: mode === "video" },
    }));

    const preferred = useCallStore.getState().media.preferred;
    const micResult = await publishTrack(room, "mic", preferred.mic, () => disposed);
    // AUD-003 (round 5): check between the publishes too — the probe caught
    // a disposed attempt requesting an obsolete camera enable. A disposed
    // room unwinds without ever starting the camera.
    if (disposed) {
      await teardownRoom();
      return;
    }
    const cameraResult =
      mode === "video"
        ? await publishTrack(room, "camera", preferred.camera, () => disposed)
        : null;
    // Re-check after the awaited publishes: the effect may have been
    // disposed meanwhile; a disposed room must never claim the store.
    if (disposed) {
      await teardownRoom();
      return;
    }

    useCallStore.setState((state) => {
      const diagnosis = { ...state.media.diagnosis };
      if (micResult.diagnosis) diagnosis.mic = micResult.diagnosis;
      else if (micResult.status === "ok") delete diagnosis.mic;
      if (cameraResult?.diagnosis) diagnosis.camera = cameraResult.diagnosis;
      else if (cameraResult?.status === "ok") delete diagnosis.camera;
      // A voice call does not publish the camera at connect, but the user can
      // toggle it on while the mic publish is still settling. Keep that newer
      // camera truth instead of overwriting it with connect-time defaults.
      const cameraPublished = cameraResult?.status === "ok";
      return {
        localAudioTrack:
          micResult.status === "ok"
            ? ((room?.localParticipant.getTrackPublication("microphone")?.track as
                | LocalAudioTrack
                | undefined) ?? null)
            : null,
        localVideoTrack:
          cameraResult === null
            ? state.localVideoTrack
            : cameraPublished
              ? ((room?.localParticipant.getTrackPublication("camera")?.track as
                  | LocalVideoTrack
                  | undefined) ?? null)
              : null,
        isMicEnabled: micResult.status === "ok",
        isCameraEnabled: cameraResult === null ? state.isCameraEnabled : cameraPublished,
        media: {
          ...state.media,
          mic: micResult.status,
          camera: cameraResult === null ? state.media.camera : cameraResult.status,
          cameraConnecting: cameraResult === null ? state.media.cameraConnecting : false,
          diagnosis,
        },
      };
    });
  };

  connect().catch((error) => {
    console.error("[useLiveKitRoom]", error);
    // AUD-003 (round 4): a disposed attempt's late failure belongs to a
    // room that was already torn down — never hang up the replacement.
    if (disposed) return;
    // Same ownership guard as the Disconnected handler: a failure surfaced
    // after a newer call claimed the store belongs to a stale room.
    if (!ownsStore()) return;
    onNetworkLost();
  });

  return () => {
    disposed = true;
    void teardownRoom();
  };
}
