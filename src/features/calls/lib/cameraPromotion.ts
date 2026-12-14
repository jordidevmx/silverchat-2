// Pure guards for mid-call camera toggle resolution, control readiness and
// voice-to-video promotion. Keeps stale rooms/calls and absent camera
// publications from mutating store state or invoking mark_call_video.
import type { MediaAvailability } from "../types.ts";
import { isMediaFailure } from "./mediaAccess.ts";

export interface CameraToggleResolutionInput {
  next: boolean;
  callId: string | null | undefined;
  expectedRoom: unknown;
  currentRoom: unknown;
  currentCallId: string | null | undefined;
  currentPhase: string;
  publishedVideoTrack: unknown | null | undefined;
}

export interface CameraToggleResolution {
  stale: boolean;
  isCameraEnabled: boolean;
  hasTrack: boolean;
  shouldPromoteToVideo: boolean;
}

export function resolveCameraToggle(input: CameraToggleResolutionInput): CameraToggleResolution {
  const stale =
    !input.expectedRoom ||
    !input.callId ||
    input.currentRoom !== input.expectedRoom ||
    input.currentCallId !== input.callId;
  if (stale) {
    return {
      stale: true,
      isCameraEnabled: false,
      hasTrack: false,
      shouldPromoteToVideo: false,
    };
  }
  const hasTrack = Boolean(input.next && input.publishedVideoTrack);
  return {
    stale: false,
    isCameraEnabled: hasTrack,
    hasTrack,
    shouldPromoteToVideo: hasTrack && input.currentPhase === "answered",
  };
}

export type CameraControlState = "pending" | "blocked" | "ready";

/** Resolve the camera button state from the explicit in-flight flag plus the
 * last resolved availability. "unknown" means the camera was never attempted
 * (a voice call does not publish it), so the button must stay actionable. */
export function cameraControlState(
  availability: MediaAvailability,
  connecting: boolean,
): CameraControlState {
  if (connecting) return "pending";
  if (isMediaFailure(availability)) return "blocked";
  return "ready";
}
