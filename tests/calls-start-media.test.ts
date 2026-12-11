// The start pre-check must probe the device that the repair proved works,
// and the pending-call hand-off must prefer that repaired id.
import assert from "node:assert/strict";
import test from "node:test";
import { pendingStartDevice } from "../src/features/calls/lib/pendingCall.ts";
import { checkStartMedia } from "../src/features/calls/lib/startMedia.ts";

const WINDOWS_CHROME =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36";

function stream(kind = "audio") {
  return { getTracks: () => [{ kind, stop: () => {} }] } as unknown as MediaStream;
}

function input(id: string) {
  return {
    kind: "audioinput",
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
      queryPermission: async () => "prompt",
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
      queryPermission: async () => "prompt",
      enumerateDevices: async () => [],
      getUserMedia: async (constraints) => {
        if (constraints.video) throw new DOMException("blocked", "NotAllowedError");
        return stream();
      },
    },
  );
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.device, "camera");
    assert.equal(result.diagnosis.cause, "blocked");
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
