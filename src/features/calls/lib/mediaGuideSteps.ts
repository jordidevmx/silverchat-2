// Recovery steps as English source keys; useCallText translates them and
// fills {device}. Permission steps only apply to a blocked permission — a
// missing or busy device cannot be fixed from site settings.
import type {
  MediaAvailability,
  MediaDevice,
  MediaDiagnosis,
  MediaDiagnosisCause,
  OsFamily,
} from "../types.ts";
import type { PlatformInfo } from "./mediaGuidePlatform.ts";

export const DEVICE_LABEL = {
  mic: "microphone",
  camera: "camera",
} as const;

const blocked: Record<PlatformInfo["recipe"], string[]> = {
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

function systemPermissionSteps(os: OsFamily, device: MediaDevice): string[] {
  const mic = device === "mic";
  switch (os) {
    case "windows":
      return [
        "Open the Start menu.",
        'Open "Settings".',
        mic ? 'Open "Privacy → Microphone".' : 'Open "Privacy → Camera".',
        mic
          ? 'Turn on "Allow apps to access your microphone" and "Allow desktop apps to access your microphone".'
          : 'Turn on "Allow apps to access your camera" and "Allow desktop apps to access your camera".',
        "Restart your browser.",
      ];
    case "macos":
      return [
        "Open the Apple menu.",
        'Open "System Settings".',
        mic ? 'Open "Privacy & Security → Microphone".' : 'Open "Privacy & Security → Camera".',
        "Turn on your browser.",
        "Restart your browser.",
      ];
    case "linux":
      return [
        "Open your system settings.",
        'Open "Privacy" or "Sound".',
        mic ? "Allow your browser to use the microphone." : "Allow your browser to use the camera.",
        "Restart your browser.",
      ];
    case "android":
      return [
        'Open your phone\'s "Settings".',
        'Open "Apps", then your browser.',
        mic ? 'Open "Permissions", then "Microphone".' : 'Open "Permissions", then "Camera".',
        'Choose "Allow", then come back and tap Retry.',
      ];
    case "ios":
      return [
        'Open the "Settings" app.',
        'Find your browser or "SilverChat".',
        mic ? "Allow microphone access." : "Allow camera access.",
        "Come back and tap Retry.",
      ];
    default:
      return [
        "Open your system privacy settings.",
        mic ? "Allow your browser to use the microphone." : "Allow your browser to use the camera.",
        "Come back and tap Retry.",
      ];
  }
}

function noDeviceSteps(os: OsFamily, device: MediaDevice): string[] {
  const mic = device === "mic";
  if (os === "windows") {
    return mic
      ? [
          "If your microphone has a mute button, tap it to turn it on.",
          "Unplug the microphone and plug it back in. If it uses a hub, connect it directly to the PC.",
          "Open the Start menu → Settings → System → Sound → Input and choose your microphone.",
          "If it still does not appear, restart the computer.",
        ]
      : [
          "Check that the camera is connected and is not covered or used by another app.",
          "Unplug the camera and plug it back in. If it uses a hub, connect it directly to the PC.",
          "Open the Start menu → Settings → Privacy → Camera and allow your browser.",
          "If it still does not appear, restart the computer.",
        ];
  }
  if (os === "macos") {
    return mic
      ? [
          "If your microphone has a mute button, tap it to turn it on.",
          "Unplug the microphone and plug it back in.",
          "Open System Settings → Sound → Input and choose your microphone.",
          "If it still does not appear, restart the computer.",
        ]
      : [
          "Check that the camera is connected and is not covered or used by another app.",
          "Unplug the camera and plug it back in.",
          "Open System Settings → Privacy & Security → Camera and allow your browser.",
          "If it still does not appear, restart the computer.",
        ];
  }
  if (os === "android" || os === "ios") {
    return mic
      ? [
          "If your microphone has a mute button, tap it to turn it on.",
          "Unplug and reconnect it if it is external.",
          "Open your phone's settings and check the microphone permission.",
          "Come back and tap Retry.",
        ]
      : [
          "Check that the camera is connected and is not covered or used by another app.",
          "Unplug and reconnect it if it is external.",
          "Open your phone's settings and check the camera permission.",
          "Come back and tap Retry.",
        ];
  }
  return mic
    ? [
        "If your microphone has a mute button, tap it to turn it on.",
        "Unplug the microphone and plug it back in.",
        "Open your system sound settings and choose your microphone.",
        "If it still does not appear, restart the computer.",
      ]
    : [
        "Check that the camera is connected and is not covered or used by another app.",
        "Unplug the camera and plug it back in.",
        "Open your system privacy settings and allow your browser to use the camera.",
        "If it still does not appear, restart the computer.",
      ];
}

function deviceMissingSteps(): string[] {
  return [
    'The default "{device}" is not available.',
    "Make sure it is connected, then tap Retry.",
    'If it still fails, choose another "{device}" in your system settings.',
  ];
}

export function mediaCauseTitle(
  cause: MediaDiagnosisCause | MediaAvailability,
  device: MediaDevice,
): string | null {
  // Separate keys per device: Spanish adjectives and articles inflect, and a
  // single "{device}" template would produce "cámara bloqueado".
  const mic = device === "mic";
  switch (cause) {
    case "ok":
      return "You are all set";
    case "insecure":
      return mic ? "This page cannot use the microphone" : "This page cannot use the camera";
    case "unsupported":
      return mic ? "This browser cannot use the microphone" : "This browser cannot use the camera";
    case "blocked":
      return mic ? "Your microphone is blocked" : "Your camera is blocked";
    case "os-blocked":
      return mic ? "Your system is blocking the microphone" : "Your system is blocking the camera";
    case "no-device":
      return mic ? "No microphone available" : "No camera available";
    case "device-missing":
      return mic
        ? "The default microphone is not available"
        : "The default camera is not available";
    case "busy":
      return mic ? "Your microphone is busy" : "Your camera is busy";
    case "constraints":
      return mic
        ? "The microphone settings are not supported"
        : "The camera settings are not supported";
    case "silent":
      return "No sound is arriving from your microphone";
    case "missing":
      return mic ? "No microphone found" : "No camera found";
    case "unknown":
      return null;
    default:
      return null;
  }
}

export function mediaSuccessSummary(
  device: MediaDevice,
  levelCheck: "heard" | "silent" | "unavailable",
): string {
  if (device === "camera") return "Done, they can see you.";
  if (levelCheck === "unavailable") {
    return "The device is connected. We could not test the sound on this browser.";
  }
  return "Done, they can hear you.";
}

/** A watcher-written ok means the device recovered while the guide was open. */
export function watcherSuccess(diagnosis?: MediaDiagnosis | null): boolean {
  return diagnosis?.cause === "ok";
}

export function mediaGuideSteps(
  cause: MediaDiagnosisCause,
  platform: PlatformInfo,
  options: { permissionUnknown?: boolean; device?: MediaDevice } = {},
): string[] {
  const device = options.device ?? "mic";
  switch (cause) {
    case "blocked": {
      const site = blocked[platform.recipe];
      return options.permissionUnknown
        ? [...systemPermissionSteps(platform.os, device), ...site]
        : [...site];
    }
    case "os-blocked":
      return systemPermissionSteps(platform.os, device);
    case "no-device":
      return noDeviceSteps(platform.os, device);
    case "device-missing":
      return deviceMissingSteps();
    case "busy":
      return [
        "Close other apps that may be using it, such as another call or recording app.",
        "Then tap Retry.",
      ];
    case "constraints":
      return [
        "The browser asked for a setting this device does not support.",
        "Tap Retry to use the default settings.",
      ];
    case "unsupported":
      return [
        "This browser cannot use it for calls.",
        "Try Chrome, Edge or Safari on this device.",
      ];
    case "insecure":
      return [
        "Open this page with https:// instead of http://.",
        "If you are testing on your own computer, http://localhost is allowed.",
      ];
    case "silent":
      return [
        "If your microphone has a mute button, tap it to turn it on.",
        "Raise the input volume in your system sound settings.",
        "Speak again and tap Retry.",
      ];
    default:
      return [];
  }
}

export function mediaCauseSummary(
  cause: MediaDiagnosisCause,
  device: MediaDevice,
  permission: PermissionState | "unknown" = "granted",
): string {
  const mic = device === "mic";
  switch (cause) {
    case "insecure":
      return mic
        ? "Open this page with https:// so the browser can ask for the microphone."
        : "Open this page with https:// so the browser can ask for the camera.";
    case "unsupported":
      return mic
        ? "This browser does not let the page use the microphone."
        : "This browser does not let the page use the camera.";
    case "blocked":
      return permission === "unknown"
        ? "The browser or the system is blocking it."
        : "The site permission is set to Block.";
    case "os-blocked":
      return "The browser permission is fine; the system is blocking it.";
    case "no-device":
      // Only a granted site permission may be called "fine"; with prompt or
      // unknown the truthful statement is that the browser sees no device.
      if (permission !== "granted") {
        return mic
          ? "The browser sees no microphone. We asked it directly and no device answered."
          : "The browser sees no camera. We asked it directly and no device answered.";
      }
      return mic
        ? "The browser permission is fine, but the system is not giving the browser any microphone."
        : "The browser permission is fine, but the system is not giving the browser any camera.";
    case "device-missing":
      return "The default device is not available; we will try the others.";
    case "busy":
      return "Another app or driver is holding the device.";
    case "constraints":
      return "The requested settings are not supported by this device.";
    case "silent":
      return "The device opened, but the sound check heard nothing.";
    case "ok":
      return "The device is ready.";
    default:
      return "We have not identified the cause yet.";
  }
}

/** Friendly pre-permission card copy (Meet-style workflow, SilverChat voice).
 * Shown before any getUserMedia when the site permission is not granted. */
export function mediaConsentCopy(device: MediaDevice): {
  title: string;
  summary: string;
  primary: string;
  combo: string;
} {
  return device === "mic"
    ? {
        title: "Do you want people to hear you in the call?",
        summary: "You can turn off your microphone anytime during the call.",
        primary: "Use microphone",
        combo: "Use microphone and camera",
      }
    : {
        title: "Do you want people to see you in the call?",
        summary: "You can turn off your camera anytime during the call.",
        primary: "Use camera",
        combo: "Use microphone and camera",
      };
}

export function guidePrimaryAction(
  diagnosis: MediaDiagnosis,
  inCall: boolean,
): { label: string; kind: "repair" | "close" } {
  switch (diagnosis.cause) {
    case "insecure":
    case "unsupported":
      return { label: "Close", kind: "close" };
    case "blocked":
    case "os-blocked":
      return { label: "I changed it, check again", kind: "repair" };
    case "no-device":
    case "device-missing":
      return {
        label: diagnosis.device === "mic" ? "Find microphone" : "Find camera",
        kind: "repair",
      };
    case "busy":
    case "constraints":
    case "unknown":
    case "silent":
      return { label: "Try again", kind: "repair" };
    case "ok":
      return inCall
        ? { label: "Back to the call", kind: "close" }
        : { label: "Continue", kind: "close" };
    default:
      return { label: "Close", kind: "close" };
  }
}
