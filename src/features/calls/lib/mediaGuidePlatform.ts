// Which step recipe a user sees, plus the browser/OS families the copy needs.
// Pure and injectable so the platform matrix is testable without a browser;
// the PWA install hook stays untouched.
import type { BrowserFamily, OsFamily } from "../types.ts";

export type MediaGuideRecipe =
  | "android-chrome"
  | "android-pwa"
  | "ios-safari"
  | "ios-pwa"
  | "desktop"
  | "generic";

export interface PlatformInput {
  userAgent: string;
  platform?: string;
  maxTouchPoints?: number;
  standalone?: boolean;
  /** navigator.brave?.isBrave() when available; the UA is the fallback. */
  isBrave?: boolean;
}

export interface PlatformInfo {
  recipe: MediaGuideRecipe;
  browser: BrowserFamily;
  os: OsFamily;
  standalone: boolean;
}

function detectBrowser(ua: string, isBrave: boolean): BrowserFamily {
  if (isBrave || /Brave\//i.test(ua)) return "brave";
  if (/Edg\//i.test(ua)) return "edge";
  if (/SamsungBrowser\//i.test(ua)) return "samsung";
  if (/Firefox\/|FxiOS\//i.test(ua)) return "firefox";
  if (/Chrome\/|CriOS\//i.test(ua)) return "chrome";
  if (/Safari\//i.test(ua)) return "safari";
  return "other";
}

function detectOs(ua: string, platform?: string, maxTouchPoints?: number): OsFamily {
  // iPadOS reports a desktop Mac UA; touch points are what expose it.
  const isIPadOS = platform === "MacIntel" && (maxTouchPoints ?? 0) > 1;
  if (isIPadOS) return "ios";
  // navigator.platform is not spoofed by DevTools UA emulation: an explicit
  // desktop platform wins over a mobile UA so emulated phones keep desktop
  // guidance instead of Android/iOS steps.
  if (platform === "Win32" || platform === "Win64") return "windows";
  if (platform === "MacIntel") return "macos";
  if (platform?.startsWith("Linux")) {
    if (/Android/.test(ua) && /^Linux (arm|aarch64)/.test(platform)) return "android";
    return "linux";
  }
  if (/iPhone|iPad|iPod/.test(ua)) return "ios";
  if (/Android/.test(ua)) return "android";
  if (/Windows/.test(ua)) return "windows";
  if (/Macintosh|Mac OS X/.test(ua)) return "macos";
  if (/Linux/.test(ua)) return "linux";
  return "other";
}

export function detectPlatform(input: PlatformInput): PlatformInfo {
  const ua = input.userAgent ?? "";
  const standalone = input.standalone ?? false;
  const browser = detectBrowser(ua, input.isBrave ?? false);
  const os = detectOs(ua, input.platform, input.maxTouchPoints);

  if (!ua) return { recipe: "generic", browser, os, standalone };

  if (os === "ios") {
    if (standalone) return { recipe: "ios-pwa", browser, os, standalone };
    // Every iOS browser uses WebKit, but only Safari shows the "aA" menu.
    // Keep the historical UA heuristic so iPadOS (desktop UA) stays Safari.
    const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
    return { recipe: isSafari ? "ios-safari" : "generic", browser, os, standalone };
  }

  if (os === "android") {
    return { recipe: standalone ? "android-pwa" : "android-chrome", browser, os, standalone };
  }

  return { recipe: "desktop", browser, os, standalone };
}

export function detectGuideRecipe(input: PlatformInput): MediaGuideRecipe {
  return detectPlatform(input).recipe;
}
