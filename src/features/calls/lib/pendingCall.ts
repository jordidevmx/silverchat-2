// Pure hand-off from a completed repair to the resumed pending call.
import type { PendingCall } from "../types.ts";

export function pendingStartDevice(
  pending: PendingCall,
  outcome?: { deviceId?: string },
): string | undefined {
  if (pending.kind !== "start") return undefined;
  return outcome?.deviceId ?? pending.deviceId;
}
