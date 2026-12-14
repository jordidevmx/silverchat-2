// Browser/OS/PWA detection feeds both the diagnosis and the step recipes.
import assert from "node:assert/strict";
import test from "node:test";
import { detectGuideRecipe, detectPlatform } from "../src/features/calls/lib/mediaGuidePlatform.ts";

const WINDOWS_CHROME =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36";
const WINDOWS_BRAVE = `${WINDOWS_CHROME} Brave/1.64`;
const WINDOWS_EDGE = `${WINDOWS_CHROME} Edg/159.0.0.0`;
const WINDOWS_FIREFOX =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:130.0) Gecko/20100101 Firefox/130.0";
const MAC_CHROME =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36";
const LINUX_CHROME =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36";
const IPHONE_SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";
const IPHONE_CHROME =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/123.0.6312.52 Mobile/15E148 Safari/604.1";
const ANDROID_CHROME =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Mobile Safari/537.36";
const ANDROID_SAMSUNG =
  "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/25.0 Chrome/121.0.0.0 Mobile Safari/537.36";

test("Brave is detected before Chrome, from the flag or the UA", () => {
  assert.equal(detectPlatform({ userAgent: WINDOWS_CHROME, isBrave: true }).browser, "brave");
  assert.equal(detectPlatform({ userAgent: WINDOWS_BRAVE }).browser, "brave");
});

test("the other browser families are detected", () => {
  assert.equal(detectPlatform({ userAgent: WINDOWS_CHROME }).browser, "chrome");
  assert.equal(detectPlatform({ userAgent: WINDOWS_EDGE }).browser, "edge");
  assert.equal(detectPlatform({ userAgent: WINDOWS_FIREFOX }).browser, "firefox");
  assert.equal(detectPlatform({ userAgent: IPHONE_SAFARI }).browser, "safari");
  assert.equal(detectPlatform({ userAgent: IPHONE_CHROME }).browser, "chrome");
  assert.equal(detectPlatform({ userAgent: ANDROID_SAMSUNG }).browser, "samsung");
  assert.equal(detectPlatform({ userAgent: "" }).browser, "other");
});

test("the OS is detected, with iOS before macOS and Android before Linux", () => {
  assert.equal(detectPlatform({ userAgent: WINDOWS_CHROME }).os, "windows");
  assert.equal(detectPlatform({ userAgent: MAC_CHROME }).os, "macos");
  assert.equal(detectPlatform({ userAgent: LINUX_CHROME }).os, "linux");
  assert.equal(detectPlatform({ userAgent: ANDROID_CHROME }).os, "android");
  assert.equal(detectPlatform({ userAgent: IPHONE_SAFARI }).os, "ios");
  assert.equal(
    detectPlatform({ userAgent: MAC_CHROME, platform: "MacIntel", maxTouchPoints: 5 }).os,
    "ios",
  );
  assert.equal(detectPlatform({ userAgent: "" }).os, "other");
});

test("the recipe matrix is unchanged", () => {
  assert.equal(detectPlatform({ userAgent: ANDROID_CHROME }).recipe, "android-chrome");
  assert.equal(
    detectPlatform({ userAgent: ANDROID_CHROME, standalone: true }).recipe,
    "android-pwa",
  );
  assert.equal(detectPlatform({ userAgent: IPHONE_SAFARI }).recipe, "ios-safari");
  assert.equal(detectPlatform({ userAgent: IPHONE_SAFARI, standalone: true }).recipe, "ios-pwa");
  assert.equal(
    detectPlatform({ userAgent: MAC_CHROME, platform: "MacIntel", maxTouchPoints: 5 }).recipe,
    "ios-safari",
  );
  assert.equal(
    detectPlatform({
      userAgent: MAC_CHROME,
      platform: "MacIntel",
      maxTouchPoints: 5,
      standalone: true,
    }).recipe,
    "ios-pwa",
  );
  assert.equal(detectPlatform({ userAgent: WINDOWS_CHROME }).recipe, "desktop");
  assert.equal(detectPlatform({ userAgent: IPHONE_CHROME }).recipe, "generic");
  assert.equal(detectPlatform({ userAgent: "" }).recipe, "generic");
});

test("detectGuideRecipe delegates to detectPlatform", () => {
  const inputs = [
    { userAgent: ANDROID_CHROME },
    { userAgent: ANDROID_CHROME, standalone: true },
    { userAgent: IPHONE_SAFARI },
    { userAgent: IPHONE_SAFARI, standalone: true },
    { userAgent: WINDOWS_CHROME },
    { userAgent: "" },
  ];
  for (const input of inputs) {
    assert.equal(detectGuideRecipe(input), detectPlatform(input).recipe);
  }
});

test("DevTools Android emulation on Windows shows desktop Windows guidance", () => {
  const info = detectPlatform({
    userAgent: ANDROID_CHROME,
    platform: "Win32",
    maxTouchPoints: 5,
  });
  assert.equal(info.os, "windows");
  assert.equal(info.recipe, "desktop");
});

test("real Android keeps android guidance", () => {
  assert.equal(
    detectPlatform({ userAgent: ANDROID_CHROME, platform: "Linux armv8l" }).os,
    "android",
  );
  assert.equal(
    detectPlatform({ userAgent: ANDROID_CHROME, platform: "Linux aarch64" }).recipe,
    "android-chrome",
  );
});

test("iPhone UA emulated on Windows shows desktop", () => {
  assert.equal(detectPlatform({ userAgent: IPHONE_SAFARI, platform: "Win32" }).os, "windows");
});

test("iPadOS desktop UA with touch stays iOS", () => {
  assert.equal(
    detectPlatform({ userAgent: MAC_CHROME, platform: "MacIntel", maxTouchPoints: 5 }).os,
    "ios",
  );
});
