// One repair engine for every entry point: passive diagnosis, a per-cause
// plan with visible steps, device waiting and fallback, a real publish and a
// sound check. Background mode never prompts; interactive mode is the button.

import {
  setMediaAvailability,
  setMediaDiagnosis,
  setPreferredDevice,
  useCallStore,
} from "../stores/callStore.ts";
import type { MediaAvailability, MediaDevice, MediaDiagnosis } from "../types.ts";
import {
  diagnoseMedia,
  type MediaDiagnosisDeps,
  probeMedia,
  toAvailability,
} from "./mediaDiagnosis.ts";
import { publishDevice } from "./mediaRecovery.ts";

export const WAIT_FOR_DEVICE_MS = 8_000;
export const SILENCE_DURATION_MS = 3_000;
export const SILENCE_RMS = 0.01;

export type MediaRepairStepId =
  | "permission"
  | "scan"
  | "wait-device"
  | "activate"
  | "publish"
  | "test-sound"
  | "done";

export interface MediaRepairStep {
  id: MediaRepairStepId;
  state: "pending" | "active" | "done" | "failed";
}

export type MediaLevelCheck = "heard" | "silent" | "unavailable";

export type MediaRepairOutcome =
  | { kind: "fixed"; deviceId?: string; levelCheck: MediaLevelCheck; camera?: boolean }
  | { kind: "failed"; diagnosis: MediaDiagnosis }
  | { kind: "cancelled" };

export interface MediaRepairOptions {
  mode: "interactive" | "background";
  /** Omitted → Boolean(useCallStore.getState().room). */
  inCall?: boolean;
  /** Ask for microphone AND camera in one getUserMedia call (predial consent
   * only); a fixed outcome reports camera:true only when the combo probe
   * itself succeeded, so the resumed call can start as video. */
  combo?: boolean;
  signal?: AbortSignal;
  onStep?: (steps: MediaRepairStep[]) => void;
  onLevel?: (rms: number) => void;
}

export interface MediaRepairDeps extends MediaDiagnosisDeps {
  measureLevel?: (
    track: MediaStreamTrack,
    durationMs: number,
    signal?: AbortSignal,
    onLevel?: (rms: number) => void,
  ) => Promise<number | null>;
  waitForDevice?: (timeoutMs: number, signal?: AbortSignal) => Promise<boolean>;
}

function withStep(
  steps: MediaRepairStep[],
  id: MediaRepairStepId,
  state: MediaRepairStep["state"],
): MediaRepairStep[] {
  return steps.map((step) => (step.id === id ? { ...step, state } : step));
}

function emit(steps: MediaRepairStep[], onStep?: (steps: MediaRepairStep[]) => void) {
  onStep?.(steps.map((step) => ({ ...step })));
}

function planSteps(
  diagnosis: MediaDiagnosis,
  options: MediaRepairOptions,
  inCall: boolean,
): MediaRepairStep[] {
  const ids: MediaRepairStepId[] = ["permission", "scan"];
  if (options.mode === "interactive" && diagnosis.cause === "no-device") ids.push("wait-device");
  ids.push("activate");
  if (inCall) ids.push("publish");
  if (diagnosis.device === "mic" && options.mode === "interactive") ids.push("test-sound");
  ids.push("done");
  return ids.map((id) => ({ id, state: "pending" }));
}

function persistFailure(device: MediaDevice, diagnosis: MediaDiagnosis) {
  setMediaAvailability(device, toAvailability(diagnosis));
  setMediaDiagnosis(device, diagnosis);
}

function defaultEnumerateDevices(): MediaDiagnosisDeps["enumerateDevices"] {
  if (typeof navigator === "undefined") return undefined;
  const media = navigator.mediaDevices;
  if (!media?.enumerateDevices) return undefined;
  return media.enumerateDevices.bind(media);
}

async function listDeviceIds(device: MediaDevice, deps: MediaRepairDeps): Promise<string[]> {
  const enumerate = "enumerateDevices" in deps ? deps.enumerateDevices : defaultEnumerateDevices();
  if (!enumerate) return [];
  try {
    const devices = await enumerate();
    const kind = device === "mic" ? "audioinput" : "videoinput";
    return devices
      .filter((entry) => entry.kind === kind)
      .map((entry) => entry.deviceId)
      .filter(Boolean);
  } catch {
    return [];
  }
}

function candidatesFor(device: MediaDevice, ids: string[]): (string | undefined)[] {
  const preferred = useCallStore.getState().media.preferred[device];
  const candidates: (string | undefined)[] = [preferred, undefined, ...ids];
  return candidates.filter((id, index) =>
    id === undefined ? candidates.indexOf(undefined) === index : candidates.indexOf(id) === index,
  );
}

function debugLogging(): boolean {
  return (
    typeof location !== "undefined" && new URLSearchParams(location.search).has("call-media-debug")
  );
}

function logDiagnosis(diagnosis: MediaDiagnosis, mode: MediaRepairOptions["mode"]) {
  if (typeof console === "undefined") return;
  // Background watcher runs stay silent: one log per interactive run, or
  // behind ?call-media-debug=1 when investigating a live session.
  if (mode === "background" && !debugLogging()) return;
  console.info("[call-media]", {
    cause: diagnosis.cause,
    permission: diagnosis.permission,
    inputs: diagnosis.inputs,
    enumerated: diagnosis.enumerated,
    browser: diagnosis.browser,
    os: diagnosis.os,
    errorName: diagnosis.errorName,
    errorMessage: diagnosis.errorMessage,
    mode,
  });
}

function defaultGetUserMedia(): MediaDiagnosisDeps["getUserMedia"] {
  if (typeof navigator === "undefined") return undefined;
  const media = navigator.mediaDevices;
  if (!media?.getUserMedia) return undefined;
  return media.getUserMedia.bind(media);
}

function firstConstraints(device: MediaDevice, combo?: boolean): MediaStreamConstraints {
  if (combo) return { audio: true, video: true };
  return device === "mic" ? { audio: true } : { video: true };
}

interface SettledProbe {
  stream: MediaStream | null;
  error: unknown;
}

/** Settle immediately so a rejection is never unhandled while the passive
 * diagnosis is still running. */
function settleProbe(promise: Promise<MediaStream>): Promise<SettledProbe> {
  return promise.then(
    (stream) => ({ stream, error: null }),
    (error) => ({ stream: null, error }),
  );
}

function stopTracks(stream: MediaStream | null) {
  for (const track of stream?.getTracks() ?? []) track.stop();
}

/** Split a stream into the card's device track and the other one (combo).
 * One snapshot: track identity must be compared within the same array. */
function splitTracks(
  stream: MediaStream | null,
  device: MediaDevice,
): { main: MediaStreamTrack | null; extra: MediaStreamTrack | null } {
  const tracks = stream?.getTracks() ?? [];
  const kind = device === "mic" ? "audio" : "video";
  const main = tracks.find((track) => track.kind === kind) ?? tracks[0] ?? null;
  const extra = tracks.find((track) => track !== main) ?? null;
  return { main, extra };
}

function defaultWaitForDevice(timeoutMs: number, signal?: AbortSignal): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve(false);
      return;
    }
    const media = typeof navigator !== "undefined" ? navigator.mediaDevices : undefined;
    if (!media?.addEventListener) {
      setTimeout(() => resolve(false), timeoutMs);
      return;
    }
    let done = false;
    const finish = (found: boolean) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      media.removeEventListener("devicechange", onChange);
      signal?.removeEventListener("abort", onAbort);
      resolve(found);
    };
    const onChange = () => finish(true);
    const onAbort = () => finish(false);
    const timer = setTimeout(() => finish(false), timeoutMs);
    media.addEventListener("devicechange", onChange);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

async function defaultMeasureLevel(
  track: MediaStreamTrack,
  durationMs: number,
  signal?: AbortSignal,
  onLevel?: (rms: number) => void,
): Promise<number | null> {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ??
    (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;

  let context: AudioContext | null = null;
  let source: MediaStreamAudioSourceNode | null = null;
  try {
    context = new Ctor();
    await context.resume().catch(() => undefined);
    source = context.createMediaStreamSource(new MediaStream([track]));
    const analyser = context.createAnalyser();
    analyser.fftSize = 512;
    source.connect(analyser);
    const data = new Float32Array(analyser.fftSize);
    const deadline = performance.now() + durationMs;
    let peak = 0;
    while (performance.now() < deadline) {
      if (signal?.aborted) return null;
      analyser.getFloatTimeDomainData(data);
      let sum = 0;
      for (const value of data) sum += value * value;
      const rms = Math.sqrt(sum / data.length);
      peak = Math.max(peak, rms);
      onLevel?.(rms);
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    return peak;
  } catch {
    return null;
  } finally {
    source?.disconnect();
    if (context) await context.close().catch(() => undefined);
  }
}

/** Run the per-cause repair. Never throws to the UI; every outcome is written
 * to the store except cancellation. Interactive mode asks the browser first,
 * synchronously inside the click task, so the user gesture is preserved. */
export async function repairMedia(
  device: MediaDevice,
  options: MediaRepairOptions,
  deps: MediaRepairDeps = {},
): Promise<MediaRepairOutcome> {
  const outcome = await runRepair(device, options, deps);
  if (outcome.kind !== "cancelled") {
    const diagnosis =
      outcome.kind === "failed"
        ? outcome.diagnosis
        : useCallStore.getState().media.diagnosis[device];
    if (diagnosis) logDiagnosis(diagnosis, options.mode);
  }
  return outcome;
}

async function runRepair(
  device: MediaDevice,
  options: MediaRepairOptions,
  deps: MediaRepairDeps,
): Promise<MediaRepairOutcome> {
  const inCall = options.inCall ?? Boolean(useCallStore.getState().room);
  const signal = options.signal;
  const aborted = () => signal?.aborted === true;
  let probeTrack: MediaStreamTrack | null = null;
  let extraTrack: MediaStreamTrack | null = null;
  // Combo is a predial consent feature; only a successful combo probe proves
  // the camera works. In-call repairs publish the card's device alone.
  const combo = options.combo === true && !inCall;
  let comboProven = false;

  // Start getUserMedia BEFORE any await: privacy-sensitive browsers can
  // suppress the prompt once the original user gesture is lost.
  const gum = "getUserMedia" in deps ? deps.getUserMedia : defaultGetUserMedia();
  const firstProbe =
    options.mode === "interactive" && gum
      ? settleProbe(gum(firstConstraints(device, combo)))
      : null;
  const stopFirstProbe = () => {
    void firstProbe?.then((result) => stopTracks(result.stream));
  };

  let steps: MediaRepairStep[] = [{ id: "permission", state: "active" }];
  emit(steps, options.onStep);
  const advance = (id: MediaRepairStepId, state: MediaRepairStep["state"]) => {
    steps = withStep(steps, id, state);
    emit(steps, options.onStep);
  };
  const replan = (next: MediaDiagnosis) => {
    steps = planSteps(next, options, inCall);
    emit(steps, options.onStep);
  };

  try {
    const passive = await diagnoseMedia(device, deps, { active: false });
    if (aborted()) {
      stopFirstProbe();
      return { kind: "cancelled" };
    }

    if (passive.cause === "insecure" || passive.cause === "unsupported") {
      stopFirstProbe();
      advance("permission", "failed");
      persistFailure(device, passive);
      return { kind: "failed", diagnosis: passive };
    }
    if (options.mode === "background" && passive.permission !== "granted") {
      advance("permission", "failed");
      // A prompt/unknown permission is not a failure we can prove: writing it
      // would hide the existing warning and disable the watcher on iOS.
      if (passive.permission === "denied") persistFailure(device, passive);
      return { kind: "failed", diagnosis: passive };
    }
    if (passive.permission === "denied") {
      stopFirstProbe();
      advance("permission", "failed");
      persistFailure(device, passive);
      return { kind: "failed", diagnosis: passive };
    }
    if (passive.cause === "no-device" && options.mode === "background") {
      advance("permission", "done");
      advance("scan", "done");
      advance("activate", "failed");
      persistFailure(device, passive);
      return { kind: "failed", diagnosis: passive };
    }

    let diagnosis = passive;
    let firstError: unknown = null;
    let waited = false;
    if (firstProbe) {
      const result = await firstProbe;
      if (aborted()) {
        stopTracks(result.stream);
        return { kind: "cancelled" };
      }
      if (result.error) {
        firstError = result.error;
      } else {
        const split = splitTracks(result.stream, device);
        probeTrack = split.main;
        extraTrack = split.extra;
        if (combo) comboProven = true;
        // Predial: release the other device now; the room reopens it on resume.
        if (!inCall) {
          extraTrack?.stop();
          extraTrack = null;
        }
        diagnosis = {
          ...passive,
          cause: "ok",
          permission: "granted",
          permissionUnknown: false,
          active: true,
        };
      }
    }

    if (firstError) {
      diagnosis = await diagnoseMedia(device, deps, { active: false, error: firstError });
      if (aborted()) return { kind: "cancelled" };
      if (diagnosis.cause === "no-device") {
        // The probe proved the browser sees no device; only now wait for one
        // to appear and ask the browser once more.
        replan(diagnosis);
        advance("permission", "done");
        advance("scan", "done");
        advance("wait-device", "active");
        waited = true;
        const found = await (deps.waitForDevice ?? defaultWaitForDevice)(
          WAIT_FOR_DEVICE_MS,
          signal,
        );
        if (aborted()) return { kind: "cancelled" };
        if (found && gum) {
          const retry = await settleProbe(gum(firstConstraints(device, combo)));
          if (aborted()) {
            stopTracks(retry.stream);
            return { kind: "cancelled" };
          }
          if (!retry.error) {
            const split = splitTracks(retry.stream, device);
            probeTrack = split.main;
            extraTrack = split.extra;
            if (combo) comboProven = true;
            if (!inCall) {
              extraTrack?.stop();
              extraTrack = null;
            }
            firstError = null;
            diagnosis = { ...diagnosis, cause: "ok", active: true };
            advance("wait-device", "done");
          } else {
            diagnosis = await diagnoseMedia(device, deps, { active: false, error: retry.error });
            if (aborted()) return { kind: "cancelled" };
          }
        }
        if (firstError) {
          advance("wait-device", "failed");
          persistFailure(device, diagnosis);
          return { kind: "failed", diagnosis };
        }
      } else if (diagnosis.cause !== "device-missing" || combo) {
        // A combo failure keeps the raw error instead of silently repairing
        // only the mic and claiming the camera works.
        replan(diagnosis);
        advance("permission", "done");
        advance("scan", "done");
        advance("activate", "failed");
        persistFailure(device, diagnosis);
        return { kind: "failed", diagnosis };
      }
    }

    if (!waited) {
      replan(diagnosis);
      advance("permission", "done");
      advance("scan", "done");
    }
    advance("activate", "active");

    let workingId: string | undefined;
    let lastDiagnosis = diagnosis;

    if (inCall) {
      // Release the probe before LiveKit opens its own capture.
      probeTrack?.stop();
      probeTrack = null;
      extraTrack?.stop();
      extraTrack = null;
      const candidates = candidatesFor(device, await listDeviceIds(device, deps));
      for (const candidate of candidates) {
        if (aborted()) return { kind: "cancelled" };
        const result = await publishDevice(device, candidate, deps, signal);
        if (aborted()) return { kind: "cancelled" };
        if (result.status === "ok") {
          workingId = candidate;
          lastDiagnosis = { ...diagnosis, cause: "ok", active: true };
          break;
        }
        if (result.diagnosis) lastDiagnosis = result.diagnosis;
      }
      if (!aborted() && lastDiagnosis.cause !== "ok") {
        advance("activate", "failed");
        persistFailure(device, lastDiagnosis);
        return { kind: "failed", diagnosis: lastDiagnosis };
      }
      advance("activate", "done");
      advance("publish", "done");
    } else if (probeTrack) {
      // The default device already answered the prompt; only a stored
      // preference needs one more (already-granted, prompt-free) probe.
      workingId = undefined;
      lastDiagnosis = { ...diagnosis, cause: "ok", active: true };
      const preferred = useCallStore.getState().media.preferred[device];
      if (preferred) {
        const result = await probeMedia(device, deps, { deviceId: preferred });
        if (aborted()) {
          result.track?.stop();
          return { kind: "cancelled" };
        }
        if (result.diagnosis.cause === "ok" && result.track) {
          probeTrack.stop();
          probeTrack = result.track;
          workingId = preferred;
          lastDiagnosis = result.diagnosis;
        }
      }
      advance("activate", "done");
    } else {
      // No first probe (background) or the default device is missing: try the
      // remaining candidates. Skip the default only when it just failed.
      const candidates = candidatesFor(device, await listDeviceIds(device, deps)).filter(
        (candidate) => candidate !== undefined || !firstError,
      );
      for (const candidate of candidates) {
        if (aborted()) return { kind: "cancelled" };
        const result = await probeMedia(device, deps, { deviceId: candidate });
        if (aborted()) {
          result.track?.stop();
          return { kind: "cancelled" };
        }
        if (result.diagnosis.cause === "ok" && result.track) {
          workingId = candidate;
          probeTrack = result.track;
          lastDiagnosis = result.diagnosis;
          break;
        }
        lastDiagnosis = result.diagnosis;
      }
      if (!probeTrack) {
        advance("activate", "failed");
        persistFailure(device, lastDiagnosis);
        return { kind: "failed", diagnosis: lastDiagnosis };
      }
      advance("activate", "done");
    }

    let levelCheck: MediaLevelCheck = "unavailable";
    if (device === "mic" && options.mode === "interactive") {
      advance("test-sound", "active");
      let track: MediaStreamTrack | null = probeTrack;
      if (inCall) {
        const room = useCallStore.getState().room;
        const publication = room?.localParticipant.getTrackPublication("microphone" as never) as
          | { track?: { mediaStreamTrack?: MediaStreamTrack } }
          | undefined;
        track = publication?.track?.mediaStreamTrack ?? null;
      }
      if (track) {
        const rms = await (deps.measureLevel ?? defaultMeasureLevel)(
          track,
          SILENCE_DURATION_MS,
          signal,
          options.onLevel,
        );
        if (aborted()) return { kind: "cancelled" };
        if (rms === null) levelCheck = "unavailable";
        else levelCheck = rms < SILENCE_RMS ? "silent" : "heard";
      }
      advance("test-sound", "done");
    }

    if (aborted()) return { kind: "cancelled" };
    advance("done", "done");

    const finalDiagnosis: MediaDiagnosis = {
      ...lastDiagnosis,
      cause: levelCheck === "silent" ? "silent" : "ok",
      permission: "granted",
      permissionUnknown: false,
      active: true,
    };
    setMediaAvailability(device, levelCheck === "silent" ? "silent" : "ok");
    setMediaDiagnosis(device, finalDiagnosis);
    if (workingId) setPreferredDevice(device, workingId);
    return {
      kind: "fixed",
      deviceId: workingId,
      levelCheck,
      ...(comboProven ? { camera: true } : {}),
    };
  } finally {
    probeTrack?.stop();
    extraTrack?.stop();
  }
}

/** Background wrapper used by the focus/visibility watcher. */
export async function retryMedia(
  device: MediaDevice,
  deps: MediaRepairDeps = {},
): Promise<MediaAvailability> {
  const outcome = await repairMedia(device, { mode: "background" }, deps);
  if (outcome.kind === "fixed") return outcome.levelCheck === "silent" ? "silent" : "ok";
  if (outcome.kind === "failed") return toAvailability(outcome.diagnosis);
  return useCallStore.getState().media[device];
}
