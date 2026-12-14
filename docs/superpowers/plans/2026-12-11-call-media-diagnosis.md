# Call media diagnosis and one-tap repair — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the static microphone/camera recovery guide with a layered diagnosis engine and a one-tap repair flow that performs every repair a web page can perform, shows real progress, and never claims success it cannot verify.

**Architecture:** A pure `diagnoseMedia` engine classifies the failing layer (page, API, site permission, OS permission, device presence, busy, constraints). A `repairMedia` engine runs a per-cause plan (prompt, re-scan, wait for `devicechange`, try each input, publish, sound check) with an `AbortSignal`, while the existing store keeps the coarse truth for every call surface. `CallMediaGuide` becomes the single surface for predial and in-call; `CallMediaNotice`, controls and minimized surfaces read the new `silent` state.

**Tech Stack:** React 19, TypeScript, Zustand, LiveKit client, Vite, Node's built-in test runner (`node --experimental-strip-types --test`).

**Spec:** `docs/superpowers/specs/2026-12-11-call-media-diagnosis-design.md`

## Global Constraints

- Work in `.worktrees/call-media-recovery` on branch `feat/call-media-recovery`; do not modify the primary checkout or `main`.
- No new dependencies. Use the existing tokens, `say()`/`t()`, and `src/features/calls/i18n.ts`.
- Every user-facing string is an English source key with Spanish in `src/features/calls/i18n.ts`; run `pnpm i18n:extract` after adding copy.
- Theme-aware colors only (semantic utilities/tokens, `var(--neon)`, `color-mix(in oklab, …)`); no literal hex/rgb/hsl in components or feature CSS.
- Transitions use `var(--duration-*)` + `var(--ease-out)`; non-essential motion respects `prefers-reduced-motion`.
- Every UI surface works at 375, 768 and 1280 CSS px, light + dark + all six accents, with visible focus and 44 px targets.
- Before writing UI, invoke the project `modern-web-guidance` skill and apply its `search → retrieve → verify` workflow.
- No push and no PR without explicit owner approval. No microcommits: one commit at the end of the implementation, after verification (repository `AGENTS.md` overrides the per-task commit habit).
- Tests: `node --experimental-strip-types --test tests/<file>.test.ts`; full suite `pnpm test`; types `pnpm typecheck`; build `pnpm build`.
- On Windows, normalize changed files to LF before Biome; CI checks LF and `core.autocrlf=true` hides CRLF-only problems.

## Review Focus

These are the inputs/conditions the spec implies but no task's happy path exercises. Each one has a test in the owning task.

1. **Watcher returning from settings must never prompt.** If the permission is `prompt`/`unknown`, background recovery writes nothing and opens no dialog (Task 5 tests, Task 7 wiring).
2. **Predial resume must use the repaired device, not the default.** A non-default input can be the only working one; re-checking `{ audio: true }` would reopen the guide (Task 6 test).
3. **Abort during the wait or sound check must leak nothing.** Closing the guide mid-run stops tracks, removes the `devicechange` listener/timer, closes the `AudioContext`, and drops every late store write (Task 5 tests).
4. **`NotAllowedError` with an unknown permission must not dead-end on site settings.** iOS/Safari has no Permissions API; the copy shows both the system and browser paths (Task 2 mapping test, Task 4 steps test).
5. **Default input disconnected but another input works.** The engine must fall back to a working `deviceId`, publish it, and remember it for the resume (Task 5 tests, Task 7 preferred-device test).

---

## File Structure

| File | Responsibility |
|---|---|
| `src/features/calls/types.ts` | Shared media/diagnosis types, `CallMediaState`, `PendingCall`. |
| `src/features/calls/lib/mediaGuidePlatform.ts` | Pure browser/OS/PWA detection and recipe selection. |
| `src/features/calls/lib/mediaDiagnosis.ts` | `diagnoseMedia`, `probeMedia`, error→cause mapping, `toAvailability`. |
| `src/features/calls/lib/mediaAccess.ts` | Coarse wrappers (`detectAvailability`, `classifyMediaError`, `isMediaFailure`, `watchAvailability`). |
| `src/features/calls/lib/mediaGuideSteps.ts` | Cause titles, per-cause/per-platform steps, guide action labels. |
| `src/features/calls/lib/mediaRecovery.ts` | `publishDevice`, store writes, toggle success/failure. |
| `src/features/calls/lib/mediaRepair.ts` | `repairMedia` interactive/background, plan, wait, fallback, sound check, `retryMedia`. |
| `src/features/calls/stores/callStore.ts` | `diagnosis`, `preferred`, `silent`, pending `deviceId`, reset semantics. |
| `src/features/calls/components/CallMediaGuide.tsx` | The one recovery surface: diagnosis, progress, result, details, abort. |
| `src/features/calls/components/CallMediaNotice.tsx` | Persistent in-call notice, including `silent`. |
| `src/features/calls/components/CallControls.tsx` | Mic/camera controls with pending/blocked/silent states. |
| `src/features/calls/components/ActiveCallBanner.tsx` | Minimized mic chip label for all failure states. |
| `src/features/calls/components/FloatingCallWindow.tsx` | Floating mic chip label for all failure states. |
| `src/features/calls/hooks/useStartCall.ts` | Active diagnosis with the preferred `deviceId`. |
| `src/features/calls/hooks/useVoiceCallStart.ts` | Carries `deviceId` through `pendingCall`. |
| `src/features/calls/components/PendingCallResume.tsx` | Resumes the pending call with the repaired device. |
| `src/features/calls/lib/callStartError.ts` | Carries the full `MediaDiagnosis` alongside the coarse value. |
| `src/features/calls/lib/callStartFeedback.ts` | Persists the diagnosis and opens the guide. |
| `src/features/calls/lib/roomConnection.ts` | Applies `preferred`, stores publish diagnoses, tolerates failures. |
| `src/features/calls/hooks/useMediaRecoveryWatcher.ts` | Background recovery on focus/visibility; never prompts. |
| `src/features/calls/i18n.ts` | Spanish copy for every new key. |
| `src/styles/calls.css` | Guide progress, level bar, details and silent styles. |

---

## Task 1: Browser, OS and PWA detection

**Files:**
- Modify: `src/features/calls/types.ts`
- Modify: `src/features/calls/lib/mediaGuidePlatform.ts`
- Test: `tests/calls-media-platform.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type BrowserFamily =
    | "chrome" | "brave" | "edge" | "firefox" | "safari" | "samsung" | "other";
  export type OsFamily = "windows" | "macos" | "linux" | "android" | "ios" | "other";

  export interface PlatformInput {
    userAgent: string;
    platform?: string;
    maxTouchPoints?: number;
    standalone?: boolean;
    isBrave?: boolean;
  }
  export interface PlatformInfo {
    recipe: MediaGuideRecipe;
    browser: BrowserFamily;
    os: OsFamily;
    standalone: boolean;
  }
  export function detectPlatform(input: PlatformInput): PlatformInfo;
  export function detectGuideRecipe(input: PlatformInput): MediaGuideRecipe; // delegates
  ```

- [ ] **Step 1: Write the failing test.** Create `tests/calls-media-platform.test.ts` with the UA constants already used in `calls-media-guide.test.ts` and assert:
  - Brave (`isBrave: true`, and a UA containing `Brave/1.64`) → `browser: "brave"`.
  - Chrome/159, Edge (`Edg/`), Firefox (`Firefox/`), Safari (iPhone Safari), Samsung (`SamsungBrowser/`) → the matching family.
  - Windows, macOS (`Macintosh`), Linux, Android, iOS (iPhone UA), iPadOS (`MacIntel` + `maxTouchPoints: 5`) → the matching OS.
  - `detectPlatform(...).recipe` keeps the existing matrix: Android site/PWA, iOS Safari/PWA, iPadOS, desktop, generic.
  - `detectGuideRecipe` returns the same recipe as `detectPlatform`.
- [ ] **Step 2: Run it and confirm it fails.**
  Run: `node --experimental-strip-types --test tests/calls-media-platform.test.ts`
  Expected: FAIL because `detectPlatform` is not exported.
- [ ] **Step 3: Implement `detectPlatform` and the types.** Add `BrowserFamily`/`OsFamily` to `types.ts` (import them in `mediaGuidePlatform.ts`); detect Brave first via `isBrave`/`/Brave\//`, then Edge, Samsung, Firefox, Chrome, Safari; detect iOS before macOS; keep the existing recipe logic; make `detectGuideRecipe` a one-line delegate.
- [ ] **Step 4: Run the new test and the existing guide test.**
  Run: `node --experimental-strip-types --test tests/calls-media-platform.test.ts tests/calls-media-guide.test.ts`
  Expected: PASS.
- [ ] **Step 5: Checkpoint.** No commit yet. Report the files changed.

---

## Task 2: Layered diagnosis engine

**Files:**
- Modify: `src/features/calls/types.ts`
- Create: `src/features/calls/lib/mediaDiagnosis.ts`
- Modify: `src/features/calls/lib/mediaAccess.ts`
- Test: `tests/calls-media-diagnosis.test.ts`
- Modify: `tests/calls-media-access.test.ts` (only if the coarse mapping changed)

**Interfaces:**
- Produces:
  ```ts
  export type MediaDiagnosisCause =
    | "ok" | "insecure" | "unsupported" | "blocked" | "os-blocked"
    | "no-device" | "device-missing" | "busy" | "constraints" | "unknown";

  export interface MediaDiagnosis {
    device: MediaDevice;
    cause: MediaDiagnosisCause;
    permission: PermissionState | "unknown";
    permissionUnknown: boolean;
    secure: boolean;
    supported: boolean;
    inputs: number;
    enumerated: boolean;
    labels: string[];
    errorName?: string;
    errorMessage?: string;
    browser: BrowserFamily;
    os: OsFamily;
    standalone: boolean;
    active: boolean;
  }

  export interface MediaDiagnosisDeps {
    getUserMedia?: (constraints: MediaStreamConstraints) => Promise<MediaStream>;
    enumerateDevices?: () => Promise<MediaDeviceInfo[]>;
    queryPermission?: (name: PermissionName) => Promise<PermissionState | PermissionStatus>;
    isSecureContext?: boolean;
    userAgent?: string;
    platform?: string;
    maxTouchPoints?: number;
    standalone?: boolean;
    isBrave?: boolean;
  }
  export interface DiagnoseOptions { active?: boolean; error?: unknown; deviceId?: string; }
  export async function diagnoseMedia(
    device: MediaDevice, deps?: MediaDiagnosisDeps, options?: DiagnoseOptions,
  ): Promise<MediaDiagnosis>;
  export async function probeMedia(
    device: MediaDevice, deps?: MediaDiagnosisDeps, options?: DiagnoseOptions,
  ): Promise<{ diagnosis: MediaDiagnosis; track: MediaStreamTrack | null }>;
  export function toAvailability(diagnosis: MediaDiagnosis): MediaAvailability;
  ```
- `MediaAvailability` gains `"silent"`; `isMediaFailure` includes it.
- `detectAvailability(device, deps?, options?)` delegates to `diagnoseMedia` with `active: true` by default and returns `toAvailability`.

- [ ] **Step 1: Write the failing tests.** Cover:
  - Not secure → `insecure`; no `getUserMedia` → `unsupported`.
  - `queryPermission` `"denied"` → `blocked` and `getUserMedia` is **not** called.
  - `"granted"` + zero enumerated `audioinput` → `no-device`, without probing.
  - No `enumerateDevices` dependency still probes and returns `ok` (the existing access tests rely on this).
  - Active probe success → `ok`, tracks stopped, `active: true`, `enumerated: false` when no enumerator.
  - `NotFoundError` + zero inputs → `no-device`; + inputs > 0 → `device-missing`.
  - `NotAllowedError` + `granted` → `os-blocked`; + `unknown` → `blocked` + `permissionUnknown: true`; + `denied` → `blocked`.
  - `NotReadableError`/`TrackStartError` → `busy`; `OverconstrainedError` → `constraints`; `new Error` → `unknown`.
  - A `deviceId` option produces `{ audio: { deviceId: { exact: id } } }`.
  - `toAvailability` maps `os-blocked` → `blocked`, `no-device`/`device-missing`/`constraints` → `missing`, `insecure` → `unsupported`, `unknown` → `unknown`.
- [ ] **Step 2: Run and confirm the failure.**
  Run: `node --experimental-strip-types --test tests/calls-media-diagnosis.test.ts`
  Expected: FAIL because `mediaDiagnosis.ts` does not exist.
- [ ] **Step 3: Implement the engine.** Use `detectPlatform` for browser/OS. Collect permission and `enumerateDevices` before any probe. Only probe when `active` and not denied. Map errors with the table above. `probeMedia` stops the track on failure and returns it on success; `diagnoseMedia(active)` stops it immediately.
- [ ] **Step 4: Delegate the coarse wrapper.** In `mediaAccess.ts`, make `detectAvailability` call `diagnoseMedia` and `toAvailability`; keep `classifyMediaError` and `watchAvailability`; add `"silent"` to `isMediaFailure`.
- [ ] **Step 5: Run the new and existing tests.**
  Run: `node --experimental-strip-types --test tests/calls-media-diagnosis.test.ts tests/calls-media-access.test.ts`
  Expected: PASS.
- [ ] **Step 6: Checkpoint.** No commit yet.

---

## Task 3: Store state and pending-call device

**Files:**
- Modify: `src/features/calls/types.ts`
- Modify: `src/features/calls/stores/callStore.ts`
- Modify: all call tests that build a literal `media` object:
  `tests/calls-media-store.test.ts`, `tests/calls-media-recovery.test.ts`,
  `tests/calls-start-feedback.test.ts`, `tests/calls-room-connection.test.ts`
- Test: `tests/calls-media-store.test.ts`

**Interfaces:**
- `CallMediaState` becomes:
  ```ts
  export interface CallMediaState {
    mic: MediaAvailability;
    camera: MediaAvailability;
    diagnosis: { mic?: MediaDiagnosis; camera?: MediaDiagnosis };
    preferred: { mic?: string; camera?: string };
    help: { device: MediaDevice } | null;
  }
  ```
- `PendingCall` gains `deviceId?: string` on both variants.
- Store actions: `setMediaDiagnosis(device, diagnosis)`, `setPreferredDevice(device, deviceId)`.
- `enterIncomingCall` and `enterOutgoingCall` preserve `media.preferred`, clear `media.help` and `media.diagnosis`.
- `resetCallStore` resets `diagnosis`/`preferred` to empty.

- [ ] **Step 1: Write the failing tests.**
  - Defaults are `media: { mic: "unknown", camera: "unknown", diagnosis: {}, preferred: {}, help: null }`.
  - `setMediaDiagnosis("mic", diagnosis)` stores it without touching the camera.
  - `setPreferredDevice("mic", "dev-1")` round-trips.
  - `enterOutgoingCall` preserves `preferred` and clears `help`/`diagnosis`.
  - `resetCallStore` clears both.
  - A pending start with `deviceId: "dev-1"` round-trips.
- [ ] **Step 2: Run and confirm the failure.**
  Run: `node --experimental-strip-types --test tests/calls-media-store.test.ts`
  Expected: FAIL on the new fields.
- [ ] **Step 3: Implement the types and store actions.** Update `defaults.media`; add the two actions; make `enterIncomingCall`/`enterOutgoingCall` read the current `media.preferred` before spreading defaults and write it back with empty `diagnosis`/`help`.
- [ ] **Step 4: Update the fixtures.** Replace literal `media: { mic, camera, help }` in call tests with `media: { ...useCallStore.getState().media, mic, camera, help }` so the new fields are preserved. Do not change assertions that do not involve the new fields.
- [ ] **Step 5: Run the store tests and the full call test group.**
  Run: `node --experimental-strip-types --test tests/calls-media-store.test.ts tests/calls-media-recovery.test.ts tests/calls-start-feedback.test.ts tests/calls-room-connection.test.ts`
  Expected: PASS.
- [ ] **Step 6: Checkpoint.** No commit yet.

---

## Task 4: Cause copy and platform steps

**Files:**
- Modify: `src/features/calls/lib/mediaGuideSteps.ts`
- Test: `tests/calls-media-guide.test.ts`

**Interfaces:**
- `mediaCauseTitle(cause: MediaDiagnosisCause | MediaAvailability, device: MediaDevice): string | null`.
- `mediaGuideSteps(cause: MediaDiagnosisCause, platform: PlatformInfo, options?: { permissionUnknown?: boolean }): string[]`.
- `guidePrimaryAction(diagnosis: MediaDiagnosis, inCall: boolean): { label: string; kind: "repair" | "close" }`; labels are English source keys:
  - `insecure` → "Close" (the steps explain the HTTPS requirement)
  - `unsupported` → "Close"
  - `blocked` → "I changed it, check again"
  - `os-blocked` → "I changed it, check again"
  - `no-device`/`device-missing` → "Find microphone" / "Find camera"
  - `busy`/`constraints`/`unknown`/`silent` → "Try again"
  - `ok` → in-call "Back to the call" / predial "Continue"

- [ ] **Step 1: Write the failing tests.**
  - `mediaCauseTitle` returns distinct English keys for `silent`, `no-device`, `os-blocked`, `blocked`.
  - `blocked` steps for Android Chrome, iOS Safari, desktop and generic keep the existing labels.
  - `blocked` + `permissionUnknown` on iOS contains both an OS/Settings step and an `aA`/website step; on Windows it contains both a Privacy step and a site-settings step.
  - `no-device` on Windows contains the hardware-mute hint, unplug/replug, and `Settings → System → Sound → Input`.
  - `os-blocked` on Windows contains `Privacy → Microphone`; on macOS contains `Privacy & Security → Microphone`.
  - `busy`, `unsupported`, `insecure`, `silent`, `ok`, `unknown` never contain site-settings steps (except `insecure`, which is HTTPS-only).
  - `guidePrimaryAction` returns the expected label/kind for each cause.
- [ ] **Step 2: Run and confirm the failure.**
  Run: `node --experimental-strip-types --test tests/calls-media-guide.test.ts`
  Expected: FAIL on the new signature/causes.
- [ ] **Step 3: Implement the copy helpers.** Keep the existing `blocked` recipe map; add `systemPermissionSteps(os)` and `noDeviceSteps(os)`; compose both for `blocked` + `permissionUnknown`; add the new causes. No Spanish here — only English source keys.
- [ ] **Step 4: Run the test.**
  Run: `node --experimental-strip-types --test tests/calls-media-guide.test.ts`
  Expected: PASS.
- [ ] **Step 5: Checkpoint.** No commit yet.

---

## Task 5: Repair engine, fallback and sound check

**Files:**
- Modify: `src/features/calls/lib/mediaRecovery.ts`
- Create: `src/features/calls/lib/mediaRepair.ts`
- Rename: `tests/calls-media-recovery.test.ts` → `tests/calls-media-repair.test.ts`
- Modify: `src/features/calls/hooks/useMediaRecoveryWatcher.ts` (import only)
- Modify: `src/features/calls/components/CallMediaGuide.tsx` (import only; the UI lands in Task 8)
- Test: `tests/calls-media-repair.test.ts`

**Interfaces:**
- `mediaRecovery.ts`:
  ```ts
  export async function publishDevice(
    device: MediaDevice,
    deviceId?: string,
    deps?: MediaDiagnosisDeps,
  ): Promise<{ status: MediaAvailability; diagnosis?: MediaDiagnosis }>;
  ```
  It returns `"ok"` with no room, applies `switchActiveDevice` when a `deviceId` is given, enables the device, calls `markPublished`, and on failure stores `markUnavailable` + `setMediaDiagnosis`.
- `mediaRepair.ts`:
  ```ts
  export type MediaRepairStepId =
    | "permission" | "scan" | "wait-device" | "activate"
    | "publish" | "test-sound" | "done";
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
    inCall?: boolean; // omitted → Boolean(useCallStore.getState().room)
    signal?: AbortSignal;
    onStep?: (steps: MediaRepairStep[]) => void;
    onLevel?: (rms: number) => void;
  }
  export interface MediaRepairDeps extends MediaDiagnosisDeps {
    measureLevel?: (
      track: MediaStreamTrack, durationMs: number, signal?: AbortSignal,
    ) => Promise<number | null>;
    waitForDevice?: (timeoutMs: number, signal?: AbortSignal) => Promise<boolean>;
  }
  export async function repairMedia(
    device: MediaDevice, options: MediaRepairOptions, deps?: MediaRepairDeps,
  ): Promise<MediaRepairOutcome>;
  export async function retryMedia(
    device: MediaDevice, deps?: MediaRepairDeps,
  ): Promise<MediaAvailability>;
  ```
- Constants: `WAIT_FOR_DEVICE_MS = 8_000`, `SILENCE_DURATION_MS = 3_000`, `SILENCE_RMS = 0.01`.

- [ ] **Step 1: Write the failing tests.** Cover:
  - Background mode with `permission: "prompt"` does **not** call `getUserMedia`; returns `failed` with `permission: "prompt"`.
  - Background mode with `granted` + a successful probe publishes and writes `ok`.
  - `no-device` + interactive + a fake `waitForDevice` that resolves `true` re-scans and probes; if it resolves `false`, returns `failed` with `no-device`.
  - Default probe fails `NotFoundError` with two inputs; the second `deviceId` succeeds; outcome `fixed` with that id; `switchActiveDevice` called with it; store `preferred.mic` set.
  - In-call publish failure returns `failed`, keeps the room, and writes `busy`/`missing`; never throws.
  - Mic sound check: `measureLevel` returns `0` → `levelCheck: "silent"`, store `media.mic = "silent"`; returns `0.2` → `heard`, store `ok`; returns `null` → `unavailable`, store `ok`.
  - Abort during `waitForDevice` and during `measureLevel` (fake waits check `signal.aborted`) returns `cancelled`, leaves the store untouched, and stops the probe track.
  - `retryMedia` maps `fixed` → `ok`/`silent`, `failed` → the coarse availability, `cancelled` → the current store value.
- [ ] **Step 2: Run and confirm the failure.**
  Run: `node --experimental-strip-types --test tests/calls-media-repair.test.ts`
  Expected: FAIL because `mediaRepair.ts` does not exist.
- [ ] **Step 3: Implement `publishDevice` in `mediaRecovery.ts`.** Add `switchActiveDevice?` support through the store's room; if the switch throws (stale device id), log it, clear the preference, and continue with the default publish instead of failing. On publish failure build a passive diagnosis with `error`, persist the coarse value and the diagnosis, and return them. It never throws to the caller.
- [ ] **Step 4: Implement the step plan and diagnosis loop.**
  - Build the ordered plan (skip `wait-device` outside `no-device`, skip `test-sound` for camera/background), drive `onStep` with pending/active/done/failed, and return `cancelled` as soon as `signal.aborted` is true.
  - Run the passive diagnosis; in interactive mode with `no-device`, wait for `devicechange` (8 s) and re-scan. Catch every browser error and return `failed`; the engine never throws to the UI.
- [ ] **Step 5: Implement activation, publish and fallback.**
  - In-call: try `publishDevice` with the preferred/default, then each enumerated `deviceId` until one succeeds. Predial: `probeMedia` the default, then each `deviceId`, keeping the first working track and stopping the failed ones.
  - Remember the working `deviceId` in `preferred` and in the outcome. If no device works, persist the failure and return `failed`.
- [ ] **Step 6: Implement the sound check.**
  - Mic + interactive only. In-call, cast `getTrackPublication("microphone")?.track` to `{ mediaStreamTrack?: MediaStreamTrack }` and use it; predial, use the probe track. Call `measureLevel` for 3 s, forward RMS through `onLevel`, and map `null` → `unavailable`, `< SILENCE_RMS` → `silent`, otherwise `heard`.
  - Persist `silent` (never `ok`) for silence; `ok` for heard/unavailable. Keep the track and the call alive.
- [ ] **Step 7: Implement the default browser helpers.** `waitForDevice` (8 s, `devicechange`, abort removes listener/timer) and `measureLevel` (`AudioContext`/`webkitAudioContext`, `AnalyserNode`, RMS over 3 s, abort/close, guard SSR). On abort after a publish is already in flight, await it but skip every store write; the room teardown owns the track. Log `console.info("[call-media]", { cause, permission, inputs, browser, os })` — never device labels.
- [ ] **Step 8: Move `retryMedia` and update imports.** Put `retryMedia` in `mediaRepair.ts`; update `useMediaRecoveryWatcher.ts`, `CallMediaGuide.tsx` and the renamed test file to import it from the new module. Do not change their behavior yet.
- [ ] **Step 9: Run the repair tests.**
  Run: `node --experimental-strip-types --test tests/calls-media-repair.test.ts`
  Expected: PASS.
- [ ] **Step 10: Checkpoint.** No commit yet.

---

## Task 6: Carry the diagnosis and the repaired device through start/join

**Files:**
- Modify: `src/features/calls/lib/callStartError.ts`
- Modify: `src/features/calls/lib/callStartFeedback.ts`
- Modify: `src/features/calls/hooks/useStartCall.ts`
- Modify: `src/features/calls/hooks/useVoiceCallStart.ts`
- Modify: `src/features/calls/components/PendingCallResume.tsx`
- Modify: `src/features/calls/components/CallMediaGuide.tsx` (prop type only; UI in Task 8)
- Test: `tests/calls-start-feedback.test.ts`

**Interfaces:**
- `CallStartError` keeps `kind`/`device` and gains `diagnosis?: MediaDiagnosis`; `media` becomes a derived getter (`diagnosis ? toAvailability(diagnosis) : undefined`).
- `StartCallInput` gains `deviceId?: string`; `useVoiceCallStart.start(chatId, { onSuccess, onDismiss, memberIds, deviceId })`; `PendingCall` already carries `deviceId`.
- `CallMediaGuide` prop becomes `onResolved?: (outcome: Extract<MediaRepairOutcome, { kind: "fixed" }>) => void`.
- `PendingCallResume.resolved(outcome)` passes `outcome.deviceId` to `start`/the group join.

- [ ] **Step 1: Write the failing test.** In `tests/calls-start-feedback.test.ts`:
  - `new CallStartError("media", undefined, diagnosis, "mic")` exposes `.diagnosis` and `.media === "blocked"`.
  - `reportStartFailure` stores both the coarse value and the diagnosis and opens the guide.
  - A camera diagnosis targets the camera.
- [ ] **Step 2: Run and confirm the failure.**
  Run: `node --experimental-strip-types --test tests/calls-start-feedback.test.ts`
  Expected: FAIL on `.diagnosis`.
- [ ] **Step 3: Implement the error/feedback plumbing.** Use `diagnoseMedia` with `active: true` and `deviceId` in both `useStartCall` pre-checks (the group-join branch and the normal start); throw `CallStartError("media", undefined, diagnosis, device)`; persist via `setMediaDiagnosis` + `setMediaAvailability`. While the guide UI is still the old one until Task 8, call `onResolved({ kind: "fixed", levelCheck: "unavailable" })` so the tightened prop type compiles; Task 8 replaces it with the real outcome.
- [ ] **Step 4: Wire the predial resume.** `useVoiceCallStart` stores/forwards `deviceId`; `PendingCallResume` reads the fixed outcome and passes `deviceId`; `startCall` re-checks that device instead of the default.
- [ ] **Step 5: Run the test and the store test.**
  Run: `node --experimental-strip-types --test tests/calls-start-feedback.test.ts tests/calls-media-store.test.ts`
  Expected: PASS.
- [ ] **Step 6: Checkpoint.** No commit yet.

---

## Task 7: Room connection and background watcher

**Files:**
- Modify: `src/features/calls/lib/roomConnection.ts`
- Modify: `src/features/calls/hooks/useMediaRecoveryWatcher.ts`
- Test: `tests/calls-room-connection.test.ts`

**Interfaces:**
- `RoomLike.localParticipant` gains `switchActiveDevice?(kind: "audioinput" | "videoinput", deviceId: string): Promise<void>`.
- `publishTrack(room, device, deviceId?)` returns `{ status, diagnosis? }`; failures are diagnosed and stored.
- `startRoomConnection` reads `media.preferred` before the publishes and passes it; the preferred device survives `enterOutgoingCall`.
- Watcher calls `repairMedia(device, { mode: "background" })`; skips `silent`; writes the refreshed diagnosis so an open guide updates.

- [ ] **Step 1: Write the failing tests.**
  - `FakeRoom` gets a `switchActiveDevice` spy; with `media.preferred.mic = "dev-1"`, the mic publish calls it with `("audioinput", "dev-1")`.
  - A mic publish failure (`NotReadableError`) stores `media.mic = "busy"` and `media.diagnosis.mic.cause === "busy"`, and the call stays connected.
  - A stale `preferred.mic` whose `switchActiveDevice` throws still publishes the default and succeeds.
  - Without a preferred device, `switchActiveDevice` is not called.
- [ ] **Step 2: Run and confirm the failure.**
  Run: `node --experimental-strip-types --test tests/calls-room-connection.test.ts`
  Expected: FAIL because the spy/preferred logic is absent.
- [ ] **Step 3: Implement the room changes.** Apply `preferred` before the first publish. If `switchActiveDevice` throws (stale id), clear the preference and publish the default instead of failing. Diagnose failures with `active: false, error`, and persist both the coarse state and the diagnosis. Keep the disposed/ownership guards.
- [ ] **Step 4: Update the watcher.** Use `repairMedia(..., { mode: "background" })`; skip `silent`; keep the existing focus/visibility/permission-change triggers and the in-flight guard.
- [ ] **Step 5: Run the room tests and the repair tests.**
  Run: `node --experimental-strip-types --test tests/calls-room-connection.test.ts tests/calls-media-repair.test.ts`
  Expected: PASS.
- [ ] **Step 6: Checkpoint.** No commit yet.

---

## Task 8: The recovery surface with real progress

**Files:**
- Modify: `src/features/calls/components/CallMediaGuide.tsx`
- Modify: `src/styles/calls.css`
- Modify: `src/features/calls/i18n.ts`
- Test: `tests/calls-media-guide.test.ts` (pure helpers only)
- Manual/browser: `C:\Users\Mystic\AppData\Local\Temp\opencode\media-harness.html`

**Interfaces:**
- `CallMediaGuide` props:
  ```ts
  {
    device: MediaDevice;
    inCall: boolean;
    onResolved?: (outcome: Extract<MediaRepairOutcome, { kind: "fixed" }>) => void;
    onClose: () => void;
    headingId?: string;
  }
  ```
- Internal state: `diagnosis`, `phase: "idle" | "running" | "done" | "failed"`, `steps`, `outcome`, `level`.
- On mount: use `media.diagnosis[device]` if present; otherwise run `diagnoseMedia(device, {}, { active: false })` (no prompt).
- Primary action: `repairMedia(device, { mode: "interactive", inCall, signal, onStep, onLevel })`.
- Success: `levelCheck === "silent"` shows the silent panel and **does not** auto-resume; `heard`/`unavailable` shows success and calls `onResolved(outcome)` after 2 s.
- Always: secondary close/cancel; `<details>` "See details" with permission, inputs, error name, browser, OS; abort on unmount.

- [ ] **Step 1: Run the modern-web-guidance pass.** Invoke the project skill, search for the dialog/progress/live-region/reduced-motion/meter guidance, read the matching docs, and note the applied rules.
- [ ] **Step 2: Add the pure view helpers and tests.** In `mediaGuideSteps.ts`, export `guidePrimaryAction` (Task 4) and any label helper the component needs; add assertions for the silent and failed states. Run `node --experimental-strip-types --test tests/calls-media-guide.test.ts`; expect PASS.
- [ ] **Step 3: Implement mount, diagnosis and state machine.** Keep the existing heading/focus/return-focus behavior. On mount use the stored `media.diagnosis[device]`; otherwise run the passive `diagnoseMedia` (no prompt). Keep an `AbortController` ref and abort on unmount. Render the cause title/body from `mediaCauseTitle` + `mediaGuideSteps`.
- [ ] **Step 4: Implement the primary action and progress list.** Start `repairMedia` with `{ mode: "interactive", inCall, signal, onStep, onLevel }`; render the ordered steps with spinner/check/error, the live level bar during `test-sound` (with a text equivalent for screen readers), and disable the primary while running. Emit one `console.info("[call-media]", { cause, permission, inputs, browser, os })` per run.
- [ ] **Step 5: Implement the result states.** Success (`heard`) and `unavailable` show the success copy (“You are all set”; for `unavailable`, “We couldn't test the sound”) and call `onResolved(outcome)` after 2 s. `silent` shows the distinct panel with "Continue anyway" (calls `onResolved` immediately) and "Try again" (restarts the run); it never auto-resumes. Failure shows the cause, the single primary action, the platform steps and the "See details" block with permission, inputs (or "unknown" when `!enumerated`), error name, browser and OS.
- [ ] **Step 6: Add the CSS.** Use only tokens: `.call-media-guide-progress`, `.call-media-guide-step[data-state]`, `.call-media-guide-level`, `.call-media-guide-details`, `.call-media-guide-silent`, plus reduced-motion wrappers. No literal colors.
- [ ] **Step 7: Add the Spanish copy and extract.** Add every new English key to `src/features/calls/i18n.ts`; run `pnpm i18n:extract`; inspect that only call keys changed.
- [ ] **Step 8: Typecheck and run the guide tests.**
  Run: `pnpm typecheck` and `node --experimental-strip-types --test tests/calls-media-guide.test.ts`
  Expected: PASS.
- [ ] **Step 9: Verify the rendered surface.** Update the harness with the idle/running/silent/failed/unavailable states and check 375/768/1280, light/dark, all six accents, no overflow, 44 px targets, focus visible, reduced motion.
- [ ] **Step 10: Checkpoint.** No commit yet.

---

## Task 9: Notice, controls and minimized surfaces

**Files:**
- Modify: `src/features/calls/components/CallMediaNotice.tsx`
- Modify: `src/features/calls/components/CallControls.tsx`
- Modify: `src/features/calls/components/ActiveCallBanner.tsx`
- Modify: `src/features/calls/components/FloatingCallWindow.tsx`
- Modify: `src/features/calls/components/ActiveCallModal.tsx` (labels)
- Modify: `src/features/calls/i18n.ts`
- Test: `tests/calls-media-guide.test.ts` (titles) and `tests/calls-media-access.test.ts` (`isMediaFailure`)

**Interfaces:**
- `isMediaFailure("silent")` is `true`; `mediaCauseTitle("silent", "mic")` returns the silent key.
- `CallControls` labels gain `micSilent: string`; the mic shows the warning style, the silent label and opens the guide.
- The banner/floating chip label uses "Microphone silent" when `media.mic === "silent"`, "Microphone blocked" otherwise.
- `CallMediaNotice` shows "No sound is arriving from your microphone" for `silent` and keeps "Fix it".

- [ ] **Step 1: Write the failing assertions.** Add `silent` to the `isMediaFailure` test and a `mediaCauseTitle` assertion.
- [ ] **Step 2: Run and confirm the failure.**
  Run: `node --experimental-strip-types --test tests/calls-media-guide.test.ts tests/calls-media-access.test.ts`
  Expected: FAIL on the missing silent title.
- [ ] **Step 3: Implement the silent copy and labels.** Update the notice, controls, banner, floating window and `ActiveCallModal` labels; add the Spanish keys. Check `silent` **before** the generic blocked/failure branch in every label and icon, so a silent-but-published mic never says "blocked".
- [ ] **Step 4: Run the tests.**
  Run: `node --experimental-strip-types --test tests/calls-media-guide.test.ts tests/calls-media-access.test.ts`
  Expected: PASS.
- [ ] **Step 5: Checkpoint.** No commit yet.

---

## Task 10: Verification and single commit

**Files:**
- All changed files.
- No new files unless a test/fixture needs one.

- [ ] **Step 1: Run the focused call suites.**
  Run: `node --experimental-strip-types --test tests/calls-*.test.ts`
  Expected: PASS, 0 failures.
- [ ] **Step 2: Run the full suite.**
  Run: `pnpm test`
  Expected: PASS, 0 failures.
- [ ] **Step 3: Typecheck and build.**
  Run: `pnpm typecheck` and `pnpm build`
  Expected: both exit 0.
- [ ] **Step 4: Biome on changed files.** Normalize to LF first on Windows; run `pnpm exec biome check <changed files>`; expected 0 errors (advisory CSS warnings acceptable only if pre-existing).
- [ ] **Step 5: Browser verification.** Run the harness at 375/768/1280, light/dark, six accents; confirm no overflow, visible focus, 44 px targets, reduced motion, and the silent/failed/running states.
- [ ] **Step 6: Inspect the diff.**
  Run: `git status --porcelain`, `git diff --stat`, `git diff`
  Confirm every file belongs to this task and no unrelated edits are staged.
- [ ] **Step 7: Commit once.**
  ```bash
  git add src/features/calls src/styles/calls.css src/i18n/locales/source-keys.json tests/calls-*.test.ts docs/superpowers/specs/2026-12-11-call-media-diagnosis-design.md docs/superpowers/plans/2026-12-11-call-media-diagnosis.md
  git commit -m "feat(calls): diagnose media failures and repair them in place"
  ```
  Do not push. Do not open a PR. Report the commit hash and the verification output.
