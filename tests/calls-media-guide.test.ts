// Platform detection and per-cause recovery steps.
import assert from "node:assert/strict";
import test from "node:test";
import { detectGuideRecipe } from "../src/features/calls/lib/mediaGuidePlatform.ts";
import { mediaGuideSteps } from "../src/features/calls/lib/mediaGuideSteps.ts";

const IPHONE_SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";
const IPHONE_CHROME =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/123.0.6312.52 Mobile/15E148 Safari/604.1";
const ANDROID_CHROME =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Mobile Safari/537.36";
const DESKTOP =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36";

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
  const android = mediaGuideSteps("blocked", "android-chrome");
  assert.equal(android.length, 4);
  assert.ok(android.some((step) => step.includes("{device}")));
  assert.deepEqual(mediaGuideSteps("blocked", "ios-safari"), [
    'Tap the "aA" icon in the address bar.',
    'Open "Website Settings".',
    'Set "{device}" to "Allow".',
    "Come back and tap Retry.",
  ]);
});

test("non-permission causes never show site-setting steps", () => {
  for (const cause of ["missing", "busy", "unsupported"] as const) {
    const steps = mediaGuideSteps(cause, "android-chrome");
    assert.ok(steps.length > 0);
    assert.ok(steps.every((step) => !/Site settings|Permissions|address bar/i.test(step)));
  }
  assert.deepEqual(mediaGuideSteps("ok", "desktop"), []);
  assert.deepEqual(mediaGuideSteps("unknown", "desktop"), []);
});
