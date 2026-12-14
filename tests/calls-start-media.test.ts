// The start pre-check must probe the device that the repair proved works,
// and the pending-call hand-off must prefer that repaired id.
import assert from "node:assert/strict";
import test from "node:test";
import { pendingStartDevice, pendingStartType } from "../src/features/calls/lib/pendingCall.ts";
import { checkStartMedia } from "../src/features/calls/lib/startMedia.ts";

const WINDOWS_CHROME =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36";

function stream(kind = "audio") {
  return { getTracks: () => [{ kind, stop: () => {} }] } as unknown as MediaStream;
}

function input(id: string, kind: MediaDeviceKind = "audioinput") {
  return {
    kind,
    deviceId: id,
    groupId: "",
    label: id,
    toJSON: () => ({}),
  } as MediaDeviceInfo;
}

test("the repaired device is the one probed", async () => {
  let seen: MediaStreamConstraints | null = null;
  const result = await checkStartMedia(
    { type: "voice", deviceId: "dev-2" },
    {
      isSecureContext: true,
      userAgent: WINDOWS_CHROME,
      queryPermission: async () => "granted",
      enumerateDevices: async () => [input("dev-1"), input("dev-2")],
      getUserMedia: async (constraints) => {
        seen = constraints;
        return stream();
      },
    },
  );
  assert.equal(result.ok, true);
  assert.deepEqual(seen, { audio: { deviceId: { exact: "dev-2" } } });
});

test("a camera failure is attributed to the camera", async () => {
  const result = await checkStartMedia(
    { type: "video" },
    {
      isSecureContext: true,
      userAgent: WINDOWS_CHROME,
      queryPermission: async (name) => (name === "microphone" ? "granted" : "denied"),
      enumerateDevices: async () => [input("dev-1")],
      getUserMedia: async () => stream(),
    },
  );
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.device, "camera");
    assert.equal(result.diagnosis.cause, "blocked");
  }
});

test("prompt permission routes to consent without probing", async () => {
  let probed = 0;
  const result = await checkStartMedia(
    { type: "voice" },
    {
      isSecureContext: true,
      userAgent: WINDOWS_CHROME,
      queryPermission: async () => "prompt",
      enumerateDevices: async () => [input("dev-1")],
      getUserMedia: async () => {
        probed++;
        return stream();
      },
    },
  );
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.consent, true);
    assert.equal(result.device, "mic");
  }
  assert.equal(probed, 0);
});

test("unknown permission (no Permissions API) routes to consent", async () => {
  const result = await checkStartMedia(
    { type: "voice" },
    {
      isSecureContext: true,
      userAgent: WINDOWS_CHROME,
      queryPermission: async () => {
        throw new TypeError("unsupported permission name");
      },
      enumerateDevices: async () => [input("dev-1")],
      getUserMedia: async () => stream(),
    },
  );
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.consent, true);
});

test("denied permission fails blocked without probing", async () => {
  let probed = 0;
  const result = await checkStartMedia(
    { type: "voice" },
    {
      isSecureContext: true,
      userAgent: WINDOWS_CHROME,
      queryPermission: async () => "denied",
      enumerateDevices: async () => [input("dev-1")],
      getUserMedia: async () => {
        probed++;
        return stream();
      },
    },
  );
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.diagnosis.cause, "blocked");
    assert.notEqual(result.consent, true);
  }
  assert.equal(probed, 0);
});

test("granted permission still probes and succeeds", async () => {
  const result = await checkStartMedia(
    { type: "voice" },
    {
      isSecureContext: true,
      userAgent: WINDOWS_CHROME,
      queryPermission: async () => "granted",
      enumerateDevices: async () => [input("dev-1")],
      getUserMedia: async () => stream(),
    },
  );
  assert.equal(result.ok, true);
});

test("a proven repair lets the resume skip consent on unknowable permission", async () => {
  const result = await checkStartMedia(
    { type: "voice" },
    {
      isSecureContext: true,
      userAgent: WINDOWS_CHROME,
      queryPermission: async () => {
        throw new TypeError("unsupported permission name");
      },
      enumerateDevices: async () => [input("dev-1")],
      getUserMedia: async () => stream(),
    },
    { consented: true },
  );
  assert.equal(result.ok, true);
});

test("video call with camera prompt routes to camera consent after mic passes", async () => {
  const result = await checkStartMedia(
    { type: "video" },
    {
      isSecureContext: true,
      userAgent: WINDOWS_CHROME,
      queryPermission: async (name) => (name === "microphone" ? "granted" : "prompt"),
      enumerateDevices: async () => [input("dev-1"), input("cam-1", "videoinput")],
      getUserMedia: async () => stream(),
    },
  );
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.device, "camera");
    assert.equal(result.consent, true);
  }
});

test("the repaired device wins over the pending one", () => {
  assert.equal(
    pendingStartDevice(
      { kind: "start", chatId: "c", type: "voice", deviceId: "old" },
      { deviceId: "new" },
    ),
    "new",
  );
  assert.equal(
    pendingStartDevice({ kind: "start", chatId: "c", type: "voice", deviceId: "old" }),
    "old",
  );
  assert.equal(
    pendingStartDevice(
      { kind: "join", callId: "x", chatId: "c", type: "voice", title: "t", deviceId: "old" },
      { deviceId: "new" },
    ),
    undefined,
  );
});

test("pendingStartType resumes as video only after a combo fix", () => {
  const pending = { kind: "start", chatId: "c", type: "voice" } as const;
  assert.equal(pendingStartType(pending, { camera: true }), "video");
  assert.equal(pendingStartType(pending, {}), "voice");
  assert.equal(pendingStartType(pending), "voice");
  const join = { kind: "join", callId: "x", chatId: "c", type: "voice", title: "t" } as const;
  assert.equal(pendingStartType(join, { camera: true }), "voice");
});
