// Prompt #12 — shared call types. DB column types for decline_reason /
// ended_reason / "ended" status are added by migration
// 20261116120000_calls_enhancements.sql; the generated database.ts lags
// behind until `pnpm db:types` runs against a migrated environment.
import type { RemoteAudioTrack, RemoteVideoTrack } from "livekit-client";

export type CallType = "voice" | "video";

/** Local capture device the recovery flow can fix. */
export type MediaDevice = "mic" | "camera";

/** Browser family used to pick the permission-recovery recipe. */
export type BrowserFamily =
  | "chrome"
  | "brave"
  | "edge"
  | "firefox"
  | "safari"
  | "samsung"
  | "other";

/** Operating-system family used to pick system-privacy steps. */
export type OsFamily = "windows" | "macos" | "linux" | "android" | "ios" | "other";

/** Why a local capture device is (or is not) usable. "unknown" belongs to the
 * store only: detection always resolves to a definite value. "silent" means
 * the device opened and published but no sound reached the analyser. */
export type MediaAvailability =
  | "ok"
  | "blocked"
  | "missing"
  | "busy"
  | "unsupported"
  | "silent"
  | "unknown";

/** Precise failing layer, richer than the coarse MediaAvailability. */
export type MediaDiagnosisCause =
  | "ok"
  | "insecure"
  | "unsupported"
  | "blocked"
  | "os-blocked"
  | "no-device"
  | "device-missing"
  | "busy"
  | "constraints"
  | "silent"
  | "unknown";

/** One immutable diagnosis shared by the guide, the store and support logs. */
export interface MediaDiagnosis {
  device: MediaDevice;
  cause: MediaDiagnosisCause;
  permission: PermissionState | "unknown";
  permissionUnknown: boolean;
  secure: boolean;
  supported: boolean;
  inputs: number;
  enumerated: boolean;
  labels: string[];
  errorName?: string;
  errorMessage?: string;
  browser: BrowserFamily;
  os: OsFamily;
  standalone: boolean;
  active: boolean;
}

/** Local media truth shared by every call surface. "unknown" means the call
 * has not resolved this device yet; the UI must not claim either state. */
export interface CallMediaState {
  mic: MediaAvailability;
  camera: MediaAvailability;
  /** True only while a camera publish/toggle is in flight. "unknown" alone
   * means "not attempted yet" (a voice call never publishes the camera). */
  cameraConnecting: boolean;
  /** Precise diagnosis per device, filled by start/publish/toggle failures. */
  diagnosis: { mic?: MediaDiagnosis; camera?: MediaDiagnosis };
  /** Device that actually worked last, so a resume avoids the broken default. */
  preferred: { mic?: string; camera?: string };
  /** Open step-by-step guide target, if any. Consent mode asks for permission
   * with a friendly card before any getUserMedia call. */
  help: { device: MediaDevice; mode?: "consent" } | null;
}

/** A call the user tried to start or join but could not because of media.
 * Kept so a successful recovery can continue without losing the selection. */
export type PendingCall =
  | {
      kind: "start";
      chatId: string;
      type: CallType;
      memberIds?: string[];
      /** Input that worked during recovery; the resume probes it first. */
      deviceId?: string;
    }
  | {
      kind: "join";
      callId: string;
      chatId: string;
      type: CallType;
      title: string;
      deviceId?: string;
    };

/** Chat shape of a call: direct/self calls keep the two-person flow, group
 * calls use the participant model. */
export type CallScope = "direct" | "group" | "self";

/** Server-side state of one participant row (`call_participants.state`). */
export type ParticipantState = "ringing" | "joined" | "left" | "declined" | "missed";

/** One remote participant as the call surfaces render it. */
export interface CallMember {
  id: string;
  profile: CallParticipant | null;
  videoTrack: RemoteVideoTrack | null;
  audioTrack: RemoteAudioTrack | null;
  cameraOn: boolean;
  micMuted: boolean;
  audioLevel: number;
  joinedAt: number | null;
}

export type CallPhase = "idle" | "incoming-ringing" | "outgoing-ringing" | "answered" | "ending";

/** Client view of the status column, including the newly added "ended". */
export type CallStatus =
  | "ringing"
  | "answered"
  | "ended"
  | "missed"
  | "declined"
  | "canceled"
  | "failed";

/** Immutable ring window from the locked decisions (L1): the frontend gives
 * up at 15s; the cleanup_stale_calls cron sweeps leftovers after 20s. */
export const RING_TIMEOUT_MS = 15_000;

/** A verdict with less window left than this never renders: the modal would
 * flash for a frame and vanish, which reads as a glitch, not a call. */
export const MIN_RING_MS = 1_000;

/** One row of answerable_incoming_calls(): the server's verdict on a call.
 * The function only returns rows that are still ringing, still inside the
 * ring window and not originated by me, so the client never compares
 * started_at with its own clock. */
export interface IncomingCallVerdict {
  id: string;
  chat_id: string;
  initiator_id: string | null;
  type: CallType;
  started_at: string;
  livekit_room_name: string;
  /** Remaining ring window measured on the server's now(). */
  expires_in_ms: number;
  /** Chat shape and title, so a group ring renders without another round trip.
   * The RPC mirrors the full chat_type enum; community chats never start calls,
   * but a legacy row must still map to the direct surface. */
  chat_type?: CallScope | "community_chat";
  chat_name?: string | null;
}

/** Peer profile subset shared by the store, hooks and log. */
export interface CallParticipant {
  id: string;
  username?: string | null;
  display_name?: string | null;
  avatar_url?: string | null;
  last_seen_at?: string | null;
}

/** Column patch applied to the calls table. Mirrors the generated Update
 * shape for the lifecycle columns; kept explicit so the state helpers do not
 * depend on the generated file. */
export interface CallPatch {
  status?: CallStatus;
  decline_reason?: string;
  ended_reason?: string;
  ended_at?: string;
  answered_at?: string;
  duration_seconds?: number;
}

export type IncomingDecision =
  | { kind: "ignore"; reason: "expired" }
  | { kind: "busy-reject" }
  | { kind: "ring"; expiresInMs: number };
