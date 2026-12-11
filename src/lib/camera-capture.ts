export type CameraFacing = "user" | "environment";

export type CameraErrorKind =
  | "denied"
  | "not-found"
  | "in-use"
  | "insecure"
  | "unsupported"
  | "unknown";

export const CAMERA_MAX_EDGE = 1920;
export const CAMERA_JPEG_QUALITY = 0.9;

const ERROR_NAMES: Record<string, CameraErrorKind> = {
  NotAllowedError: "denied",
  PermissionDeniedError: "denied",
  NotFoundError: "not-found",
  DevicesNotFoundError: "not-found",
  NotReadableError: "in-use",
  TrackStartError: "in-use",
  SecurityError: "insecure",
};

type CameraMediaDevices = { getUserMedia?: unknown };

/** True when the runtime exposes a camera API inside a secure context. */
export function hasCameraApi(
  mediaDevices: CameraMediaDevices | null | undefined,
  secureContext = true,
): boolean {
  return Boolean(secureContext && mediaDevices?.getUserMedia);
}

export function isCameraSupported(): boolean {
  if (typeof navigator === "undefined") return false;
  const secureContext = typeof window === "undefined" ? true : window.isSecureContext !== false;
  return hasCameraApi(navigator.mediaDevices, secureContext);
}

export function classifyCameraError(error: unknown): CameraErrorKind {
  if (typeof error !== "object" || error === null || !("name" in error)) return "unknown";
  const name = String((error as { name?: unknown }).name ?? "");
  return ERROR_NAMES[name] ?? "unknown";
}

export function fitWithin(
  width: number,
  height: number,
  maxEdge = CAMERA_MAX_EDGE,
): { width: number; height: number } {
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0 ||
    !Number.isFinite(maxEdge) ||
    maxEdge <= 0
  ) {
    return { width: 0, height: 0 };
  }
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

export function cameraConstraints(facing: CameraFacing, deviceId?: string): MediaStreamConstraints {
  const video: MediaTrackConstraints = {
    width: { ideal: 1920 },
    height: { ideal: 1080 },
  };
  if (deviceId) {
    return { audio: false, video: { ...video, deviceId: { exact: deviceId } } };
  }
  return { audio: false, video: { ...video, facingMode: { ideal: facing } } };
}

export function resolveFacing(
  requested: CameraFacing,
  settingsFacing: string | undefined,
): CameraFacing {
  return settingsFacing === "user" || settingsFacing === "environment" ? settingsFacing : requested;
}

export function cameraFileName(now: number): string {
  return `camera-${Math.trunc(now)}.jpg`;
}
