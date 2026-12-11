// A failed start must never produce a dead end: media failures open the
// recovery guide, other failures keep the call note.
import assert from "node:assert/strict";
import test from "node:test";
import { CallStartError } from "../src/features/calls/lib/callStartError.ts";
import { reportStartFailure } from "../src/features/calls/lib/callStartFeedback.ts";
import { useCallStore } from "../src/features/calls/stores/callStore.ts";

const say = (text: string) => text;

test.beforeEach(() => {
  useCallStore.setState({
    media: { mic: "unknown", camera: "unknown", help: null },
    note: null,
    pendingCall: null,
  });
});

test("a blocked microphone opens the guide and keeps the pending call", () => {
  useCallStore.setState({ pendingCall: { kind: "start", chatId: "c", type: "voice" } });
  const recovery = reportStartFailure(
    new CallStartError("media", undefined, "blocked", "mic"),
    say,
  );
  assert.equal(recovery, true);
  const state = useCallStore.getState();
  assert.equal(state.media.mic, "blocked");
  assert.deepEqual(state.media.help, { device: "mic" });
  assert.equal(state.note, null);
  assert.ok(state.pendingCall, "the caller keeps the pending call");
});

test("a camera failure targets the camera", () => {
  reportStartFailure(new CallStartError("media", undefined, "missing", "camera"), say);
  const state = useCallStore.getState();
  assert.equal(state.media.camera, "missing");
  assert.deepEqual(state.media.help, { device: "camera" });
});

test("non-media failures keep the existing note and no guide", () => {
  const recovery = reportStartFailure(new CallStartError("busy"), say);
  assert.equal(recovery, false);
  const state = useCallStore.getState();
  assert.equal(state.note, "You are already in a call");
  assert.equal(state.media.help, null);
});

test("an unknown failure falls back to the generic start error", () => {
  assert.equal(reportStartFailure(new Error("boom"), say), false);
  assert.equal(useCallStore.getState().note, "Failed to start call. Try again.");
});
