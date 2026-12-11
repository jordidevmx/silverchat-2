// Which step recipe a user sees. Pure and injectable so the platform matrix is
// testable without a browser; the PWA install hook stays untouched.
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
}

export function detectGuideRecipe(input: PlatformInput): MediaGuideRecipe {
  const ua = input.userAgent ?? "";
  if (!ua) return "generic";

  // iPadOS reports a desktop Mac UA; touch points are what expose it.
  const isIPadOS = input.platform === "MacIntel" && (input.maxTouchPoints ?? 0) > 1;
  const isIOS = /iPhone|iPad|iPod/.test(ua) || isIPadOS;
  if (isIOS) {
    if (input.standalone) return "ios-pwa";
    // Every iOS browser uses WebKit, but only Safari shows the "aA" menu.
    const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
    return isSafari ? "ios-safari" : "generic";
  }

  if (/Android/.test(ua)) return input.standalone ? "android-pwa" : "android-chrome";
  return "desktop";
}
