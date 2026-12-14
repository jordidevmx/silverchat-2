// Media availability detection: the Permissions API is a hint, the probe is
// authoritative, and every probe releases its tracks.
import assert from "node:assert/strict";
import test from "node:test";
import {
  classifyMediaError,
  detectAvailability,
  isMediaFailure,
} from "../src/features/calls/lib/mediaAccess.ts";

function makeStream(stopped: string[] = [], kind = "audio") {
  return {
    getTracks: () => [
      {
        stop: () => {
          stopped.push(kind);
        },
      },
    ],
  } as unknown as MediaStream;
}

test("classifyMediaError maps browser DOMException names", () => {
  assert.equal(classifyMediaError(new DOMException("x", "NotAllowedError")), "blocked");
  assert.equal(classifyMediaError(new DOMException("x", "PermissionDeniedError")), "blocked");
  assert.equal(classifyMediaError(new DOMException("x", "SecurityError")), "blocked");
  assert.equal(classifyMediaError(new DOMException("x", "NotFoundError")), "missing");
  assert.equal(classifyMediaError(new DOMException("x", "OverconstrainedError")), "missing");
  assert.equal(classifyMediaError(new DOMException("x", "NotReadableError")), "busy");
  assert.equal(classifyMediaError(new DOMException("x", "AbortError")), "busy");
});

test("an unknown error is never reported as a permission block", () => {
  assert.equal(classifyMediaError(new Error("boom")), "missing");
  assert.equal(classifyMediaError(null), "missing");
});

test("silent is a truthful failure state, not a healthy device", () => {
  assert.equal(isMediaFailure("silent"), true);
  assert.equal(isMediaFailure("blocked"), true);
  assert.equal(isMediaFailure("ok"), false);
  assert.equal(isMediaFailure("unknown"), false);
});

test("a denied permission is blocked without probing", async () => {
  let probed = 0;
  const status = await detectAvailability("mic", {
    queryPermission: async () => "denied",
    getUserMedia: async () => {
      probed++;
      return makeStream();
    },
  });
  assert.equal(status, "blocked");
  assert.equal(probed, 0);
});

test("a successful probe stops its tracks", async () => {
  const stopped: string[] = [];
  const status = await detectAvailability("mic", {
    queryPermission: async () => "granted",
    getUserMedia: async () => makeStream(stopped),
  });
  assert.equal(status, "ok");
  assert.deepEqual(stopped, ["audio"]);
});

test("a granted hint still probes and reports the probe failure", async () => {
  const status = await detectAvailability("mic", {
    queryPermission: async () => "granted",
    getUserMedia: async () => {
      throw new DOMException("blocked at OS level", "NotAllowedError");
    },
  });
  assert.equal(status, "blocked");
});

test("the camera asks for video only", async () => {
  let seen: MediaStreamConstraints | null = null;
  await detectAvailability("camera", {
    queryPermission: async () => "prompt",
    getUserMedia: async (constraints) => {
      seen = constraints;
      return makeStream([], "video");
    },
  });
  assert.deepEqual(seen, { video: true });
});

test("no mediaDevices is unsupported", async () => {
  const status = await detectAvailability("camera", {
    queryPermission: async () => "prompt",
    getUserMedia: undefined,
  });
  assert.equal(status, "unsupported");
});

test("a permissions query that throws falls back to the probe", async () => {
  const status = await detectAvailability("mic", {
    queryPermission: async () => {
      throw new TypeError("unsupported permission name");
    },
    getUserMedia: async () => makeStream(),
  });
  assert.equal(status, "ok");
});
