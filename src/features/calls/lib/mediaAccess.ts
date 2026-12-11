// Detection of local media availability: the Permissions API is only a hint;
// a real getUserMedia probe is authoritative. Denied permissions short-circuit
// without prompting, and every probe releases its tracks immediately.
import type { MediaAvailability, MediaDevice } from "../types.ts";

export type MediaFailure = Exclude<MediaAvailability, "ok" | "unknown">;

export function isMediaFailure(value: MediaAvailability): value is MediaFailure {
  return value === "blocked" || value === "missing" || value === "busy" || value === "unsupported";
}

const BLOCKED = new Set(["NotAllowedError", "PermissionDeniedError", "SecurityError"]);
const BUSY = new Set(["NotReadableError", "TrackStartError", "AbortError"]);

/** Map a getUserMedia/publish failure to one recovery-friendly cause. An
 * unknown error is never reported as "blocked": permission instructions would
 * not fix it. */
export function classifyMediaError(error: unknown): MediaFailure {
  const name =
    (error as { name?: string } | null)?.name ??
    (error as { cause?: { name?: string } } | null)?.cause?.name ??
    "";
  if (BLOCKED.has(name)) return "blocked";
  if (BUSY.has(name)) return "busy";
  return "missing";
}

export interface MediaAccessDeps {
  /** Injectable for tests. `undefined` means the API is unavailable. */
  getUserMedia?: (constraints: MediaStreamConstraints) => Promise<MediaStream>;
  /** Injectable for tests; a bare state string is accepted so tests can stub
   * the browser's PermissionStatus object. */
  queryPermission?: (name: PermissionName) => Promise<PermissionState | PermissionStatus>;
}

function defaultGetUserMedia(): MediaAccessDeps["getUserMedia"] {
  if (typeof navigator === "undefined") return undefined;
  const media = navigator.mediaDevices;
  if (!media?.getUserMedia) return undefined;
  return media.getUserMedia.bind(media);
}

function defaultQueryPermission(): MediaAccessDeps["queryPermission"] {
  if (typeof navigator === "undefined" || !navigator.permissions?.query) return undefined;
  return (name) => navigator.permissions.query({ name });
}

function permissionName(device: MediaDevice): PermissionName {
  return (device === "mic" ? "microphone" : "camera") as PermissionName;
}

function constraintsFor(device: MediaDevice): MediaStreamConstraints {
  return device === "mic" ? { audio: true } : { video: true };
}

export async function detectAvailability(
  device: MediaDevice,
  deps: MediaAccessDeps = {},
): Promise<MediaAvailability> {
  const getUserMedia = "getUserMedia" in deps ? deps.getUserMedia : defaultGetUserMedia();
  if (!getUserMedia) return "unsupported";

  const queryPermission = deps.queryPermission ?? defaultQueryPermission();
  if (queryPermission) {
    try {
      const result = await queryPermission(permissionName(device));
      const state = typeof result === "string" ? result : result.state;
      // "granted" is only a hint (OS-level blocks can still fail); "prompt" is
      // user-initiated here, so the probe below is the intended next step.
      if (state === "denied") return "blocked";
    } catch {
      // Browsers without microphone/camera support in the Permissions API
      // (Safari) throw; fall through to the probe.
    }
  }

  try {
    const stream = await getUserMedia(constraintsFor(device));
    for (const track of stream.getTracks()) track.stop();
    return "ok";
  } catch (error) {
    return classifyMediaError(error);
  }
}

/** Subscribe to permission changes where supported. Safari has no
 * microphone/camera status, so this is a no-op there and recovery relies on
 * the probe when the tab becomes visible again. */
export function watchAvailability(device: MediaDevice, onChange: () => void): () => void {
  const queryPermission = defaultQueryPermission();
  if (!queryPermission) return () => {};
  let status: PermissionStatus | null = null;
  let active = true;
  void queryPermission(permissionName(device))
    .then((value) => {
      if (!active || typeof value === "string") return;
      status = value;
      value.addEventListener("change", onChange);
    })
    .catch(() => undefined);
  return () => {
    active = false;
    status?.removeEventListener("change", onChange);
  };
}
