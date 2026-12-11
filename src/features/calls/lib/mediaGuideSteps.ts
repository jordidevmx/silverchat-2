// Recovery steps as English source keys; useCallText translates them and
// fills {device}. Permission steps only apply to a blocked permission — a
// missing or busy device cannot be fixed from site settings.
import type { MediaAvailability, MediaDevice } from "../types.ts";
import type { MediaGuideRecipe } from "./mediaGuidePlatform.ts";

export const DEVICE_LABEL = {
  mic: "microphone",
  camera: "camera",
} as const;

const blocked: Record<MediaGuideRecipe, string[]> = {
  "android-chrome": [
    "Tap the lock or site-settings icon in the address bar.",
    'Open "Permissions".',
    'Set "{device}" to "Allow".',
    "Come back and tap Retry.",
  ],
  "android-pwa": [
    'Open your phone\'s "Settings".',
    'Open "Apps", then "SilverChat".',
    'Open "Permissions", then "{device}".',
    'Choose "Allow", then come back and tap Retry.',
  ],
  "ios-safari": [
    'Tap the "aA" icon in the address bar.',
    'Open "Website Settings".',
    'Set "{device}" to "Allow".',
    "Come back and tap Retry.",
  ],
  "ios-pwa": [
    'Open the "Settings" app.',
    'Find "SilverChat" or "Safari".',
    'Allow "{device}" access.',
    "Come back and tap Retry.",
  ],
  desktop: [
    "Select the lock icon next to the address.",
    'Open "Site settings".',
    'Set "{device}" to "Allow".',
    "Reload if the change does not apply, then tap Retry.",
  ],
  generic: [
    "Open your browser's site settings for SilverChat.",
    'Allow "{device}" for this site.',
    "Come back and tap Retry.",
  ],
};

export function mediaCauseTitle(cause: MediaAvailability, device: MediaDevice): string | null {
  // Separate keys per device: Spanish adjectives and articles inflect, and a
  // single "{device}" template would produce "cámara bloqueado".
  const mic = device === "mic";
  switch (cause) {
    case "blocked":
      return mic ? "Your microphone is blocked" : "Your camera is blocked";
    case "missing":
      return mic ? "No microphone found" : "No camera found";
    case "busy":
      return mic ? "Your microphone is busy" : "Your camera is busy";
    case "unsupported":
      return mic ? "This browser cannot use the microphone" : "This browser cannot use the camera";
    default:
      return null;
  }
}

export function mediaGuideSteps(cause: MediaAvailability, recipe: MediaGuideRecipe): string[] {
  switch (cause) {
    case "blocked":
      return [...blocked[recipe]];
    case "missing":
      return [
        "Make sure the device is available and connected.",
        "If it has a switch, turn it on.",
        "Then tap Retry.",
      ];
    case "busy":
      return [
        "Close other apps that may be using it, such as another call or recording app.",
        "Then tap Retry.",
      ];
    case "unsupported":
      return [
        "This browser cannot use it for calls.",
        "Try Chrome, Edge or Safari on this device.",
      ];
    default:
      return [];
  }
}
