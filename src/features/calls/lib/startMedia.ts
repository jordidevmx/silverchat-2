// Pure start pre-check: probe the repaired input first, then the camera for a
// video call. Extracted from the hook so the repaired-device hand-off is
// testable without React.
import type { CallType, MediaDevice, MediaDiagnosis } from "../types.ts";
import { type DiagnoseOptions, diagnoseMedia, type MediaDiagnosisDeps } from "./mediaDiagnosis.ts";

export type StartMediaResult =
  | { ok: true }
  | { ok: false; device: MediaDevice; diagnosis: MediaDiagnosis };

export async function checkStartMedia(
  input: { type: CallType; deviceId?: string },
  deps: MediaDiagnosisDeps = {},
  options: DiagnoseOptions = {},
): Promise<StartMediaResult> {
  const mic = await diagnoseMedia("mic", deps, {
    ...options,
    active: true,
    deviceId: input.deviceId,
  });
  if (mic.cause !== "ok") return { ok: false, device: "mic", diagnosis: mic };

  if (input.type === "video") {
    const camera = await diagnoseMedia("camera", deps, { ...options, active: true });
    if (camera.cause !== "ok") return { ok: false, device: "camera", diagnosis: camera };
  }

  return { ok: true };
}
