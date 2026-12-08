// Call lifecycle actions (9). Every write goes through the participant RPCs:
// the client can no longer touch `calls` or `call_participants`, and the
// server owns the conditional transitions and lost-race reconciliation that
// used to live here.
import { supabase } from "@/lib/supabase";
import { canFinishLocally } from "../lib/callState";
import { resetCallStore, resetCallStoreIfCurrent, useCallStore } from "../stores/callStore";
import {
  invokeDeclineCall,
  invokeJoinCall,
  invokeLeaveCall,
  invokeMarkCallVideo,
} from "./callRpc.ts";

export type CallActionOutcome = "ok" | "permission" | "full" | "error";

export function isPermissionError(error: unknown): boolean {
  const name = (error as { name?: string } | null)?.name ?? "";
  return name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError";
}

export async function requestCallPermissions(
  video: boolean,
): Promise<"ok" | "permission" | "error"> {
  try {
    // L6: permissions BEFORE connecting to LiveKit, so denied access never
    // reaches token minting or the calls table.
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video });
    // Tracks are released immediately; LiveKit re-acquires its own.
    stream.getTracks().forEach((track) => {
      track.stop();
    });
    return "ok";
  } catch (error) {
    return isPermissionError(error) ? "permission" : "error";
  }
}

/** Promote an answered voice call to video the first time the camera is
 * enabled mid-call. Idempotent on the server; the terminal event then records
 * the call as video, matching what the participants actually saw. */
export async function markCallVideo(callId: string): Promise<boolean> {
  const { error } = await invokeMarkCallVideo(supabase, callId);
  if (error) {
    console.error("[calls] mark_call_video failed", error);
    return false;
  }
  return true;
}

/** Incoming side accepts (9.1): permissions → join_call → answered phase. */
export async function acceptIncomingCall(): Promise<CallActionOutcome> {
  const state = useCallStore.getState();
  if (state.phase !== "incoming-ringing" || !state.call) return "ok";
  const granted = await requestCallPermissions(state.call.type === "video");
  if (granted !== "ok") return granted;

  const callId = state.call.id;
  const { error } = await invokeJoinCall(supabase, callId);
  if (error) {
    // Canceled or swept: unwind silently. Full is actionable, so report it.
    resetCallStoreIfCurrent(callId);
    return /full/i.test(error.message) ? "full" : "ok";
  }
  const answeredAt = new Date().toISOString();
  useCallStore.setState({
    phase: "answered",
    answeredAt,
    isCameraEnabled: state.call.type === "video",
  });
  return "ok";
}

/** Incoming side declines (8): reason is "declined" (user) or "missed" (15s timeout). */
export async function declineIncomingCall(
  reason: "declined" | "missed" = "declined",
): Promise<CallActionOutcome> {
  const state = useCallStore.getState();
  if (state.phase !== "incoming-ringing" || !state.call) return "ok";
  useCallStore.setState({ phase: "ending" });
  const callId = state.call.id;
  const { error } = await invokeDeclineCall(supabase, callId, reason);
  resetCallStoreIfCurrent(callId);
  return error ? "error" : "ok";
}

/** Local user leaves the call (9.4). LiveKit disconnects first (no orphaned
 * media), then leave_call removes the participant and ends the call if it was
 * the last one inside. */
export async function hangupActiveCall(
  reason: "hangup" | "peer_hangup" | "network_lost" | "timeout" = "hangup",
): Promise<CallActionOutcome> {
  const state = useCallStore.getState();
  if (!state.call || !canFinishLocally(state.phase)) {
    resetCallStore();
    return "ok";
  }
  const callId = state.call.id;
  useCallStore.setState({ phase: "ending" });
  try {
    await state.room?.disconnect();
  } catch {
    // Already disconnected (peer race or network drop); the RPC still applies.
  }
  const { error } = await invokeLeaveCall(supabase, callId, reason);
  if (error) {
    console.error("[calls] leave_call failed", error);
  }
  resetCallStoreIfCurrent(callId);
  return error ? "error" : "ok";
}

/** Busy auto-reject (L12): silent decline, no modal is ever rendered. */
export async function busyRejectCall(callId: string): Promise<void> {
  const { error } = await invokeDeclineCall(supabase, callId, "busy");
  if (error) console.error("[calls] busy decline failed", error);
}
