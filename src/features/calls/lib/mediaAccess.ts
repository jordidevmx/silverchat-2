// Coarse media availability facade. The precise classifier lives in
// mediaDiagnosis.ts; this module keeps the existing call-site contract and
// the permission watcher.
import type { MediaAvailability, MediaDevice } from "../types.ts";
import {
  type DiagnoseOptions,
  diagnoseMedia,
  type MediaDiagnosisDeps,
  toAvailability,
} from "./mediaDiagnosis.ts";

export type MediaFailure = Exclude<MediaAvailability, "ok" | "unknown">;

export function isMediaFailure(value: MediaAvailability): value is MediaFailure {
  return (
    value === "blocked" ||
    value === "missing" ||
    value === "busy" ||
    value === "silent" ||
    value === "unsupported"
  );
}

const BLOCKED = new Set(["NotAllowedError", "PermissionDeniedError", "SecurityError"]);
const BUSY = new Set(["NotReadableError", "TrackStartError", "AbortError"]);

/** Map a getUserMedia/publish failure to one recovery-friendly coarse cause.
 * An unknown error is never reported as "blocked": permission instructions
 * would not fix it. */
export function classifyMediaError(error: unknown): MediaFailure {
  const name =
    (error as { name?: string } | null)?.name ??
    (error as { cause?: { name?: string } } | null)?.cause?.name ??
    "";
  if (BLOCKED.has(name)) return "blocked";
  if (BUSY.has(name)) return "busy";
  return "missing";
}

export type MediaAccessDeps = MediaDiagnosisDeps;

function permissionName(device: MediaDevice): PermissionName {
  return (device === "mic" ? "microphone" : "camera") as PermissionName;
}

function defaultQueryPermission(): MediaDiagnosisDeps["queryPermission"] {
  if (typeof navigator === "undefined" || !navigator.permissions?.query) return undefined;
  return (name) => navigator.permissions.query({ name });
}

/** Authoritative coarse check. Delegates to the layered diagnosis and keeps
 * the active probe as the default so existing callers behave as before. */
export async function detectAvailability(
  device: MediaDevice,
  deps: MediaAccessDeps = {},
  options: DiagnoseOptions = {},
): Promise<MediaAvailability> {
  const diagnosis = await diagnoseMedia(device, deps, { active: true, ...options });
  return toAvailability(diagnosis);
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
