// Step-by-step recovery for a blocked or unavailable microphone/camera.
// Presentation-only: the diagnosis, repair engine and resume callback come
// from the store and the caller, so the same guide serves predial and in-call.
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  Mic,
  MicOff,
  Video,
  VideoOff,
} from "lucide-react";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { useCallText } from "../i18n";
import { diagnoseMedia } from "../lib/mediaDiagnosis";
import { detectPlatform } from "../lib/mediaGuidePlatform";
import {
  guidePrimaryAction,
  mediaCauseSummary,
  mediaCauseTitle,
  mediaConsentCopy,
  mediaGuideSteps,
  mediaSuccessSummary,
  watcherSuccess,
} from "../lib/mediaGuideSteps";
import {
  type MediaRepairOutcome,
  type MediaRepairStep,
  type MediaRepairStepId,
  repairMedia,
} from "../lib/mediaRepair";
import { useCallStore } from "../stores/callStore";
import type { MediaDevice, MediaDiagnosis } from "../types";

type FixedOutcome = Extract<MediaRepairOutcome, { kind: "fixed" }>;

const STEP_LABEL: Record<MediaRepairStepId, string> = {
  permission: "Checking permissions",
  scan: "Looking for devices",
  "wait-device": "Waiting for a device",
  activate: "Activating the device",
  publish: "Connecting the call",
  "test-sound": "Testing the sound",
  done: "Done",
};

function readPlatform() {
  if (typeof navigator === "undefined") return detectPlatform({ userAgent: "" });
  return detectPlatform({
    userAgent: navigator.userAgent,
    platform: navigator.platform,
    maxTouchPoints: navigator.maxTouchPoints,
    standalone:
      typeof window !== "undefined" &&
      window.matchMedia?.("(display-mode: standalone)").matches === true,
    isBrave: Boolean((navigator as { brave?: unknown }).brave),
  });
}

export function CallMediaGuide({
  device,
  inCall,
  consent = false,
  onResolved,
  onClose,
  headingId,
}: {
  device: MediaDevice;
  inCall: boolean;
  /** Pre-permission card: ask with context before any getUserMedia call. */
  consent?: boolean;
  onResolved?: (outcome: FixedOutcome) => void;
  onClose: () => void;
  headingId?: string;
}) {
  const say = useCallText();
  const storedDiagnosis = useCallStore((state) => state.media.diagnosis[device]);
  const platform = useMemo(readPlatform, []);
  const generatedId = useId();
  const titleId = headingId ?? generatedId;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const runRef = useRef(0);

  const [diagnosis, setDiagnosis] = useState<MediaDiagnosis | null>(storedDiagnosis ?? null);
  const [phase, setPhase] = useState<"idle" | "running" | "done" | "failed">("idle");
  const [steps, setSteps] = useState<MediaRepairStep[]>([]);
  const [outcome, setOutcome] = useState<FixedOutcome | null>(null);
  const [level, setLevel] = useState(0);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");
  const copyTimer = useRef<number | null>(null);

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

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    };
  }, []);

  // Keep the guide in sync with the watcher / store, including a fresh silent
  // result written by the repair engine.
  useEffect(() => {
    if (storedDiagnosis) setDiagnosis(storedDiagnosis);
  }, [storedDiagnosis]);

  // Open with the precise cause already known; otherwise do the passive pass
  // only (no permission prompt on open).
  useEffect(() => {
    if (diagnosis) return;
    let cancelled = false;
    void diagnoseMedia(device, {}, { active: false }).then((next) => {
      if (!cancelled) setDiagnosis(next);
    });
    return () => {
      cancelled = true;
    };
  }, [device, diagnosis]);

  // A watcher-written ok means the device recovered while the guide was open.
  // Treat it as a success so a predial call resumes instead of being canceled.
  const storedOk = watcherSuccess(storedDiagnosis);
  useEffect(() => {
    if (phase !== "idle" || !storedOk) return;
    const deviceId = useCallStore.getState().media.preferred[device];
    setOutcome({ kind: "fixed", deviceId, levelCheck: "unavailable" });
    setPhase("done");
  }, [device, phase, storedOk]);

  const resolvedRef = useRef(onResolved);
  const closeRef = useRef(onClose);
  resolvedRef.current = onResolved;
  closeRef.current = onClose;

  const finish = useCallback(() => {
    if (outcome) {
      if (resolvedRef.current) resolvedRef.current(outcome);
      else closeRef.current();
      return;
    }
    closeRef.current();
  }, [outcome]);

  const close = useCallback(() => {
    abortRef.current?.abort();
    closeRef.current();
  }, []);

  const startRepair = useCallback(
    (combo = false) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const run = ++runRef.current;
      setPhase("running");
      setSteps([]);
      setOutcome(null);
      setLevel(0);
      void repairMedia(device, {
        mode: "interactive",
        inCall,
        combo: combo || undefined,
        signal: controller.signal,
        onStep: (next) => {
          if (runRef.current === run && !controller.signal.aborted) setSteps(next);
        },
        onLevel: (rms) => {
          if (runRef.current === run && !controller.signal.aborted) {
            setLevel(Math.min(1, rms * 8));
          }
        },
      })
        .then((result) => {
          if (runRef.current !== run || controller.signal.aborted) return;
          if (result.kind === "fixed") {
            const latest = useCallStore.getState().media.diagnosis[device];
            if (latest) setDiagnosis(latest);
            setOutcome(result);
            setPhase("done");
            return;
          }
          if (result.kind === "failed") {
            setDiagnosis(result.diagnosis);
            setPhase("failed");
          }
        })
        .catch(() => {
          if (runRef.current === run) setPhase("failed");
        });
    },
    [device, inCall],
  );

  // Copy the full diagnosis for support. Feedback is a live region outside
  // the button; the button stays enabled so a failed copy can be retried.
  const copyDiagnostics = useCallback(() => {
    if (!diagnosis) return;
    const report = (ok: boolean) => {
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
      setCopyState(ok ? "copied" : "failed");
      copyTimer.current = window.setTimeout(() => setCopyState("idle"), 2_000);
    };
    try {
      void navigator.clipboard.writeText(JSON.stringify(diagnosis, null, 2)).then(
        () => report(true),
        () => report(false),
      );
    } catch {
      report(false);
    }
  }, [diagnosis]);

  // Success closes/resumes after 2s, except when the device is open but the
  // sound check heard nothing: that result must stay on screen.
  useEffect(() => {
    if (phase !== "done" || !outcome || outcome.levelCheck === "silent") return;
    const timer = setTimeout(finish, 2_000);
    return () => clearTimeout(timer);
  }, [phase, outcome, finish]);

  const silent = phase === "done" && outcome?.levelCheck === "silent";
  const done = phase === "done" && Boolean(outcome) && !silent;
  const activeStep = steps.find((step) => step.state === "active") ?? null;
  const doneSteps = steps.filter((step) => step.state === "done").length;
  // The native permission box is open: guide the user to it instead of
  // showing a progress list they cannot act on.
  const asking =
    phase === "running" && activeStep?.id === "permission" && diagnosis?.permission !== "granted";
  const consenting = consent && phase === "idle";
  const consentCopy = mediaConsentCopy(device);
  const guidance = diagnosis
    ? mediaGuideSteps(diagnosis.cause, platform, {
        permissionUnknown: diagnosis.permissionUnknown,
        device,
      })
    : [];
  const primary = diagnosis
    ? guidePrimaryAction(diagnosis, inCall)
    : { label: "Try again", kind: "repair" as const };
  const title = silent
    ? say("No sound is arriving from your microphone")
    : done
      ? say("You are all set")
      : asking
        ? say("Click Allow in the browser's permission box")
        : consenting
          ? say(consentCopy.title)
          : diagnosis
            ? say(mediaCauseTitle(diagnosis.cause, device) ?? "Check the device")
            : say("Checking the device…");
  const summary = silent
    ? say(
        "The microphone is open, but no sound is arriving. Tap its mute button or raise the input volume, then try again.",
      )
    : done
      ? say(mediaSuccessSummary(device, outcome?.levelCheck ?? "unavailable"))
      : asking
        ? say("The browser is asking for permission. The box appears near the address bar.")
        : consenting
          ? say(consentCopy.summary)
          : diagnosis
            ? say(mediaCauseSummary(diagnosis.cause, device, diagnosis.permission))
            : say("Checking what is available on this device.");

  return (
    <section className="call-media-guide" aria-labelledby={titleId}>
      <div
        className="call-media-guide-icon"
        data-state={
          done ? "ok" : consenting ? "consent" : silent || phase === "failed" ? "alert" : "pending"
        }
        aria-hidden="true"
      >
        {done ? (
          <CheckCircle2 size={22} />
        ) : consenting ? (
          device === "mic" ? (
            <Mic size={22} />
          ) : (
            <Video size={22} />
          )
        ) : diagnosis?.cause === "unsupported" ? (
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

      <p className="call-media-guide-summary">{summary}</p>

      {asking && (
        <svg
          className="call-media-guide-ask-hint"
          viewBox="0 0 240 60"
          aria-hidden="true"
          focusable="false"
        >
          <rect className="hint-bar" x="1" y="1" width="238" height="58" rx="14" />
          <circle className="hint-info" cx="28" cy="30" r="10" />
          <path className="hint-info" d="M28 28v7" strokeLinecap="round" />
          <circle className="hint-info-dot" cx="28" cy="24" r="1.4" />
          <rect className="hint-chip" x="50" y="19" width="130" height="22" rx="11" />
          <path className="hint-arrow" d="M204 48c-8-2-14-7-18-13" strokeLinecap="round" />
          <path
            className="hint-arrow"
            d="M185 35l-0.5 6.5 6.5-1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}

      {phase === "running" && steps.length > 0 && !asking && (
        <div className="call-media-guide-progress">
          <progress value={doneSteps} max={steps.length} aria-label={say("Repair progress")} />
          <p className="call-media-guide-progress-text" role="status" aria-live="polite">
            {activeStep ? say(STEP_LABEL[activeStep.id]) : say("Working…")}
          </p>
        </div>
      )}

      {(phase === "running" || phase === "failed") && steps.length > 0 && !asking && (
        // biome-ignore lint/a11y/noRedundantRoles: Safari drops list semantics with list-style:none + grid; the role restores them.
        <ol className="call-media-guide-steps" role="list">
          {steps.map((step) => (
            <li
              key={step.id}
              data-state={step.state}
              aria-current={step.state === "active" ? "step" : undefined}
            >
              <span className="call-media-guide-step-icon" aria-hidden="true">
                {step.state === "done" ? (
                  <CheckCircle2 size={15} />
                ) : step.state === "active" ? (
                  <Loader2 size={15} className="call-media-guide-spinner" />
                ) : step.state === "failed" ? (
                  <AlertTriangle size={15} />
                ) : (
                  <span className="call-media-guide-step-dot" />
                )}
              </span>
              <span>{say(STEP_LABEL[step.id])}</span>
            </li>
          ))}
        </ol>
      )}

      {activeStep?.id === "test-sound" && (
        <div className="call-media-guide-level">
          <progress
            value={Math.round(level * 100)}
            max={100}
            aria-label={say("Microphone sound level")}
          />
          <p>{say("Say something to test the microphone.")}</p>
        </div>
      )}

      {silent && (
        <div className="call-media-guide-silent" role="status">
          <p>{say("The microphone is open, but no sound is arriving.")}</p>
          <p>{say("If it has a mute button, tap it. Then try again.")}</p>
        </div>
      )}

      {!silent && !consenting && !asking && guidance.length > 0 && (
        // biome-ignore lint/a11y/noRedundantRoles: Safari drops list semantics with a grid display; the role restores them.
        <ol className="call-media-guide-guidance" role="list">
          {guidance.map((step) => (
            <li key={step}>
              {say(step, undefined, { device: say(device === "mic" ? "microphone" : "camera") })}
            </li>
          ))}
        </ol>
      )}

      {diagnosis && (
        <details className="call-media-guide-more">
          <summary>{say("See details")}</summary>
          <dl className="call-media-guide-details">
            <dt>{say("Permission")}</dt>
            <dd>{diagnosis.permission === "unknown" ? say("Unknown") : diagnosis.permission}</dd>
            <dt>{say("Inputs found")}</dt>
            <dd>{diagnosis.enumerated ? diagnosis.inputs : say("Unknown")}</dd>
            <dt>{say("Error")}</dt>
            <dd>{diagnosis.errorName ?? say("None")}</dd>
            <dt>{say("Error message")}</dt>
            <dd>{diagnosis.errorMessage ?? say("None")}</dd>
            <dt>{say("Browser")}</dt>
            <dd>{diagnosis.browser}</dd>
            <dt>{say("System")}</dt>
            <dd>{diagnosis.os}</dd>
          </dl>
          <div className="call-media-guide-copy-row">
            <button
              type="button"
              className="call-media-guide-copy"
              data-state={copyState}
              onClick={copyDiagnostics}
            >
              {copyState === "copied" ? (
                <Check size={14} aria-hidden="true" />
              ) : (
                <Copy size={14} aria-hidden="true" />
              )}
              {say("Copy diagnostics")}
            </button>
            <span
              className="call-media-guide-copy-tip"
              role="status"
              data-visible={copyState !== "idle"}
            >
              {copyState === "copied"
                ? say("Copied")
                : copyState === "failed"
                  ? say("Could not copy")
                  : ""}
            </span>
          </div>
        </details>
      )}

      <div className="call-media-guide-actions">
        {phase === "running" ? (
          <button type="button" className="call-media-guide-primary" disabled aria-busy="true">
            <Loader2 size={16} className="call-media-guide-spinner" aria-hidden="true" />
            {asking ? say("Asking the browser for permission") : say("Checking…")}
          </button>
        ) : silent ? (
          <>
            <button
              type="button"
              className="call-media-guide-primary"
              onClick={() => startRepair()}
            >
              {say("Try again")}
            </button>
            <button type="button" className="call-media-guide-secondary" onClick={finish}>
              {say("Continue anyway")}
            </button>
          </>
        ) : done ? (
          <button type="button" className="call-media-guide-primary" onClick={finish}>
            {say(inCall ? "Back to the call" : "Continue")}
          </button>
        ) : consenting ? (
          <>
            <button
              type="button"
              className="call-media-guide-primary"
              onClick={() => startRepair()}
            >
              {say(consentCopy.primary)}
            </button>
            <button
              type="button"
              className="call-media-guide-secondary"
              onClick={() => startRepair(true)}
            >
              {say(consentCopy.combo)}
            </button>
            <button type="button" className="call-media-guide-quiet" onClick={close}>
              {say(inCall ? "Back to the call" : "Cancel")}
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className="call-media-guide-primary"
              onClick={primary.kind === "repair" ? () => startRepair() : close}
            >
              {say(primary.label)}
            </button>
            {primary.kind === "repair" && (
              <button type="button" className="call-media-guide-secondary" onClick={close}>
                {say(inCall ? "Back to the call" : "Cancel")}
              </button>
            )}
          </>
        )}
      </div>
    </section>
  );
}
