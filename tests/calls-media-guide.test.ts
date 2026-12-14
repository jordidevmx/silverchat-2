// Platform detection and per-cause recovery steps.
import assert from "node:assert/strict";
import test from "node:test";
import {
  detectGuideRecipe,
  type PlatformInfo,
} from "../src/features/calls/lib/mediaGuidePlatform.ts";
import {
  guidePrimaryAction,
  mediaCauseSummary,
  mediaCauseTitle,
  mediaConsentCopy,
  mediaGuideSteps,
  mediaSuccessSummary,
  watcherSuccess,
} from "../src/features/calls/lib/mediaGuideSteps.ts";
import type { MediaDiagnosis, MediaDiagnosisCause } from "../src/features/calls/types.ts";

const IPHONE_SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";
const IPHONE_CHROME =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/123.0.6312.52 Mobile/15E148 Safari/604.1";
const ANDROID_CHROME =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Mobile Safari/537.36";
const DESKTOP =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36";

function platform(overrides: Partial<PlatformInfo> = {}): PlatformInfo {
  return {
    recipe: "desktop",
    browser: "chrome",
    os: "windows",
    standalone: false,
    ...overrides,
  };
}

function diagnosis(
  cause: MediaDiagnosisCause,
  overrides: Partial<MediaDiagnosis> = {},
): MediaDiagnosis {
  return {
    device: "mic",
    cause,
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
    ...overrides,
  };
}

test("Android Chrome, site and installed app", () => {
  assert.equal(detectGuideRecipe({ userAgent: ANDROID_CHROME }), "android-chrome");
  assert.equal(detectGuideRecipe({ userAgent: ANDROID_CHROME, standalone: true }), "android-pwa");
});

test("iOS Safari, installed app and non-Safari browsers", () => {
  assert.equal(detectGuideRecipe({ userAgent: IPHONE_SAFARI }), "ios-safari");
  assert.equal(detectGuideRecipe({ userAgent: IPHONE_SAFARI, standalone: true }), "ios-pwa");
  assert.equal(detectGuideRecipe({ userAgent: IPHONE_CHROME }), "generic");
});

test("iPadOS desktop UA counts as iOS via touch points", () => {
  assert.equal(
    detectGuideRecipe({ userAgent: DESKTOP, platform: "MacIntel", maxTouchPoints: 5 }),
    "ios-safari",
  );
  assert.equal(
    detectGuideRecipe({
      userAgent: DESKTOP,
      platform: "MacIntel",
      maxTouchPoints: 5,
      standalone: true,
    }),
    "ios-pwa",
  );
  assert.equal(detectGuideRecipe({ userAgent: DESKTOP, platform: "MacIntel" }), "desktop");
});

test("desktop and unknown user agents", () => {
  assert.equal(detectGuideRecipe({ userAgent: DESKTOP }), "desktop");
  assert.equal(detectGuideRecipe({ userAgent: "" }), "generic");
});

test("blocked steps depend on the platform and name the device", () => {
  const android = mediaGuideSteps(
    "blocked",
    platform({ recipe: "android-chrome", os: "android", browser: "chrome" }),
  );
  assert.equal(android.length, 4);
  assert.ok(android.some((step) => step.includes("{device}")));
  assert.deepEqual(
    mediaGuideSteps("blocked", platform({ recipe: "ios-safari", os: "ios", browser: "safari" })),
    [
      'Tap the "aA" icon in the address bar.',
      'Open "Website Settings".',
      'Set "{device}" to "Allow".',
      "Come back and tap Retry.",
    ],
  );
});

test("an unknown permission on iOS shows both the system and browser paths", () => {
  const steps = mediaGuideSteps(
    "blocked",
    platform({ recipe: "ios-safari", os: "ios", browser: "safari" }),
    { permissionUnknown: true },
  );
  assert.ok(
    steps.some((step) => /Settings/i.test(step)),
    "system path",
  );
  assert.ok(
    steps.some((step) => /aA/i.test(step)),
    "browser path",
  );
  assert.ok(steps.some((step) => /Website Settings/i.test(step)));
});

test("an unknown permission on Windows shows both Privacy and site settings", () => {
  const steps = mediaGuideSteps("blocked", platform(), { permissionUnknown: true });
  assert.ok(steps.some((step) => /Privacy/i.test(step)));
  assert.ok(steps.some((step) => /Site settings/i.test(step)));
});

test("no-device on Windows names the mute button, the cable and Sound → Input", () => {
  const steps = mediaGuideSteps("no-device", platform());
  assert.ok(steps.some((step) => /mute/i.test(step)));
  assert.ok(steps.some((step) => /Unplug/i.test(step)));
  assert.ok(steps.some((step) => /Sound → Input/i.test(step)));
});

test("os-blocked names the exact system privacy path", () => {
  assert.ok(
    mediaGuideSteps("os-blocked", platform()).some((step) => /Privacy → Microphone/i.test(step)),
  );
  assert.ok(
    mediaGuideSteps(
      "os-blocked",
      platform({ os: "macos", browser: "safari", recipe: "desktop" }),
    ).some((step) => /Privacy & Security → Microphone/i.test(step)),
  );
});

test("non-permission causes never show site-setting steps", () => {
  for (const cause of [
    "no-device",
    "busy",
    "unsupported",
    "insecure",
    "silent",
    "ok",
    "unknown",
  ] as const) {
    const steps = mediaGuideSteps(cause, platform());
    assert.ok(
      steps.every((step) => !/Site settings|Permissions|address bar/i.test(step)),
      `${cause} leaked a site-setting step`,
    );
  }
  assert.deepEqual(mediaGuideSteps("ok", platform()), []);
  assert.deepEqual(mediaGuideSteps("unknown", platform()), []);
});

test("cause titles are distinct for the new causes", () => {
  assert.equal(mediaCauseTitle("silent", "mic"), "No sound is arriving from your microphone");
  assert.equal(mediaCauseTitle("no-device", "mic"), "No microphone available");
  assert.equal(mediaCauseTitle("os-blocked", "mic"), "Your system is blocking the microphone");
  assert.equal(mediaCauseTitle("blocked", "mic"), "Your microphone is blocked");
  assert.equal(mediaCauseTitle("missing", "camera"), "No camera found");
});

test("cause summaries explain the layer without jargon", () => {
  assert.ok(mediaCauseSummary("no-device", "mic").includes("permission is fine"));
  assert.ok(mediaCauseSummary("blocked", "mic", "unknown").includes("system"));
  assert.ok(mediaCauseSummary("os-blocked", "camera").includes("system"));
  assert.ok(mediaCauseSummary("insecure", "camera").includes("camera"));
});

test("no-device summary never claims permission is fine unless granted", () => {
  const granted = mediaCauseSummary("no-device", "mic", "granted");
  assert.match(granted, /permission is fine/i);
  for (const permission of ["prompt", "unknown"] as const) {
    const summary = mediaCauseSummary("no-device", "mic", permission);
    assert.doesNotMatch(summary, /permission is fine/i);
    assert.match(summary, /asked it directly/i);
  }
  assert.notEqual(
    mediaCauseSummary("no-device", "camera", "prompt"),
    mediaCauseSummary("no-device", "mic", "prompt"),
  );
});

test("consent copy is device-specific and offers the combo", () => {
  const mic = mediaConsentCopy("mic");
  assert.equal(mic.title, "Do you want people to hear you in the call?");
  assert.equal(mic.primary, "Use microphone");
  assert.equal(mic.combo, "Use microphone and camera");
  const camera = mediaConsentCopy("camera");
  assert.equal(camera.title, "Do you want people to see you in the call?");
  assert.equal(camera.primary, "Use camera");
  assert.notEqual(camera.summary, mic.summary);
});

test("camera steps never instruct the microphone", () => {
  const system = mediaGuideSteps("os-blocked", platform(), { device: "camera" });
  assert.ok(system.some((step) => /Camera/i.test(step)));
  assert.ok(system.every((step) => !/microphone/i.test(step)));

  const missing = mediaGuideSteps("no-device", platform(), { device: "camera" });
  assert.ok(missing.every((step) => !/microphone/i.test(step)));
  assert.ok(missing.every((step) => !/mute button/i.test(step)));
});

test("camera success never claims a sound test", () => {
  assert.equal(mediaSuccessSummary("camera", "unavailable"), "Done, they can see you.");
  assert.equal(
    mediaSuccessSummary("mic", "unavailable"),
    "The device is connected. We could not test the sound on this browser.",
  );
  assert.equal(mediaSuccessSummary("mic", "heard"), "Done, they can hear you.");
});

test("a watcher-driven ok is a resumable success", () => {
  assert.equal(watcherSuccess(diagnosis("ok")), true);
  assert.equal(watcherSuccess(diagnosis("blocked")), false);
  assert.equal(watcherSuccess(undefined), false);
});

test("the primary action follows the cause", () => {
  assert.deepEqual(guidePrimaryAction(diagnosis("insecure"), false), {
    label: "Close",
    kind: "close",
  });
  assert.deepEqual(guidePrimaryAction(diagnosis("blocked"), false), {
    label: "I changed it, check again",
    kind: "repair",
  });
  assert.deepEqual(guidePrimaryAction(diagnosis("os-blocked"), false), {
    label: "I changed it, check again",
    kind: "repair",
  });
  assert.deepEqual(guidePrimaryAction(diagnosis("no-device"), false), {
    label: "Find microphone",
    kind: "repair",
  });
  assert.deepEqual(guidePrimaryAction(diagnosis("device-missing", { device: "camera" }), false), {
    label: "Find camera",
    kind: "repair",
  });
  assert.deepEqual(guidePrimaryAction(diagnosis("busy"), false), {
    label: "Try again",
    kind: "repair",
  });
  assert.deepEqual(guidePrimaryAction(diagnosis("silent"), true), {
    label: "Try again",
    kind: "repair",
  });
  assert.deepEqual(guidePrimaryAction(diagnosis("ok"), true), {
    label: "Back to the call",
    kind: "close",
  });
  assert.deepEqual(guidePrimaryAction(diagnosis("ok"), false), {
    label: "Continue",
    kind: "close",
  });
});
