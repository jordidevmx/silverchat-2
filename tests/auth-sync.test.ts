import assert from "node:assert/strict";
import test from "node:test";
import { isAuthSyncMessage, publishSignedIn, subscribeToSignedIn } from "../src/lib/auth-sync.ts";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const waitFor = async (predicate: () => boolean, timeoutMs = 1_000) => {
  const startedAt = Date.now();
  while (!predicate() && Date.now() - startedAt < timeoutMs) await delay(5);
  return predicate();
};

test("isAuthSyncMessage accepts only the signed-in message", () => {
  assert.equal(isAuthSyncMessage({ type: "signed-in" }), true);
  assert.equal(isAuthSyncMessage({ type: "signed-out" }), false);
  assert.equal(isAuthSyncMessage(null), false);
  assert.equal(isAuthSyncMessage("signed-in"), false);
});

test("publishSignedIn notifies a subscriber on another channel", async () => {
  let calls = 0;
  const unsubscribe = subscribeToSignedIn(() => {
    calls += 1;
  });
  try {
    publishSignedIn();
    assert.equal(await waitFor(() => calls === 1), true);
    assert.equal(calls, 1);
  } finally {
    unsubscribe();
  }
});

test("subscribers ignore malformed messages and stop after cleanup", async () => {
  let calls = 0;
  const unsubscribe = subscribeToSignedIn(() => {
    calls += 1;
  });
  const raw = new BroadcastChannel("silverchat:auth");
  try {
    raw.postMessage({ type: "unknown" });
    await delay(20);
    assert.equal(calls, 0);

    publishSignedIn();
    assert.equal(await waitFor(() => calls === 1), true);

    unsubscribe();
    publishSignedIn();
    await delay(20);
    assert.equal(calls, 1);
  } finally {
    raw.close();
  }
});
