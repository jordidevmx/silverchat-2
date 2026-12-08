// start_call entry point (AUD-006). Kept as a thin re-export so existing
// imports and the regression test keep their path; the receiver-bound
// invocation lives in callRpc.ts next to the other call RPCs.
export { invokeStartCall } from "./callRpc.ts";
export type { CallRpcResult as StartCallRpcResult, StartCallArgs } from "./callRpc.ts";
