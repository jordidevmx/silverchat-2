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
  | { kind: "fixed"; deviceId?: string; levelCheck: MediaLevelCheck }
  | { kind: "failed"; diagnosis: MediaDiagnosis }
  | { kind: "cancelled" };

export interface MediaRepairOptions {
  mode: "interactive" | "background";
  /** Omitted → Boolean(useCallStore.getState().room). */
  inCall?: boolean;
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

function logDiagnosis(diagnosis: MediaDiagnosis) {
  if (typeof console === "undefined") return;
  console.info("[call-media]", {
    cause: diagnosis.cause,
    permission: diagnosis.permission,
    inputs: diagnosis.inputs,
    browser: diagnosis.browser,
    os: diagnosis.os,
  });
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
 * to the store except cancellation. */
export async function repairMedia(
  device: MediaDevice,
  options: MediaRepairOptions,
  deps: MediaRepairDeps = {},
): Promise<MediaRepairOutcome> {
  const inCall = options.inCall ?? Boolean(useCallStore.getState().room);
  const signal = options.signal;
  const aborted = () => signal?.aborted === true;
  let probeTrack: MediaStreamTrack | null = null;

  try {
    const passive = await diagnoseMedia(device, deps, { active: false });
    logDiagnosis(passive);
    let steps = planSteps(passive, options, inCall);
    emit(steps, options.onStep);
    const advance = (id: MediaRepairStepId, state: MediaRepairStep["state"]) => {
      steps = withStep(steps, id, state);
      emit(steps, options.onStep);
    };

    advance("permission", "active");
    if (aborted()) return { kind: "cancelled" };

    if (passive.cause === "insecure" || passive.cause === "unsupported") {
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
      advance("permission", "failed");
      persistFailure(device, passive);
      return { kind: "failed", diagnosis: passive };
    }
    advance("permission", "done");
    advance("scan", "done");

    let diagnosis = passive;
    if (passive.cause === "no-device") {
      if (options.mode === "background") {
        advance("activate", "failed");
        persistFailure(device, passive);
        return { kind: "failed", diagnosis: passive };
      }
      advance("wait-device", "active");
      const found = await (deps.waitForDevice ?? defaultWaitForDevice)(WAIT_FOR_DEVICE_MS, signal);
      if (aborted()) return { kind: "cancelled" };
      if (!found) {
        advance("wait-device", "failed");
        persistFailure(device, passive);
        return { kind: "failed", diagnosis: passive };
      }
      advance("wait-device", "done");
      diagnosis = await diagnoseMedia(device, deps, { active: false });
      if (aborted()) return { kind: "cancelled" };
      if (diagnosis.cause === "no-device") {
        advance("activate", "failed");
        persistFailure(device, diagnosis);
        return { kind: "failed", diagnosis };
      }
    }

    advance("activate", "active");
    const candidates = candidatesFor(device, await listDeviceIds(device, deps));
    let workingId: string | undefined;
    let lastDiagnosis = diagnosis;

    if (inCall) {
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
    } else {
      for (const candidate of candidates) {
        if (aborted()) return { kind: "cancelled" };
        const result = await probeMedia(device, deps, { deviceId: candidate });
        if (aborted()) return { kind: "cancelled" };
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
    return { kind: "fixed", deviceId: workingId, levelCheck };
  } finally {
    probeTrack?.stop();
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
