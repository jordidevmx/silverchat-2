// Pure hand-off from a completed repair to the resumed pending call.
import type { CallType, PendingCall } from "../types.ts";

export function pendingStartDevice(
  pending: PendingCall,
  outcome?: { deviceId?: string },
): string | undefined {
  if (pending.kind !== "start") return undefined;
  return outcome?.deviceId ?? pending.deviceId;
}

/** A combo repair proved the camera works too: the resumed call starts as
 * video. A join keeps the server-owned call type; the camera is available
 * mid-call. */
export function pendingStartType(pending: PendingCall, outcome?: { camera?: boolean }): CallType {
  if (pending.kind === "start" && outcome?.camera) return "video";
  return pending.type;
}
