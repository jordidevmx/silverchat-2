// Auto-recovery: when the user returns from browser/OS settings, probe once
// and publish. Only runs while a definite failure is on screen, so it never
// starts a permission prompt on its own.
import { useEffect, useRef } from "react";
import { isMediaFailure, watchAvailability } from "../lib/mediaAccess.ts";
import { repairMedia } from "../lib/mediaRepair.ts";
import { useCallStore } from "../stores/callStore.ts";
import type { CallMediaState, CallPhase, MediaAvailability, MediaDevice } from "../types.ts";

/** Which device the watcher should probe, or null. Consent mode is the user's
 * turn to act: nothing to repair until they click. */
export function recoveryWatchDevice(
  help: CallMediaState["help"],
  phase: CallPhase,
  mic: MediaAvailability,
  camera: MediaAvailability,
): MediaDevice | null {
  if (help?.mode === "consent") return null;
  const micFailing = isMediaFailure(mic) && mic !== "silent";
  const cameraFailing = isMediaFailure(camera) && camera !== "silent";
  return (
    help?.device ??
    (phase === "answered" ? (micFailing ? "mic" : cameraFailing ? "camera" : null) : null)
  );
}

export function useMediaRecoveryWatcher() {
  const help = useCallStore((state) => state.media.help);
  const mic = useCallStore((state) => state.media.mic);
  const camera = useCallStore((state) => state.media.camera);
  const phase = useCallStore((state) => state.phase);
  const inFlight = useRef(false);

  // Only watch while the failure is actually on screen: an open guide, or the
  // in-call notice. A canceled predial guide must not keep probing in the
  // background on every focus. `silent` has no reliable background analysis.
  const device = recoveryWatchDevice(help, phase, mic, camera);

  useEffect(() => {
    if (!device) return;
    const retry = () => {
      if (inFlight.current) return;
      // Once the device works (or the browser cannot support it) there is
      // nothing left to probe; avoid a redundant publish during the success
      // announcement.
      const status = useCallStore.getState().media[device];
      if (
        status === "ok" ||
        status === "unknown" ||
        status === "unsupported" ||
        status === "silent"
      ) {
        return;
      }
      inFlight.current = true;
      void repairMedia(device, { mode: "background" }).finally(() => {
        inFlight.current = false;
      });
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") retry();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", retry);
    // Chromium exposes a permission change while the guide is open; iOS has no
    // status object, so the focus/visibility probe is the fallback there.
    const unwatch = help ? watchAvailability(device, retry) : () => {};
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", retry);
      unwatch();
    };
  }, [device, help]);
}
