// Recovery publishes into the live room, falls back across inputs, verifies
// the sound and never lies about the outcome.
import assert from "node:assert/strict";
import test from "node:test";
import type { Room } from "livekit-client";
import { applyToggleFailure, applyToggleSuccess } from "../src/features/calls/lib/mediaRecovery.ts";
import { repairMedia, retryMedia } from "../src/features/calls/lib/mediaRepair.ts";
import {
  resetCallStore,
  setMediaAvailability,
  useCallStore,
} from "../src/features/calls/stores/callStore.ts";
import type { MediaDiagnosis } from "../src/features/calls/types.ts";

function stream(stopped: string[] = [], kind = "audio") {
  return {
    getTracks: () => [
      {
        kind,
        stop: () => {
          stopped.push(kind);
        },
      },
    ],
  } as unknown as MediaStream;
}

function input(id = "dev-1", kind: MediaDeviceKind = "audioinput") {
  return { kind, deviceId: id, groupId: "", label: id, toJSON: () => ({}) } as MediaDeviceInfo;
}

interface FakePublish {
  calls: number;
  enabled: boolean;
}

function fakeRoom(
  options: { failWith?: DOMException; failFirst?: number; cameraFailWith?: DOMException } = {},
) {
  const mic: FakePublish = { calls: 0, enabled: false };
  const camera: FakePublish = { calls: 0, enabled: false };
  const switches: { kind: string; deviceId: string }[] = [];
  let micAttempts = 0;
  const room = {
    switchActiveDevice: async (kind: string, deviceId: string) => {
      switches.push({ kind, deviceId });
    },
    localParticipant: {
      identity: "local",
      setMicrophoneEnabled: async (enabled: boolean) => {
        mic.calls++;
        micAttempts++;
        if (options.failWith && micAttempts <= (options.failFirst ?? Number.POSITIVE_INFINITY)) {
          throw options.failWith;
        }
        mic.enabled = enabled;
      },
      setCameraEnabled: async (enabled: boolean) => {
        camera.calls++;
        if (options.cameraFailWith) throw options.cameraFailWith;
        camera.enabled = enabled;
      },
      getTrackPublication: (source: string) => ({
        track: {
          kind: source === "microphone" ? "audio" : "video",
          mediaStreamTrack: { stop: () => {} },
        },
      }),
    },
  } as unknown as Room;
  return { room, mic, camera, switches };
}

const base = {
  isSecureContext: true,
  userAgent:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36",
} as const;

function reset() {
  resetCallStore();
  useCallStore.setState({ room: null, isMicEnabled: false, isCameraEnabled: false });
}

test.beforeEach(reset);

test("a still-blocked probe records the cause and does not publish", async () => {
  const status = await retryMedia("mic", {
    ...base,
    queryPermission: async () => "granted",
    getUserMedia: async () => {
      throw new DOMException("blocked", "NotAllowedError");
    },
  });
  assert.equal(status, "blocked");
  assert.equal(useCallStore.getState().media.mic, "blocked");
});

test("a successful probe publishes into the live room", async () => {
  const { room, mic } = fakeRoom();
  useCallStore.setState({ room });
  const status = await retryMedia("mic", {
    ...base,
    queryPermission: async () => "granted",
    getUserMedia: async () => stream(),
  });
  assert.equal(status, "ok");
  const state = useCallStore.getState();
  assert.equal(mic.enabled, true);
  assert.equal(state.isMicEnabled, true);
  assert.equal(state.media.mic, "ok");
  assert.ok(state.localAudioTrack);
});

test("a probe that succeeds but a publish that fails keeps the device off", async () => {
  const { room, mic } = fakeRoom({ failWith: new DOMException("busy", "NotReadableError") });
  useCallStore.setState({ room });
  const status = await retryMedia("mic", {
    ...base,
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
    ...base,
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
    ...base,
    queryPermission: async () => "granted",
    getUserMedia: async () => stream([], "video"),
  });
  assert.equal(status, "ok");
  const state = useCallStore.getState();
  assert.equal(camera.enabled, true);
  assert.equal(state.isCameraEnabled, true);
  assert.ok(state.localVideoTrack);
});

test("background mode never prompts or hides a precise failure", async () => {
  const blocked: MediaDiagnosis = {
    device: "mic",
    cause: "blocked",
    permission: "prompt",
    permissionUnknown: false,
    secure: true,
    supported: true,
    inputs: 1,
    enumerated: true,
    labels: [],
    browser: "safari",
    os: "ios",
    standalone: false,
    active: false,
  };
  useCallStore.setState({
    media: { ...useCallStore.getState().media, mic: "blocked", diagnosis: { mic: blocked } },
  });
  let probed = 0;
  const outcome = await repairMedia(
    "mic",
    { mode: "background" },
    {
      ...base,
      queryPermission: async () => "prompt",
      enumerateDevices: async () => [input()],
      getUserMedia: async () => {
        probed++;
        return stream();
      },
    },
  );
  assert.equal(outcome.kind, "failed");
  if (outcome.kind === "failed") assert.equal(outcome.diagnosis.permission, "prompt");
  assert.equal(probed, 0);
  assert.equal(useCallStore.getState().media.mic, "blocked", "the failure stays visible");
  assert.equal(
    useCallStore.getState().media.diagnosis.mic?.cause,
    "blocked",
    "the precise diagnosis is not overwritten",
  );
});

test("no-device waits for a device and continues when one appears", async () => {
  let probes = 0;
  const outcome = await repairMedia(
    "mic",
    { mode: "interactive" },
    {
      ...base,
      queryPermission: async () => "granted",
      enumerateDevices: async () => [],
      getUserMedia: async () => {
        probes++;
        if (probes === 1) throw new DOMException("none yet", "NotFoundError");
        return stream();
      },
      waitForDevice: async () => true,
      measureLevel: async () => 0.2,
    },
  );
  assert.equal(outcome.kind, "fixed");
  if (outcome.kind === "fixed") assert.equal(outcome.levelCheck, "heard");
  assert.equal(probes, 2);
  assert.equal(useCallStore.getState().media.mic, "ok");
});

test("no-device probes first and fails truthfully when no device appears", async () => {
  let probes = 0;
  const outcome = await repairMedia(
    "mic",
    { mode: "interactive" },
    {
      ...base,
      queryPermission: async () => "granted",
      enumerateDevices: async () => [],
      waitForDevice: async () => false,
      getUserMedia: async () => {
        probes++;
        throw new DOMException("none", "NotFoundError");
      },
    },
  );
  assert.equal(outcome.kind, "failed");
  if (outcome.kind === "failed") {
    assert.equal(outcome.diagnosis.cause, "no-device");
    assert.equal(outcome.diagnosis.errorName, "NotFoundError");
  }
  assert.equal(probes, 1);
  assert.equal(useCallStore.getState().media.mic, "missing");
});

test("the default input failing falls back to another working device", async () => {
  const outcome = await repairMedia(
    "mic",
    { mode: "interactive" },
    {
      ...base,
      queryPermission: async () => "granted",
      enumerateDevices: async () => [input("dev-1"), input("dev-2")],
      getUserMedia: async (constraints) => {
        const exact = (constraints.audio as { deviceId?: { exact?: string } } | undefined)?.deviceId
          ?.exact;
        if (exact === "dev-2") return stream();
        throw new DOMException("missing default", "NotFoundError");
      },
      measureLevel: async () => 0.2,
    },
  );
  assert.equal(outcome.kind, "fixed");
  if (outcome.kind === "fixed") assert.equal(outcome.deviceId, "dev-2");
  assert.equal(useCallStore.getState().media.preferred.mic, "dev-2");
});

test("an in-call publish failure keeps the room and records the cause", async () => {
  const { room } = fakeRoom({ failWith: new DOMException("busy", "NotReadableError") });
  useCallStore.setState({ room, phase: "answered" });
  const outcome = await repairMedia(
    "mic",
    { mode: "interactive", inCall: true },
    {
      ...base,
      queryPermission: async () => "granted",
      enumerateDevices: async () => [input("dev-1")],
      getUserMedia: async () => stream(),
    },
  );
  assert.equal(outcome.kind, "failed");
  if (outcome.kind === "failed") assert.equal(outcome.diagnosis.cause, "busy");
  assert.equal(useCallStore.getState().media.mic, "busy");
  assert.equal(useCallStore.getState().room, room);
});

test("an in-call repair falls back to an alternate input", async () => {
  const { room, switches } = fakeRoom({
    failWith: new DOMException("missing", "NotFoundError"),
    failFirst: 2,
  });
  useCallStore.setState({ room, phase: "answered" });
  const outcome = await repairMedia(
    "mic",
    { mode: "interactive", inCall: true },
    {
      ...base,
      queryPermission: async () => "granted",
      enumerateDevices: async () => [input("dev-1"), input("dev-2")],
      getUserMedia: async () => stream(),
      measureLevel: async () => 0.2,
    },
  );
  assert.equal(outcome.kind, "fixed");
  if (outcome.kind === "fixed") assert.equal(outcome.deviceId, "dev-2");
  assert.deepEqual(
    switches.map((entry) => entry.deviceId),
    ["dev-1", "dev-2"],
  );
  const state = useCallStore.getState();
  assert.equal(state.media.preferred.mic, "dev-2");
  assert.equal(state.isMicEnabled, true);
});

test("abort during the last probe does not persist a late failure", async () => {
  const controller = new AbortController();
  const outcome = await repairMedia(
    "mic",
    { mode: "interactive", signal: controller.signal },
    {
      ...base,
      queryPermission: async () => "granted",
      enumerateDevices: async () => [input("dev-1")],
      getUserMedia: async () => {
        controller.abort();
        throw new DOMException("missing", "NotFoundError");
      },
    },
  );
  assert.equal(outcome.kind, "cancelled");
  assert.equal(useCallStore.getState().media.mic, "unknown");
});

test("a silent sound check is recorded as silent, never ok", async () => {
  const outcome = await repairMedia(
    "mic",
    { mode: "interactive" },
    {
      ...base,
      queryPermission: async () => "granted",
      enumerateDevices: async () => [input()],
      getUserMedia: async () => stream(),
      measureLevel: async () => 0,
    },
  );
  assert.equal(outcome.kind, "fixed");
  if (outcome.kind === "fixed") assert.equal(outcome.levelCheck, "silent");
  assert.equal(useCallStore.getState().media.mic, "silent");
});

test("a heard sound check records ok; an unavailable check also records ok", async () => {
  for (const level of [0.2, null]) {
    reset();
    const outcome = await repairMedia(
      "mic",
      { mode: "interactive" },
      {
        ...base,
        queryPermission: async () => "granted",
        enumerateDevices: async () => [input()],
        getUserMedia: async () => stream(),
        measureLevel: async () => level,
      },
    );
    assert.equal(outcome.kind, "fixed");
    if (outcome.kind === "fixed") {
      assert.equal(outcome.levelCheck, level === null ? "unavailable" : "heard");
    }
    assert.equal(useCallStore.getState().media.mic, "ok");
  }
});

test("abort during the device wait cancels without writing the store", async () => {
  const controller = new AbortController();
  const outcome = await repairMedia(
    "mic",
    { mode: "interactive", signal: controller.signal },
    {
      ...base,
      queryPermission: async () => "granted",
      enumerateDevices: async () => [],
      getUserMedia: async () => {
        throw new DOMException("none", "NotFoundError");
      },
      waitForDevice: async () => {
        controller.abort();
        return false;
      },
    },
  );
  assert.equal(outcome.kind, "cancelled");
  assert.equal(useCallStore.getState().media.mic, "unknown");
});

test("abort during the sound check stops the probe track and skips the writes", async () => {
  const controller = new AbortController();
  const stopped: string[] = [];
  const outcome = await repairMedia(
    "mic",
    { mode: "interactive", signal: controller.signal },
    {
      ...base,
      queryPermission: async () => "granted",
      enumerateDevices: async () => [input()],
      getUserMedia: async () => stream(stopped),
      measureLevel: async () => {
        controller.abort();
        return 0;
      },
    },
  );
  assert.equal(outcome.kind, "cancelled");
  assert.deepEqual(stopped, ["audio"]);
  assert.equal(useCallStore.getState().media.mic, "unknown");
});

test("retryMedia maps a background denial to the coarse truth", async () => {
  setMediaAvailability("mic", "unknown");
  const status = await retryMedia("mic", {
    ...base,
    queryPermission: async () => "denied",
    enumerateDevices: async () => [input()],
    getUserMedia: async () => {
      throw new Error("must not probe while denied");
    },
  });
  assert.equal(status, "blocked");
  assert.equal(useCallStore.getState().media.mic, "blocked");
});

test("a failed enable records the cause; a failed disable changes nothing", () => {
  reset();
  useCallStore.setState({ isMicEnabled: true });
  assert.equal(applyToggleFailure("mic", false, new DOMException("x", "NotAllowedError")), null);
  assert.equal(useCallStore.getState().isMicEnabled, true, "a live track is never claimed off");
  assert.equal(useCallStore.getState().media.mic, "unknown");

  const cause = applyToggleFailure("mic", true, new DOMException("x", "NotAllowedError"));
  assert.equal(cause, "blocked");
  assert.equal(useCallStore.getState().isMicEnabled, false);
  assert.equal(useCallStore.getState().media.mic, "blocked");
});

test("a successful toggle clears the stale diagnosis", () => {
  reset();
  const stale: MediaDiagnosis = {
    device: "mic",
    cause: "blocked",
    permission: "denied",
    permissionUnknown: false,
    secure: true,
    supported: true,
    inputs: 1,
    enumerated: true,
    labels: [],
    browser: "chrome",
    os: "windows",
    standalone: false,
    active: false,
  };
  useCallStore.setState({
    media: { ...useCallStore.getState().media, mic: "blocked", diagnosis: { mic: stale } },
  });
  applyToggleSuccess("mic", true);
  const state = useCallStore.getState();
  assert.equal(state.media.mic, "ok");
  assert.equal(state.media.diagnosis.mic, undefined);
});

test("a successful enable marks the device available", () => {
  reset();
  useCallStore.setState({ media: { ...useCallStore.getState().media, mic: "blocked" } });
  applyToggleSuccess("mic", true);
  assert.equal(useCallStore.getState().media.mic, "ok");
  applyToggleSuccess("mic", false);
  assert.equal(useCallStore.getState().media.mic, "ok", "disabling keeps the device available");
});

test("interactive repair calls getUserMedia before any permission query or enumeration", async () => {
  const order: string[] = [];
  await repairMedia(
    "mic",
    { mode: "interactive" },
    {
      ...base,
      getUserMedia: async () => {
        order.push("gum");
        return stream();
      },
      queryPermission: async () => {
        order.push("permission");
        return "granted";
      },
      enumerateDevices: async () => {
        order.push("enumerate");
        return [input()];
      },
      measureLevel: async () => 0.2,
    },
  );
  assert.equal(order[0], "gum");
});

test("interactive granted with zero inputs probes once and succeeds", async () => {
  let probes = 0;
  const outcome = await repairMedia(
    "mic",
    { mode: "interactive" },
    {
      ...base,
      queryPermission: async () => "granted",
      enumerateDevices: async () => [],
      getUserMedia: async () => {
        probes++;
        return stream();
      },
      measureLevel: async () => 0.2,
    },
  );
  assert.equal(outcome.kind, "fixed");
  assert.equal(probes, 1);
});

test("interactive prompt with zero inputs succeeds on Allow without a second click", async () => {
  const outcome = await repairMedia(
    "mic",
    { mode: "interactive" },
    {
      ...base,
      queryPermission: async () => "prompt",
      enumerateDevices: async () => [],
      getUserMedia: async () => stream(),
      measureLevel: async () => 0.2,
    },
  );
  assert.equal(outcome.kind, "fixed");
  assert.equal(useCallStore.getState().media.mic, "ok");
});

test("NotFoundError probes first, waits, re-probes once, then fails truthfully", async () => {
  let probes = 0;
  let waits = 0;
  const outcome = await repairMedia(
    "mic",
    { mode: "interactive" },
    {
      ...base,
      queryPermission: async () => "granted",
      enumerateDevices: async () => [],
      getUserMedia: async () => {
        probes++;
        throw new DOMException("none", "NotFoundError");
      },
      waitForDevice: async () => {
        waits++;
        return true;
      },
    },
  );
  assert.equal(outcome.kind, "failed");
  if (outcome.kind === "failed") {
    assert.equal(outcome.diagnosis.cause, "no-device");
    assert.equal(outcome.diagnosis.errorName, "NotFoundError");
  }
  assert.equal(probes, 2);
  assert.equal(waits, 1);
});

test("abort while the first probe is pending cancels and stops the late track", async () => {
  const controller = new AbortController();
  const stopped: string[] = [];
  const outcome = await repairMedia(
    "mic",
    { mode: "interactive", signal: controller.signal },
    {
      ...base,
      queryPermission: async () => "granted",
      enumerateDevices: async () => [input()],
      getUserMedia: async () => {
        controller.abort();
        return stream(stopped);
      },
    },
  );
  assert.equal(outcome.kind, "cancelled");
  assert.deepEqual(stopped, ["audio"]);
  assert.equal(useCallStore.getState().media.mic, "unknown");
});

test("a stale preferred device after consent falls back to the working default", async () => {
  useCallStore.setState({
    media: { ...useCallStore.getState().media, preferred: { mic: "gone" } },
  });
  const outcome = await repairMedia(
    "mic",
    { mode: "interactive" },
    {
      ...base,
      queryPermission: async () => "granted",
      enumerateDevices: async () => [input("dev-1")],
      getUserMedia: async (constraints) => {
        const exact = (constraints.audio as { deviceId?: { exact?: string } } | undefined)?.deviceId
          ?.exact;
        if (exact === "gone") throw new DOMException("stale", "OverconstrainedError");
        return stream();
      },
      measureLevel: async () => 0.2,
    },
  );
  assert.equal(outcome.kind, "fixed");
  assert.equal(useCallStore.getState().media.mic, "ok");
});

test("interactive logs once with the raw error; background stays silent", async () => {
  const logs: unknown[][] = [];
  const original = console.info;
  console.info = (...args: unknown[]) => {
    logs.push(args);
  };
  try {
    await repairMedia(
      "mic",
      { mode: "interactive" },
      {
        ...base,
        queryPermission: async () => "granted",
        enumerateDevices: async () => [],
        getUserMedia: async () => {
          throw new DOMException("none", "NotFoundError");
        },
        waitForDevice: async () => false,
      },
    );
    assert.equal(logs.length, 1);
    const entry = logs[0];
    assert.ok(entry);
    const payload = entry[1] as Record<string, unknown>;
    assert.equal(payload.errorName, "NotFoundError");
    assert.equal(payload.errorMessage, "none");
    assert.equal(payload.inputs, 0);
    logs.length = 0;
    await repairMedia(
      "mic",
      { mode: "background" },
      {
        ...base,
        queryPermission: async () => "denied",
        enumerateDevices: async () => [],
      },
    );
    assert.equal(logs.length, 0);
  } finally {
    console.info = original;
  }
});

test("combo asks for both devices in one getUserMedia and reports camera", async () => {
  const seen: MediaStreamConstraints[] = [];
  const stopped: string[] = [];
  const outcome = await repairMedia(
    "mic",
    { mode: "interactive", combo: true },
    {
      ...base,
      queryPermission: async () => "prompt",
      enumerateDevices: async () => [],
      getUserMedia: async (constraints) => {
        seen.push(constraints);
        return {
          getTracks: () => [
            { kind: "audio", stop: () => stopped.push("audio") },
            { kind: "video", stop: () => stopped.push("video") },
          ],
        } as unknown as MediaStream;
      },
      measureLevel: async () => 0.2,
    },
  );
  assert.equal(outcome.kind, "fixed");
  if (outcome.kind === "fixed") assert.equal(outcome.camera, true);
  assert.deepEqual(seen, [{ audio: true, video: true }]);
  // Predial: the video track is released immediately (the room reopens it on
  // resume); the audio probe track is stopped by the engine's cleanup.
  assert.ok(stopped.includes("video"));
});

test("combo failure maps the error and does not claim camera", async () => {
  const outcome = await repairMedia(
    "mic",
    { mode: "interactive", combo: true },
    {
      ...base,
      queryPermission: async () => "prompt",
      enumerateDevices: async () => [],
      getUserMedia: async () => {
        throw new DOMException("denied", "NotAllowedError");
      },
    },
  );
  assert.equal(outcome.kind, "failed");
  if (outcome.kind === "failed") assert.equal(outcome.diagnosis.cause, "blocked");
});

test("combo with mic present but camera missing fails truthfully, no camera claim", async () => {
  const outcome = await repairMedia(
    "mic",
    { mode: "interactive", combo: true },
    {
      ...base,
      queryPermission: async () => "granted",
      enumerateDevices: async () => [input("dev-1")],
      getUserMedia: async (constraints) => {
        if (constraints.video) throw new DOMException("no camera", "NotFoundError");
        return stream();
      },
      measureLevel: async () => 0.2,
    },
  );
  assert.equal(outcome.kind, "failed");
  if (outcome.kind === "failed") assert.equal(outcome.diagnosis.errorName, "NotFoundError");
  assert.equal(useCallStore.getState().media.mic, "missing");
});

test("abort during the preferred-device probe stops the late track", async () => {
  const controller = new AbortController();
  const stopped: string[] = [];
  useCallStore.setState({
    media: { ...useCallStore.getState().media, preferred: { mic: "dev-2" } },
  });
  const outcome = await repairMedia(
    "mic",
    { mode: "interactive", signal: controller.signal },
    {
      ...base,
      queryPermission: async () => "granted",
      enumerateDevices: async () => [input("dev-1"), input("dev-2")],
      getUserMedia: async (constraints) => {
        const exact = (constraints.audio as { deviceId?: { exact?: string } } | undefined)?.deviceId
          ?.exact;
        if (exact === "dev-2") {
          controller.abort();
          return stream(stopped);
        }
        return stream();
      },
      measureLevel: async () => 0.2,
    },
  );
  assert.equal(outcome.kind, "cancelled");
  assert.ok(stopped.includes("audio"), "the late preferred track must be stopped");
});

test("abort during the post-retry re-diagnosis cancels without writing the store", async () => {
  const controller = new AbortController();
  let enumerations = 0;
  const outcome = await repairMedia(
    "mic",
    { mode: "interactive", signal: controller.signal },
    {
      ...base,
      queryPermission: async () => "granted",
      enumerateDevices: async () => {
        enumerations++;
        if (enumerations >= 3) controller.abort();
        return [];
      },
      getUserMedia: async () => {
        throw new DOMException("none", "NotFoundError");
      },
      waitForDevice: async () => true,
    },
  );
  assert.equal(outcome.kind, "cancelled");
  assert.equal(useCallStore.getState().media.mic, "unknown");
});
