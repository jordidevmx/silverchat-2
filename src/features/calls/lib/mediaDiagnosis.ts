// Layered media diagnosis: the Permissions API is a hint, device enumeration
// is evidence and a real getUserMedia probe is authoritative. Every browser
// API is injectable so the whole matrix is testable in Node.
import type {
  MediaAvailability,
  MediaDevice,
  MediaDiagnosis,
  MediaDiagnosisCause,
} from "../types.ts";
import { detectPlatform } from "./mediaGuidePlatform.ts";

export interface MediaDiagnosisDeps {
  /** Injectable for tests. `undefined` means the API is unavailable. */
  getUserMedia?: (constraints: MediaStreamConstraints) => Promise<MediaStream>;
  enumerateDevices?: () => Promise<MediaDeviceInfo[]>;
  queryPermission?: (name: PermissionName) => Promise<PermissionState | PermissionStatus>;
  isSecureContext?: boolean;
  userAgent?: string;
  platform?: string;
  maxTouchPoints?: number;
  standalone?: boolean;
  isBrave?: boolean;
}

export interface DiagnoseOptions {
  active?: boolean;
  /** A failure already known from a publish or toggle; mapped on top of the
   * passive data when the probe did not run. */
  error?: unknown;
  deviceId?: string;
}

function defaultGetUserMedia(): MediaDiagnosisDeps["getUserMedia"] {
  if (typeof navigator === "undefined") return undefined;
  const media = navigator.mediaDevices;
  if (!media?.getUserMedia) return undefined;
  return media.getUserMedia.bind(media);
}

function defaultEnumerateDevices(): MediaDiagnosisDeps["enumerateDevices"] {
  if (typeof navigator === "undefined") return undefined;
  const media = navigator.mediaDevices;
  if (!media?.enumerateDevices) return undefined;
  return media.enumerateDevices.bind(media);
}

function defaultQueryPermission(): MediaDiagnosisDeps["queryPermission"] {
  if (typeof navigator === "undefined" || !navigator.permissions?.query) return undefined;
  return (name) => navigator.permissions.query({ name });
}

function defaultUserAgent(): string {
  return typeof navigator !== "undefined" ? navigator.userAgent : "";
}

function defaultPlatform(): string | undefined {
  return typeof navigator !== "undefined" ? navigator.platform : undefined;
}

function defaultMaxTouchPoints(): number {
  return typeof navigator !== "undefined" ? navigator.maxTouchPoints : 0;
}

function defaultStandalone(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(display-mode: standalone)").matches === true
  );
}

function defaultIsBrave(): boolean {
  return typeof navigator !== "undefined" && Boolean((navigator as { brave?: unknown }).brave);
}

function defaultIsSecureContext(): boolean {
  // SSR is not a page; do not report it as insecure.
  return typeof window === "undefined" ? true : window.isSecureContext;
}

function permissionName(device: MediaDevice): PermissionName {
  return (device === "mic" ? "microphone" : "camera") as PermissionName;
}

function inputKind(device: MediaDevice): MediaDeviceKind {
  return device === "mic" ? "audioinput" : "videoinput";
}

function constraintsFor(device: MediaDevice, deviceId?: string): MediaStreamConstraints {
  if (device === "mic") {
    return deviceId ? { audio: { deviceId: { exact: deviceId } } } : { audio: true };
  }
  return deviceId ? { video: { deviceId: { exact: deviceId } } } : { video: true };
}

function errorNameOf(error: unknown): string {
  return (
    (error as { name?: string } | null)?.name ??
    (error as { cause?: { name?: string } } | null)?.cause?.name ??
    ""
  );
}

function errorMessageOf(error: unknown): string | undefined {
  const message =
    (error as { message?: unknown } | null)?.message ??
    (error as { cause?: { message?: unknown } } | null)?.cause?.message;
  return typeof message === "string" ? message : undefined;
}

const BLOCKED = new Set(["NotAllowedError", "PermissionDeniedError", "SecurityError"]);
const BUSY = new Set(["NotReadableError", "TrackStartError", "AbortError"]);

function mapError(
  error: unknown,
  permission: PermissionState | "unknown",
  inputs: number,
  enumerated: boolean,
): { cause: MediaDiagnosisCause; errorName?: string; errorMessage?: string } {
  const name = errorNameOf(error);
  const errorMessage = errorMessageOf(error);
  if (BLOCKED.has(name)) {
    return {
      cause: permission === "granted" ? "os-blocked" : "blocked",
      errorName: name,
      errorMessage,
    };
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return {
      cause: enumerated && inputs > 0 ? "device-missing" : "no-device",
      errorName: name,
      errorMessage,
    };
  }
  if (BUSY.has(name)) return { cause: "busy", errorName: name, errorMessage };
  if (name === "OverconstrainedError")
    return { cause: "constraints", errorName: name, errorMessage };
  return { cause: "unknown", errorName: name, errorMessage };
}

interface Inspected {
  diagnosis: MediaDiagnosis;
  canProbe: boolean;
  getUserMedia?: MediaDiagnosisDeps["getUserMedia"];
}

async function inspect(device: MediaDevice, deps: MediaDiagnosisDeps): Promise<Inspected> {
  const getUserMedia = "getUserMedia" in deps ? deps.getUserMedia : defaultGetUserMedia();
  const enumerateDevices =
    "enumerateDevices" in deps ? deps.enumerateDevices : defaultEnumerateDevices();
  const queryPermission =
    "queryPermission" in deps ? deps.queryPermission : defaultQueryPermission();
  const secure = deps.isSecureContext ?? defaultIsSecureContext();
  const platform = detectPlatform({
    userAgent: deps.userAgent ?? defaultUserAgent(),
    platform: deps.platform ?? defaultPlatform(),
    maxTouchPoints: deps.maxTouchPoints ?? defaultMaxTouchPoints(),
    standalone: deps.standalone ?? defaultStandalone(),
    isBrave: deps.isBrave ?? defaultIsBrave(),
  });
  const supported = Boolean(getUserMedia);

  const base: MediaDiagnosis = {
    device,
    cause: "unknown",
    permission: "unknown",
    permissionUnknown: true,
    secure,
    supported,
    inputs: 0,
    enumerated: false,
    labels: [],
    browser: platform.browser,
    os: platform.os,
    standalone: platform.standalone,
    active: false,
  };

  if (!secure) return { diagnosis: { ...base, cause: "insecure" }, canProbe: false };
  if (!supported) return { diagnosis: { ...base, cause: "unsupported" }, canProbe: false };

  let permission: PermissionState | "unknown" = "unknown";
  if (queryPermission) {
    try {
      const result = await queryPermission(permissionName(device));
      permission = typeof result === "string" ? result : result.state;
    } catch {
      permission = "unknown";
    }
  }

  let inputs = 0;
  let enumerated = false;
  let labels: string[] = [];
  if (enumerateDevices) {
    try {
      const devices = await enumerateDevices();
      const matched = devices.filter((entry) => entry.kind === inputKind(device));
      inputs = matched.length;
      labels = permission === "granted" ? matched.map((entry) => entry.label).filter(Boolean) : [];
      enumerated = true;
    } catch {
      enumerated = false;
    }
  }

  const diagnosis: MediaDiagnosis = {
    ...base,
    permission,
    permissionUnknown: permission === "unknown",
    inputs,
    enumerated,
    labels,
  };

  if (permission === "denied")
    return { diagnosis: { ...diagnosis, cause: "blocked" }, canProbe: false, getUserMedia };
  if (permission === "granted" && enumerated && inputs === 0) {
    // Enumeration is only a hint (it can be stale or stubbed by privacy
    // protections): the active probe still decides whether a device exists.
    return { diagnosis: { ...diagnosis, cause: "no-device" }, canProbe: true, getUserMedia };
  }
  return { diagnosis, canProbe: true, getUserMedia };
}

async function openProbe(
  device: MediaDevice,
  deviceId: string | undefined,
  getUserMedia: NonNullable<MediaDiagnosisDeps["getUserMedia"]>,
): Promise<{ track: MediaStreamTrack | null; error?: unknown }> {
  try {
    const stream = await getUserMedia(constraintsFor(device, deviceId));
    return { track: stream.getTracks()[0] ?? null };
  } catch (error) {
    return { track: null, error };
  }
}

export async function diagnoseMedia(
  device: MediaDevice,
  deps: MediaDiagnosisDeps = {},
  options: DiagnoseOptions = {},
): Promise<MediaDiagnosis> {
  const { diagnosis, canProbe, getUserMedia } = await inspect(device, deps);
  if (options.error) {
    return {
      ...diagnosis,
      ...mapError(options.error, diagnosis.permission, diagnosis.inputs, diagnosis.enumerated),
      active: false,
    };
  }
  if (!options.active || !canProbe || !getUserMedia) return diagnosis;

  const { track, error } = await openProbe(device, options.deviceId, getUserMedia);
  if (error) {
    return {
      ...diagnosis,
      ...mapError(error, diagnosis.permission, diagnosis.inputs, diagnosis.enumerated),
      active: true,
    };
  }
  track?.stop();
  return { ...diagnosis, cause: "ok", active: true };
}

export async function probeMedia(
  device: MediaDevice,
  deps: MediaDiagnosisDeps = {},
  options: DiagnoseOptions = {},
): Promise<{ diagnosis: MediaDiagnosis; track: MediaStreamTrack | null }> {
  const { diagnosis, canProbe, getUserMedia } = await inspect(device, deps);
  if (!canProbe || !getUserMedia) return { diagnosis, track: null };

  const { track, error } = await openProbe(device, options.deviceId, getUserMedia);
  if (error) {
    return {
      diagnosis: {
        ...diagnosis,
        ...mapError(error, diagnosis.permission, diagnosis.inputs, diagnosis.enumerated),
        active: true,
      },
      track: null,
    };
  }
  return { diagnosis: { ...diagnosis, cause: "ok", active: true }, track };
}

export function toAvailability(diagnosis: MediaDiagnosis): MediaAvailability {
  switch (diagnosis.cause) {
    case "ok":
      return "ok";
    case "blocked":
    case "os-blocked":
      return "blocked";
    case "no-device":
    case "device-missing":
    case "constraints":
      return "missing";
    case "busy":
      return "busy";
    case "silent":
      return "silent";
    case "unsupported":
    case "insecure":
      return "unsupported";
    default:
      return "unknown";
  }
}
