// Pure start pre-check: passive-first. A prompt/unknown permission routes to
// the consent card instead of firing a raw prompt; only a granted permission
// is probed actively, repaired input first, then the camera for a video call.
import type { CallType, MediaDevice, MediaDiagnosis } from "../types.ts";
import { type DiagnoseOptions, diagnoseMedia, type MediaDiagnosisDeps } from "./mediaDiagnosis.ts";

export type StartMediaResult =
  | { ok: true }
  | { ok: false; device: MediaDevice; diagnosis: MediaDiagnosis; consent?: boolean };

async function checkDevice(
  device: MediaDevice,
  deps: MediaDiagnosisDeps,
  options: DiagnoseOptions,
): Promise<StartMediaResult> {
  const passive = await diagnoseMedia(device, deps, { ...options, active: false });
  if (!passive.secure || !passive.supported || passive.permission === "denied") {
    return { ok: false, device, diagnosis: passive };
  }
  if (passive.permission !== "granted") {
    // The browser has not been asked yet: the consent card asks first, with
    // context, and its click fires getUserMedia inside the user gesture.
    return { ok: false, device, diagnosis: passive, consent: true };
  }
  const active = await diagnoseMedia(device, deps, { ...options, active: true });
  if (active.cause !== "ok") return { ok: false, device, diagnosis: active };
  return { ok: true };
}

export async function checkStartMedia(
  input: { type: CallType; deviceId?: string },
  deps: MediaDiagnosisDeps = {},
  options: DiagnoseOptions = {},
): Promise<StartMediaResult> {
  const mic = await checkDevice("mic", deps, { ...options, deviceId: input.deviceId });
  if (!mic.ok) return mic;

  if (input.type === "video") {
    const camera = await checkDevice("camera", deps, options);
    if (!camera.ok) return camera;
  }

  return { ok: true };
}
