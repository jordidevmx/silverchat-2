// Layered diagnosis: page, API, permission, device presence, busy and
// constraints are distinguishable, and a missing enumerator never becomes a
// false "no device".
import assert from "node:assert/strict";
import test from "node:test";
import {
  diagnoseMedia,
  probeMedia,
  toAvailability,
} from "../src/features/calls/lib/mediaDiagnosis.ts";
import type { MediaDiagnosis } from "../src/features/calls/types.ts";

const WINDOWS_CHROME =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36";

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

function input(kind: MediaDeviceKind = "audioinput", id = "dev-1", label = "Studio mic") {
  return { kind, deviceId: id, groupId: "", label, toJSON: () => ({}) } as MediaDeviceInfo;
}

const baseDeps = {
  isSecureContext: true,
  userAgent: WINDOWS_CHROME,
} as const;

test("a non-secure page is insecure, even with a working API", async () => {
  const diagnosis = await diagnoseMedia("mic", {
    ...baseDeps,
    isSecureContext: false,
    getUserMedia: async () => stream(),
    queryPermission: async () => "granted",
  });
  assert.equal(diagnosis.cause, "insecure");
});

test("no getUserMedia is unsupported", async () => {
  const diagnosis = await diagnoseMedia("mic", {
    ...baseDeps,
    getUserMedia: undefined,
    queryPermission: async () => "prompt",
  });
  assert.equal(diagnosis.cause, "unsupported");
});

test("a denied permission is blocked without probing", async () => {
  let probed = 0;
  const diagnosis = await diagnoseMedia("mic", {
    ...baseDeps,
    queryPermission: async () => "denied",
    enumerateDevices: async () => [input()],
    getUserMedia: async () => {
      probed++;
      return stream();
    },
  });
  assert.equal(diagnosis.cause, "blocked");
  assert.equal(probed, 0);
});

test("granted with zero enumerated inputs still probes; the probe decides", async () => {
  const ok = await diagnoseMedia(
    "mic",
    {
      ...baseDeps,
      queryPermission: async () => "granted",
      enumerateDevices: async () => [],
      getUserMedia: async () => stream(),
    },
    { active: true },
  );
  assert.equal(ok.cause, "ok");

  const missing = await diagnoseMedia(
    "mic",
    {
      ...baseDeps,
      queryPermission: async () => "granted",
      enumerateDevices: async () => [],
      getUserMedia: async () => {
        throw new DOMException("none", "NotFoundError");
      },
    },
    { active: true },
  );
  assert.equal(missing.cause, "no-device");
  assert.equal(missing.errorName, "NotFoundError");
  assert.equal(missing.errorMessage, "none");
});

test("passive granted with zero inputs hints no-device without probing", async () => {
  let probed = 0;
  const diagnosis = await diagnoseMedia("mic", {
    ...baseDeps,
    queryPermission: async () => "granted",
    enumerateDevices: async () => [],
    getUserMedia: async () => {
      probed++;
      return stream();
    },
  });
  assert.equal(diagnosis.cause, "no-device");
  assert.equal(probed, 0);
});

test("without an enumerator the active probe still decides", async () => {
  const stopped: string[] = [];
  const diagnosis = await diagnoseMedia(
    "mic",
    {
      ...baseDeps,
      queryPermission: async () => "granted",
      getUserMedia: async () => stream(stopped),
    },
    { active: true },
  );
  assert.equal(diagnosis.cause, "ok");
  assert.equal(diagnosis.enumerated, false);
  assert.equal(diagnosis.active, true);
  assert.deepEqual(stopped, ["audio"]);
});

test("probeMedia keeps the working track for the caller", async () => {
  const stopped: string[] = [];
  const { diagnosis, track } = await probeMedia("mic", {
    ...baseDeps,
    queryPermission: async () => "granted",
    getUserMedia: async () => stream(stopped),
  });
  assert.equal(diagnosis.cause, "ok");
  assert.ok(track);
  assert.deepEqual(stopped, []);
  track?.stop();
  assert.deepEqual(stopped, ["audio"]);
});

test("NotFoundError with zero inputs is no-device", async () => {
  const diagnosis = await diagnoseMedia(
    "mic",
    {
      ...baseDeps,
      queryPermission: async () => "prompt",
      enumerateDevices: async () => [],
      getUserMedia: async () => {
        throw new DOMException("missing", "NotFoundError");
      },
    },
    { active: true },
  );
  assert.equal(diagnosis.cause, "no-device");
  assert.equal(diagnosis.errorName, "NotFoundError");
});

test("NotFoundError with inputs is device-missing", async () => {
  const diagnosis = await diagnoseMedia(
    "mic",
    {
      ...baseDeps,
      queryPermission: async () => "prompt",
      enumerateDevices: async () => [input()],
      getUserMedia: async () => {
        throw new DOMException("missing default", "NotFoundError");
      },
    },
    { active: true },
  );
  assert.equal(diagnosis.cause, "device-missing");
});

test("NotAllowedError with granted permission is an OS block", async () => {
  const diagnosis = await diagnoseMedia(
    "mic",
    {
      ...baseDeps,
      queryPermission: async () => "granted",
      enumerateDevices: async () => [input()],
      getUserMedia: async () => {
        throw new DOMException("os", "NotAllowedError");
      },
    },
    { active: true },
  );
  assert.equal(diagnosis.cause, "os-blocked");
  assert.equal(diagnosis.permission, "granted");
});

test("NotAllowedError with an unknown permission shows both layers", async () => {
  const diagnosis = await diagnoseMedia(
    "mic",
    {
      ...baseDeps,
      queryPermission: async () => {
        throw new TypeError("unsupported permission name");
      },
      enumerateDevices: async () => [input()],
      getUserMedia: async () => {
        throw new DOMException("unknown", "NotAllowedError");
      },
    },
    { active: true },
  );
  assert.equal(diagnosis.cause, "blocked");
  assert.equal(diagnosis.permission, "unknown");
  assert.equal(diagnosis.permissionUnknown, true);
});

test("NotReadableError and TrackStartError are busy", async () => {
  for (const name of ["NotReadableError", "TrackStartError"]) {
    const diagnosis = await diagnoseMedia(
      "mic",
      {
        ...baseDeps,
        queryPermission: async () => "granted",
        enumerateDevices: async () => [input()],
        getUserMedia: async () => {
          throw new DOMException("busy", name);
        },
      },
      { active: true },
    );
    assert.equal(diagnosis.cause, "busy");
  }
});

test("OverconstrainedError is constraints and an unknown error is unknown", async () => {
  const constrained = await diagnoseMedia(
    "mic",
    {
      ...baseDeps,
      queryPermission: async () => "granted",
      enumerateDevices: async () => [input()],
      getUserMedia: async () => {
        throw new DOMException("constraints", "OverconstrainedError");
      },
    },
    { active: true },
  );
  assert.equal(constrained.cause, "constraints");

  const unknown = await diagnoseMedia(
    "mic",
    {
      ...baseDeps,
      queryPermission: async () => "granted",
      enumerateDevices: async () => [input()],
      getUserMedia: async () => {
        throw new Error("boom");
      },
    },
    { active: true },
  );
  assert.equal(unknown.cause, "unknown");
});

test("a deviceId becomes an exact constraint", async () => {
  let seen: MediaStreamConstraints | null = null;
  await diagnoseMedia(
    "mic",
    {
      ...baseDeps,
      queryPermission: async () => "prompt",
      enumerateDevices: async () => [input()],
      getUserMedia: async (constraints) => {
        seen = constraints;
        return stream();
      },
    },
    { active: true, deviceId: "dev-1" },
  );
  assert.deepEqual(seen, { audio: { deviceId: { exact: "dev-1" } } });
});

test("the camera asks for video only", async () => {
  let seen: MediaStreamConstraints | null = null;
  await diagnoseMedia(
    "camera",
    {
      ...baseDeps,
      queryPermission: async () => "prompt",
      enumerateDevices: async () => [input("videoinput", "cam-1")],
      getUserMedia: async (constraints) => {
        seen = constraints;
        return stream([], "video");
      },
    },
    { active: true },
  );
  assert.deepEqual(seen, { video: true });
});

test("labels are exposed only when the permission is granted", async () => {
  const granted = await diagnoseMedia("mic", {
    ...baseDeps,
    queryPermission: async () => "granted",
    enumerateDevices: async () => [input()],
    getUserMedia: async () => stream(),
  });
  assert.deepEqual(granted.labels, ["Studio mic"]);

  const prompt = await diagnoseMedia("mic", {
    ...baseDeps,
    queryPermission: async () => "prompt",
    enumerateDevices: async () => [input("audioinput", "dev-1", "")],
    getUserMedia: async () => stream(),
  });
  assert.deepEqual(prompt.labels, []);
});

test("toAvailability maps the precise cause to the coarse truth", () => {
  const base: MediaDiagnosis = {
    device: "mic",
    cause: "blocked",
    permission: "granted",
    permissionUnknown: false,
    secure: true,
    supported: true,
    inputs: 1,
    enumerated: true,
    labels: [],
    browser: "chrome",
    os: "windows",
    standalone: false,
    active: true,
  };
  assert.equal(toAvailability({ ...base, cause: "ok" }), "ok");
  assert.equal(toAvailability({ ...base, cause: "os-blocked" }), "blocked");
  assert.equal(toAvailability({ ...base, cause: "blocked" }), "blocked");
  assert.equal(toAvailability({ ...base, cause: "no-device" }), "missing");
  assert.equal(toAvailability({ ...base, cause: "device-missing" }), "missing");
  assert.equal(toAvailability({ ...base, cause: "constraints" }), "missing");
  assert.equal(toAvailability({ ...base, cause: "busy" }), "busy");
  assert.equal(toAvailability({ ...base, cause: "unsupported" }), "unsupported");
  assert.equal(toAvailability({ ...base, cause: "insecure" }), "unsupported");
  assert.equal(toAvailability({ ...base, cause: "unknown" }), "unknown");
});
