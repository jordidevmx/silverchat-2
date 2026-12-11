// Store-level media truth and pending calls: every call surface reads these,
// so their defaults and reset behavior are part of the contract.
import assert from "node:assert/strict";
import test from "node:test";
import {
  closeMediaHelp,
  openMediaHelp,
  resetCallStore,
  setMediaAvailability,
  setPendingCall,
  useCallStore,
} from "../src/features/calls/stores/callStore.ts";

test.beforeEach(() => {
  resetCallStore();
  useCallStore.setState({ note: null });
});

test("media starts unknown and no guide is open", () => {
  const state = useCallStore.getState();
  assert.deepEqual(state.media, { mic: "unknown", camera: "unknown", help: null });
  assert.equal(state.pendingCall, null);
});

test("updating one device keeps the other and the guide", () => {
  setMediaAvailability("mic", "blocked");
  openMediaHelp("mic");
  setMediaAvailability("camera", "busy");
  const { media } = useCallStore.getState();
  assert.deepEqual(media, { mic: "blocked", camera: "busy", help: { device: "mic" } });
});

test("the guide opens and closes without touching device state", () => {
  setMediaAvailability("mic", "missing");
  openMediaHelp("camera");
  assert.deepEqual(useCallStore.getState().media.help, { device: "camera" });
  closeMediaHelp();
  assert.equal(useCallStore.getState().media.help, null);
  assert.equal(useCallStore.getState().media.mic, "missing");
});

test("pending calls round-trip and reset with the call", () => {
  setPendingCall({ kind: "start", chatId: "chat-1", type: "voice", memberIds: ["a"] });
  assert.deepEqual(useCallStore.getState().pendingCall, {
    kind: "start",
    chatId: "chat-1",
    type: "voice",
    memberIds: ["a"],
  });
  resetCallStore();
  assert.equal(useCallStore.getState().pendingCall, null);
});

test("reset clears media but keeps the transient note", () => {
  setMediaAvailability("mic", "blocked");
  openMediaHelp("mic");
  useCallStore.setState({ note: "keep me" });
  resetCallStore();
  assert.deepEqual(useCallStore.getState().media, {
    mic: "unknown",
    camera: "unknown",
    help: null,
  });
  assert.equal(useCallStore.getState().note, "keep me");
});
