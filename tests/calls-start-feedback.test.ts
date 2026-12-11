// A failed start must never produce a dead end: media failures open the
// recovery guide with the precise cause, other failures keep the call note.
import assert from "node:assert/strict";
import test from "node:test";
import { CallStartError } from "../src/features/calls/lib/callStartError.ts";
import { reportStartFailure } from "../src/features/calls/lib/callStartFeedback.ts";
import { useCallStore } from "../src/features/calls/stores/callStore.ts";
import type {
  MediaDevice,
  MediaDiagnosis,
  MediaDiagnosisCause,
} from "../src/features/calls/types.ts";

const say = (text: string) => text;

function diagnosis(cause: MediaDiagnosisCause, device: MediaDevice = "mic"): MediaDiagnosis {
  return {
    device,
    cause,
    permission: "granted",
    permissionUnknown: false,
    secure: true,
    supported: true,
    inputs: 0,
    enumerated: true,
    labels: [],
    browser: "brave",
    os: "windows",
    standalone: false,
    active: false,
  };
}

test.beforeEach(() => {
  useCallStore.setState({
    media: { ...useCallStore.getState().media, mic: "unknown", camera: "unknown", help: null },
    note: null,
    pendingCall: null,
  });
});

test("a media error exposes both the precise diagnosis and the coarse value", () => {
  const blocked = diagnosis("blocked");
  const error = new CallStartError("media", undefined, blocked, "mic");
  assert.equal(error.diagnosis, blocked);
  assert.equal(error.media, "blocked");
  assert.equal(error.device, "mic");
});

test("a blocked microphone opens the guide with the diagnosis and keeps the pending call", () => {
  useCallStore.setState({ pendingCall: { kind: "start", chatId: "c", type: "voice" } });
  const blocked = diagnosis("blocked");
  const recovery = reportStartFailure(new CallStartError("media", undefined, blocked, "mic"), say);
  assert.equal(recovery, true);
  const state = useCallStore.getState();
  assert.equal(state.media.mic, "blocked");
  assert.deepEqual(state.media.diagnosis.mic, blocked);
  assert.deepEqual(state.media.help, { device: "mic" });
  assert.equal(state.note, null);
  assert.ok(state.pendingCall, "the caller keeps the pending call");
});

test("a camera failure targets the camera and maps no-device to missing", () => {
  const missing = diagnosis("no-device", "camera");
  reportStartFailure(new CallStartError("media", undefined, missing, "camera"), say);
  const state = useCallStore.getState();
  assert.equal(state.media.camera, "missing");
  assert.deepEqual(state.media.diagnosis.camera, missing);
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
