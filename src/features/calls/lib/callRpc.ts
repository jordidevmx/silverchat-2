// Receiver-bound call RPCs. Supabase-js exposes `rpc` as a plain function on
// the client, so assigning it to a standalone const detaches the receiver and
// the builder throws `Cannot read properties of undefined (reading 'rest')`
// before any request is made (AUD-006). Every call-table write goes through
// this module; the tables themselves are RPC-only.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CallType } from "../types.ts";

export interface CallRpcResult<T = null> {
  data: T | null;
  error: { message: string } | null;
}

type RpcEntry = (
  this: SupabaseClient,
  fn: string,
  args?: Record<string, unknown>,
) => PromiseLike<CallRpcResult<unknown>>;

export function invokeCallRpc<T = null>(
  client: SupabaseClient,
  fn: string,
  args: Record<string, unknown> = {},
): Promise<CallRpcResult<T>> {
  const rpc = client.rpc as unknown as RpcEntry;
  // supabase-js returns a lazy thenable: the request only starts when `.then`
  // is attached. Wrapping it keeps every `void invokeX()` call actually
  // executing (the heartbeat used to be dropped by this).
  return Promise.resolve(rpc.call(client, fn, args)) as Promise<CallRpcResult<T>>;
}

export interface StartCallArgs {
  p_chat_id: string;
  p_type: CallType;
  /** Group calls above 20 members must name the invitees (1..7). */
  p_user_ids?: string[] | null;
}

export function invokeStartCall(
  client: SupabaseClient,
  args: StartCallArgs,
): PromiseLike<CallRpcResult<string>> {
  return invokeCallRpc<string>(client, "start_call", {
    p_chat_id: args.p_chat_id,
    p_type: args.p_type,
    p_user_ids: args.p_user_ids ?? null,
  });
}

export function invokeJoinCall(client: SupabaseClient, callId: string): PromiseLike<CallRpcResult> {
  return invokeCallRpc(client, "join_call", { p_call_id: callId });
}

export function invokeDeclineCall(
  client: SupabaseClient,
  callId: string,
  reason: "declined" | "missed" | "busy" = "declined",
): PromiseLike<CallRpcResult> {
  return invokeCallRpc(client, "decline_call", { p_call_id: callId, p_reason: reason });
}

export function invokeLeaveCall(
  client: SupabaseClient,
  callId: string,
  reason: "hangup" | "peer_hangup" | "network_lost" | "timeout" = "hangup",
): PromiseLike<CallRpcResult> {
  return invokeCallRpc(client, "leave_call", { p_call_id: callId, p_reason: reason });
}

export function invokeHeartbeatCall(
  client: SupabaseClient,
  callId: string,
): PromiseLike<CallRpcResult> {
  return invokeCallRpc(client, "heartbeat_call", { p_call_id: callId });
}

export function invokeMarkCallVideo(
  client: SupabaseClient,
  callId: string,
): PromiseLike<CallRpcResult> {
  return invokeCallRpc(client, "mark_call_video", { p_call_id: callId });
}
