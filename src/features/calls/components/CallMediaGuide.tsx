// Step-by-step recovery for a blocked or unavailable microphone/camera.
// Presentation-only: the availability, retry engine and resume callback come
// from the store and the caller, so the same guide serves predial and in-call.
import { AlertTriangle, CheckCircle2, Loader2, MicOff, VideoOff } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useCallText } from "../i18n";
import { isMediaFailure } from "../lib/mediaAccess";
import { detectGuideRecipe } from "../lib/mediaGuidePlatform";
import { mediaCauseTitle, mediaGuideSteps } from "../lib/mediaGuideSteps";
import { retryMedia } from "../lib/mediaRecovery";
import { useCallStore } from "../stores/callStore";
import type { MediaDevice } from "../types";

function readRecipe() {
  if (typeof navigator === "undefined") return "generic" as const;
  return detectGuideRecipe({
    userAgent: navigator.userAgent,
    platform: navigator.platform,
    maxTouchPoints: navigator.maxTouchPoints,
    standalone:
      typeof window !== "undefined" &&
      window.matchMedia?.("(display-mode: standalone)").matches === true,
  });
}

const CAUSE_LABEL: Record<string, string> = {
  blocked: "permission blocked",
  missing: "device not found",
  busy: "device in use",
  unsupported: "not supported",
};

export function CallMediaGuide({
  device,
  inCall,
  onResolved,
  onClose,
  headingId,
}: {
  device: MediaDevice;
  inCall: boolean;
  onResolved?: () => void;
  onClose: () => void;
  headingId?: string;
}) {
  const say = useCallText();
  const availability = useCallStore((state) => state.media[device]);
  const recipe = useMemo(readRecipe, []);
  const generatedId = useId();
  const titleId = headingId ?? generatedId;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const [retrying, setRetrying] = useState(false);

  const cause = isMediaFailure(availability) ? availability : "blocked";
  const steps = mediaGuideSteps(cause, recipe);
  const deviceName = say(device === "mic" ? "microphone" : "camera");
  const done = availability === "ok";

  useEffect(() => {
    returnFocus.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // The parent may be a native dialog that focuses its first control when it
    // opens; wait one frame so the heading wins and the guide is announced.
    const frame =
      typeof requestAnimationFrame === "function"
        ? requestAnimationFrame(() => headingRef.current?.focus())
        : null;
    headingRef.current?.focus();
    return () => {
      if (frame !== null) cancelAnimationFrame(frame);
      // The trigger can disappear when the guide opens from the minimized
      // surfaces (the banner/floating chip unmounts on maximize). Fall back to
      // the matching media control in the active call.
      const target = returnFocus.current?.isConnected
        ? returnFocus.current
        : document.querySelector<HTMLElement>(`[data-call-media-control="${device}"]`);
      target?.focus();
    };
  }, [device]);

  // Keep the latest callbacks in refs: a parent re-render must not restart the
  // success countdown or fire a stale resume.
  const resolvedRef = useRef(onResolved);
  const closeRef = useRef(onClose);
  resolvedRef.current = onResolved;
  closeRef.current = onClose;

  // Success can come from the explicit retry or from the watcher noticing the
  // browser setting changed while the app was in the background. Both resume.
  useEffect(() => {
    if (!done) return;
    const timer = setTimeout(() => (resolvedRef.current ?? closeRef.current)(), 2_000);
    return () => clearTimeout(timer);
  }, [done]);

  const retry = async () => {
    if (retrying) return;
    setRetrying(true);
    await retryMedia(device);
    setRetrying(false);
  };

  const title = done
    ? say("You are all set")
    : (() => {
        const source = mediaCauseTitle(cause, device);
        return source ? say(source) : "";
      })();

  return (
    <section className="call-media-guide">
      <div className="call-media-guide-icon" data-state={done ? "ok" : "alert"} aria-hidden="true">
        {done ? (
          <CheckCircle2 size={22} />
        ) : cause === "unsupported" ? (
          <AlertTriangle size={22} />
        ) : device === "mic" ? (
          <MicOff size={22} />
        ) : (
          <VideoOff size={22} />
        )}
      </div>

      <h2 ref={headingRef} id={titleId} tabIndex={-1} className="call-media-guide-title">
        {title}
      </h2>

      {done ? (
        <p className="call-media-guide-done" role="status">
          {say(device === "mic" ? "Done, they can hear you." : "Done, they can see you.")}
        </p>
      ) : (
        <>
          <p className="call-media-guide-status" role="status" aria-live="polite">
            {say("Status: {state}", undefined, {
              state: say(CAUSE_LABEL[cause] ?? "not supported"),
            })}
          </p>

          <ol className="call-media-guide-steps">
            {steps.map((step) => (
              <li key={step}>{say(step, undefined, { device: deviceName })}</li>
            ))}
          </ol>

          {cause === "blocked" && (
            <details className="call-media-guide-more">
              <summary>{say("Can't find it?")}</summary>
              <p>
                {say(
                  "If the setting is already allowed in the browser, check your system privacy settings and allow access to the device, then try again.",
                )}
              </p>
            </details>
          )}
        </>
      )}

      <div className="call-media-guide-actions">
        {!done && cause !== "unsupported" && (
          <button
            type="button"
            className="call-media-guide-primary"
            onClick={() => void retry()}
            disabled={retrying}
            aria-busy={retrying}
          >
            {retrying ? (
              <Loader2 size={16} className="call-media-guide-spinner" aria-hidden="true" />
            ) : null}
            {retrying ? say("Checking…") : inCall ? say("Try again") : say("Try again and call")}
          </button>
        )}
        <button
          type="button"
          className="call-media-guide-secondary"
          onClick={done ? (onResolved ?? onClose) : onClose}
        >
          {done ? say("Continue") : inCall ? say("Back to the call") : say("Cancel")}
        </button>
      </div>
    </section>
  );
}
