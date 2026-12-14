// Store-level media truth and pending calls: every call surface reads these,
// so their defaults and reset behavior are part of the contract.
import assert from "node:assert/strict";
import test from "node:test";
import { recoveryWatchDevice } from "../src/features/calls/hooks/useMediaRecoveryWatcher.ts";
import { CallStartError } from "../src/features/calls/lib/callStartError.ts";
import { reportStartFailure } from "../src/features/calls/lib/callStartFeedback.ts";
import {
  closeMediaHelp,
  enterOutgoingCall,
  openMediaHelp,
  resetCallStore,
  setMediaAvailability,
  setMediaDiagnosis,
  setPendingCall,
  setPreferredDevice,
  useCallStore,
} from "../src/features/calls/stores/callStore.ts";
import type { MediaDiagnosis } from "../src/features/calls/types.ts";

const diagnosis: MediaDiagnosis = {
  device: "mic",
  cause: "no-device",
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

test.beforeEach(() => {
  resetCallStore();
  useCallStore.setState({ note: null });
});

test("media starts unknown, without a diagnosis or preference, and no guide", () => {
  const state = useCallStore.getState();
  assert.deepEqual(state.media, {
    mic: "unknown",
    camera: "unknown",
    cameraConnecting: false,
    diagnosis: {},
    preferred: {},
    help: null,
  });
  assert.equal(state.pendingCall, null);
});

test("a precise diagnosis is stored per device without touching the other", () => {
  setMediaDiagnosis("mic", diagnosis);
  const { media } = useCallStore.getState();
  assert.deepEqual(media.diagnosis, { mic: diagnosis });
});

test("the preferred device round-trips", () => {
  setPreferredDevice("mic", "dev-1");
  setPreferredDevice("camera", "cam-1");
  assert.deepEqual(useCallStore.getState().media.preferred, {
    mic: "dev-1",
    camera: "cam-1",
  });
});

test("updating one device keeps the other, the diagnosis and the guide", () => {
  setMediaDiagnosis("mic", diagnosis);
  setMediaAvailability("mic", "blocked");
  openMediaHelp("mic");
  setMediaAvailability("camera", "busy");
  const { media } = useCallStore.getState();
  assert.deepEqual(media.diagnosis, { mic: diagnosis });
  assert.deepEqual(media, {
    mic: "blocked",
    camera: "busy",
    cameraConnecting: false,
    diagnosis: { mic: diagnosis },
    preferred: {},
    help: { device: "mic" },
  });
});

test("camera in-flight state survives unrelated media updates", () => {
  useCallStore.setState({
    media: { ...useCallStore.getState().media, cameraConnecting: true },
  });
  setMediaAvailability("mic", "ok");
  openMediaHelp("camera");
  assert.equal(useCallStore.getState().media.cameraConnecting, true);
});

test("the guide opens and closes without touching device state", () => {
  setMediaAvailability("mic", "missing");
  openMediaHelp("camera");
  assert.deepEqual(useCallStore.getState().media.help, { device: "camera" });
  closeMediaHelp();
  assert.equal(useCallStore.getState().media.help, null);
  assert.equal(useCallStore.getState().media.mic, "missing");
});

test("starting a call preserves the preferred device and clears help/diagnosis", () => {
  setPreferredDevice("mic", "dev-1");
  setMediaDiagnosis("mic", diagnosis);
  openMediaHelp("mic");
  enterOutgoingCall(
    {
      id: "call-1",
      chatId: "chat-1",
      type: "voice",
      scope: "direct",
      title: "Peer",
      roomName: "room-1",
      initiatorId: null,
    },
    { id: "peer" },
    "me",
  );
  const { media } = useCallStore.getState();
  assert.deepEqual(media.preferred, { mic: "dev-1" });
  assert.deepEqual(media.diagnosis, {});
  assert.equal(media.help, null);
});

test("pending calls round-trip, including the repaired device, and reset", () => {
  setPendingCall({
    kind: "start",
    chatId: "chat-1",
    type: "voice",
    memberIds: ["a"],
    deviceId: "dev-1",
  });
  assert.deepEqual(useCallStore.getState().pendingCall, {
    kind: "start",
    chatId: "chat-1",
    type: "voice",
    memberIds: ["a"],
    deviceId: "dev-1",
  });
  resetCallStore();
  assert.equal(useCallStore.getState().pendingCall, null);
});

test("reset clears the diagnosis and the preference but keeps the transient note", () => {
  setMediaAvailability("mic", "blocked");
  setMediaDiagnosis("mic", diagnosis);
  setPreferredDevice("mic", "dev-1");
  openMediaHelp("mic");
  useCallStore.setState({ note: "keep me" });
  resetCallStore();
  assert.deepEqual(useCallStore.getState().media, {
    mic: "unknown",
    camera: "unknown",
    cameraConnecting: false,
    diagnosis: {},
    preferred: {},
    help: null,
  });
  assert.equal(useCallStore.getState().note, "keep me");
});

test("the guide can open in consent mode and closes the same way", () => {
  openMediaHelp("mic", "consent");
  assert.deepEqual(useCallStore.getState().media.help, { device: "mic", mode: "consent" });
  closeMediaHelp();
  assert.equal(useCallStore.getState().media.help, null);
  openMediaHelp("camera");
  assert.deepEqual(useCallStore.getState().media.help, { device: "camera" });
});

test("the watcher never targets a device while consent is open", () => {
  assert.equal(
    recoveryWatchDevice({ device: "mic", mode: "consent" }, "idle", "unknown", "unknown"),
    null,
  );
  assert.equal(recoveryWatchDevice({ device: "mic" }, "idle", "blocked", "unknown"), "mic");
  assert.equal(recoveryWatchDevice(null, "answered", "busy", "ok"), "mic");
  assert.equal(recoveryWatchDevice(null, "answered", "ok", "missing"), "camera");
  assert.equal(recoveryWatchDevice(null, "answered", "silent", "ok"), null);
  assert.equal(recoveryWatchDevice(null, "idle", "ok", "ok"), null);
});

test("a consent start failure opens the guide in consent mode", () => {
  const say = (text: string) => text;
  const handled = reportStartFailure(
    new CallStartError("media-consent", undefined, diagnosis, "mic"),
    say,
  );
  assert.equal(handled, true);
  assert.deepEqual(useCallStore.getState().media.help, { device: "mic", mode: "consent" });
  closeMediaHelp();
  const repair = reportStartFailure(new CallStartError("media", undefined, diagnosis, "mic"), say);
  assert.equal(repair, true);
  assert.deepEqual(useCallStore.getState().media.help, { device: "mic" });
});
