import assert from "node:assert/strict";
import test from "node:test";
import {
  CAMERA_MAX_EDGE,
  cameraConstraints,
  cameraFileName,
  classifyCameraError,
  fitWithin,
  hasCameraApi,
  isCameraSupported,
  resolveFacing,
} from "../src/lib/camera-capture.ts";

test("fitWithin caps the long edge and preserves aspect ratio", () => {
  assert.deepEqual(fitWithin(3840, 2160), { width: 1920, height: 1080 });
  assert.deepEqual(fitWithin(800, 1200), { width: 800, height: 1200 });
  assert.deepEqual(fitWithin(400, 300), { width: 400, height: 300 });
  assert.deepEqual(fitWithin(1000, 1000, 500), { width: 500, height: 500 });
});

test("fitWithin rejects missing frame dimensions", () => {
  assert.deepEqual(fitWithin(0, 0), { width: 0, height: 0 });
  assert.deepEqual(fitWithin(Number.NaN, 100), { width: 0, height: 0 });
});

test("classifyCameraError maps browser media errors to camera states", () => {
  const cases = {
    NotAllowedError: "denied",
    PermissionDeniedError: "denied",
    NotFoundError: "not-found",
    DevicesNotFoundError: "not-found",
    NotReadableError: "in-use",
    TrackStartError: "in-use",
    SecurityError: "insecure",
    OverconstrainedError: "unknown",
    ConstraintNotSatisfiedError: "unknown",
    AbortError: "unknown",
  } as const;
  for (const [name, expected] of Object.entries(cases)) {
    assert.equal(classifyCameraError({ name }), expected, name);
  }
  assert.equal(classifyCameraError(new Error("boom")), "unknown");
  assert.equal(classifyCameraError(null), "unknown");
  assert.equal(classifyCameraError("NotAllowedError"), "unknown");
});

test("cameraConstraints prefers the requested facing mode and asks for a high-resolution frame", () => {
  assert.deepEqual(cameraConstraints("environment"), {
    audio: false,
    video: {
      facingMode: { ideal: "environment" },
      width: { ideal: 1920 },
      height: { ideal: 1080 },
    },
  });
  assert.deepEqual(cameraConstraints("user", "back-camera"), {
    audio: false,
    video: {
      deviceId: { exact: "back-camera" },
      width: { ideal: 1920 },
      height: { ideal: 1080 },
    },
  });
});

test("resolveFacing follows the active track and falls back to the requested camera", () => {
  assert.equal(resolveFacing("user", "environment"), "environment");
  assert.equal(resolveFacing("environment", "user"), "user");
  assert.equal(resolveFacing("user", ""), "user");
  assert.equal(resolveFacing("environment", undefined), "environment");
  assert.equal(resolveFacing("user", "left"), "user");
});

test("cameraFileName produces a stable JPEG name from the capture time", () => {
  assert.equal(cameraFileName(1700000000000), "camera-1700000000000.jpg");
  assert.equal(CAMERA_MAX_EDGE, 1920);
});

test("hasCameraApi requires a media API and a secure context", () => {
  assert.equal(hasCameraApi({ getUserMedia: () => {} }), true);
  assert.equal(hasCameraApi({ getUserMedia: () => {} }, false), false);
  assert.equal(hasCameraApi({}), false);
  assert.equal(hasCameraApi(null), false);
  assert.equal(hasCameraApi(undefined), false);
});

test("isCameraSupported is false when the runtime has no camera API", () => {
  assert.equal(isCameraSupported(), false);
});
