import assert from "node:assert/strict";
import test from "node:test";
import { invokeCallRpc } from "../src/features/calls/lib/callRpc.ts";

// supabase-js's rpc() returns a lazy thenable: the HTTP request only starts
// when `.then` is attached. A `void invokeX()` therefore does nothing unless
// the helper hands back a real Promise. The heartbeat ignored its result and
// silently never sent a request, so live participants were swept as ghosts.
test("invokeCallRpc executes a lazy thenable even when the caller ignores it", async () => {
  let executed = 0;
  const thenable = {
    // biome-ignore lint/suspicious/noThenProperty: supabase-js rpc() returns a lazy thenable by design.
    then(resolve: (value: unknown) => void) {
      executed += 1;
      resolve({ data: null, error: null });
    },
  };
  const client = { rpc: () => thenable };

  void invokeCallRpc(client as never, "heartbeat_call", { p_call_id: "call-1" });
  await new Promise((resolve) => setTimeout(resolve, 0));

  assert.equal(executed, 1);
});

test("invokeCallRpc resolves with the builder result", async () => {
  const client = {
    rpc: () => ({
      // biome-ignore lint/suspicious/noThenProperty: supabase-js rpc() returns a lazy thenable by design.
      then(resolve: (value: unknown) => void) {
        resolve({ data: "call-2", error: null });
      },
    }),
  };

  const result = await invokeCallRpc<string>(client as never, "start_call");

  assert.equal(result.data, "call-2");
  assert.equal(result.error, null);
});
