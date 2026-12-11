// Recovery publishes into the live room and never lies about the outcome.
import assert from "node:assert/strict";
import test from "node:test";
import type { Room } from "livekit-client";
import {
  applyToggleFailure,
  applyToggleSuccess,
  retryMedia,
} from "../src/features/calls/lib/mediaRecovery.ts";
import { useCallStore } from "../src/features/calls/stores/callStore.ts";

function stream() {
  return { getTracks: () => [{ stop: () => {} }] } as unknown as MediaStream;
}

interface FakePublish {
  calls: number;
  enabled: boolean;
}

function fakeRoom(options: { failWith?: DOMException; cameraFailWith?: DOMException } = {}) {
  const mic: FakePublish = { calls: 0, enabled: false };
  const camera: FakePublish = { calls: 0, enabled: false };
  const room = {
    localParticipant: {
      identity: "local",
      setMicrophoneEnabled: async (enabled: boolean) => {
        mic.calls++;
        if (options.failWith) throw options.failWith;
        mic.enabled = enabled;
      },
      setCameraEnabled: async (enabled: boolean) => {
        camera.calls++;
        if (options.cameraFailWith) throw options.cameraFailWith;
        camera.enabled = enabled;
      },
      getTrackPublication: (source: string) => ({
        track: { kind: source === "microphone" ? "audio" : "video" },
      }),
    },
  } as unknown as Room;
  return { room, mic, camera };
}

function reset() {
  useCallStore.setState({
    room: null,
    isMicEnabled: false,
    isCameraEnabled: false,
    localAudioTrack: null,
    localVideoTrack: null,
    media: { mic: "unknown", camera: "unknown", help: null },
  });
}

test.beforeEach(reset);

test("a still-blocked probe records the cause and does not publish", async () => {
  const { room, mic } = fakeRoom();
  useCallStore.setState({ room });
  const status = await retryMedia("mic", {
    queryPermission: async () => "granted",
    getUserMedia: async () => {
      throw new DOMException("blocked", "NotAllowedError");
    },
  });
  assert.equal(status, "blocked");
  assert.equal(useCallStore.getState().media.mic, "blocked");
  assert.equal(mic.calls, 0);
});

test("a successful probe publishes into the live room", async () => {
  const { room, mic } = fakeRoom();
  useCallStore.setState({ room });
  const status = await retryMedia("mic", {
    queryPermission: async () => "granted",
    getUserMedia: async () => stream(),
  });
  assert.equal(status, "ok");
  const state = useCallStore.getState();
  assert.equal(mic.enabled, true);
  assert.equal(state.isMicEnabled, true);
  assert.equal(state.media.mic, "ok");
  assert.deepEqual(state.localAudioTrack, { kind: "audio" });
});

test("a probe that succeeds but a publish that fails keeps the device off", async () => {
  const { room, mic } = fakeRoom({ failWith: new DOMException("busy", "NotReadableError") });
  useCallStore.setState({ room });
  const status = await retryMedia("mic", {
    queryPermission: async () => "granted",
    getUserMedia: async () => stream(),
  });
  assert.equal(status, "busy");
  const state = useCallStore.getState();
  assert.equal(mic.calls, 1);
  assert.equal(state.isMicEnabled, false);
  assert.equal(state.media.mic, "busy");
});

test("without a room a successful probe only updates the store", async () => {
  const status = await retryMedia("mic", {
    queryPermission: async () => "granted",
    getUserMedia: async () => stream(),
  });
  assert.equal(status, "ok");
  assert.equal(useCallStore.getState().media.mic, "ok");
  assert.equal(useCallStore.getState().isMicEnabled, false);
});

test("camera recovery publishes the video track", async () => {
  const { room, camera } = fakeRoom();
  useCallStore.setState({ room });
  const status = await retryMedia("camera", {
    queryPermission: async () => "granted",
    getUserMedia: async () => stream(),
  });
  assert.equal(status, "ok");
  const state = useCallStore.getState();
  assert.equal(camera.enabled, true);
  assert.equal(state.isCameraEnabled, true);
  assert.deepEqual(state.localVideoTrack, { kind: "video" });
});

test("a failed enable records the cause; a failed disable changes nothing", () => {
  useCallStore.setState({ isMicEnabled: true, media: { ...useCallStore.getState().media } });
  assert.equal(applyToggleFailure("mic", false, new DOMException("x", "NotAllowedError")), null);
  assert.equal(useCallStore.getState().isMicEnabled, true, "a live track is never claimed off");
  assert.equal(useCallStore.getState().media.mic, "unknown");

  const cause = applyToggleFailure("mic", true, new DOMException("x", "NotAllowedError"));
  assert.equal(cause, "blocked");
  assert.equal(useCallStore.getState().isMicEnabled, false);
  assert.equal(useCallStore.getState().media.mic, "blocked");
});

test("a successful enable marks the device available", () => {
  useCallStore.setState({ media: { mic: "blocked", camera: "unknown", help: null } });
  applyToggleSuccess("mic", true);
  assert.equal(useCallStore.getState().media.mic, "ok");
  applyToggleSuccess("mic", false);
  assert.equal(useCallStore.getState().media.mic, "ok", "disabling keeps the device available");
});
