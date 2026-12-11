# Call media feedback and recovery — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make calls tell the truth about local mic/camera, keep incoming calls alive when the mic is blocked, and guide the user step by step to recover.

**Architecture:** A typed media-availability model in `callStore` is fed by `mediaAccess` (Permissions API + `getUserMedia` probing) and `mediaRecovery` (probe → publish → store). The LiveKit connection tolerates publish failures instead of hanging up, and two new surfaces (`CallMediaNotice`, `CallMediaGuide`) render from the same state in every call surface.

**Tech Stack:** React 19, TypeScript, Zustand, TanStack Query, LiveKit Client, native `<dialog>` + Radix primitives, `node --experimental-strip-types --test`.

**Spec:** `docs/superpowers/specs/2026-12-10-call-media-recovery-design.md`

## Global Constraints

- English source keys; Spanish copy in `src/features/calls/i18n.ts`; run `pnpm i18n:extract`.
- Theme-aware tokens only; no literal colors; motion via `var(--duration-*)` / `var(--ease-*)`; reduced-motion fallback.
- No new Supabase or provider imports in UI components; keep existing boundaries.
- `isMicEnabled` / `isCameraEnabled` are publication truth, never optimistic.
- A publish failure never rejects the room connection or hangs up the call.
- Only enable failures enter media recovery; disable failures keep the previous state.
- Focus moves into the guide on open and back to the trigger on close; notice is announced.
- Verify at 375 / 768 / 1280 px, light + dark + accents.

## Review Focus

- A user answers with the mic blocked: the call must connect listen-only, the notice must name the real cause, and the peer must not be told they are being heard.
- A user fixes the permission in browser settings and returns: the state must flip without a reload, and a manual Retry must publish immediately.
- A device with no microphone, or one busy in another app: the guide must not show permission steps that cannot fix it.
- A video call whose camera publish fails: audio keeps working and the UI says "can't see you", not "call failed".
- A user who blocked the mic, then taps a call button: the app must not dial and must not keep the previous sheet on top of the guide.

---

### Task 1: Media availability model and detection

**Files:**
- Create: `src/features/calls/lib/mediaAccess.ts`
- Modify: `src/features/calls/types.ts`
- Test: `tests/calls-media-access.test.ts`

**Interfaces:**
- Produces: `MediaAvailability`, `MediaDevice` (in `types.ts`); `classifyMediaError(error: unknown): MediaFailure`; `detectAvailability(device: MediaDevice, deps?: MediaAccessDeps): Promise<MediaAvailability>`; `watchAvailability(device, onChange): () => void` where `MediaFailure = Exclude<MediaAvailability, "ok" | "unknown">`.

- [ ] **Step 1: Write the failing tests**

```ts
import assert from "node:assert/strict";
import test from "node:test";
import { classifyMediaError, detectAvailability } from "../src/features/calls/lib/mediaAccess.ts";

test("classifyMediaError maps browser DOMException names", () => {
  assert.equal(classifyMediaError(new DOMException("x", "NotAllowedError")), "blocked");
  assert.equal(classifyMediaError(new DOMException("x", "SecurityError")), "blocked");
  assert.equal(classifyMediaError(new DOMException("x", "NotFoundError")), "missing");
  assert.equal(classifyMediaError(new DOMException("x", "NotReadableError")), "busy");
  assert.equal(classifyMediaError(new Error("unknown")), "missing");
});

test("a denied permission is blocked without probing", async () => {
  let probed = 0;
  const status = await detectAvailability("mic", {
    queryPermission: async () => "denied",
    getUserMedia: async () => { probed++; return makeStream(); },
  });
  assert.equal(status, "blocked");
  assert.equal(probed, 0);
});

test("a successful probe stops its tracks", async () => {
  const stopped: string[] = [];
  const status = await detectAvailability("mic", {
    queryPermission: async () => "granted",
    getUserMedia: async () => makeStream(stopped),
  });
  assert.equal(status, "ok");
  assert.deepEqual(stopped, ["audio"]);
});

test("no mediaDevices is unsupported", async () => {
  assert.equal(await detectAvailability("camera", { getUserMedia: undefined, queryPermission: async () => "prompt" }), "unsupported");
});
```

Add a local `makeStream(stopped)` helper returning `{ getTracks: () => [{ stop: () => stopped.push("audio") }] }` cast to `MediaStream`.

- [ ] **Step 2: Run and verify it fails**

Run: `node --experimental-strip-types --test tests/calls-media-access.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `mediaAccess.ts`**

Signature-level decisions: `MediaAccessDeps = { getUserMedia?: (c: MediaStreamConstraints) => Promise<MediaStream>; queryPermission?: (name: PermissionName) => Promise<PermissionState> }`. Defaults read `navigator.mediaDevices?.getUserMedia` and `navigator.permissions?.query`. Constraints are `{ audio: true }` for mic and `{ video: true }` for camera. `watchAvailability` queries `{ name: "microphone" | "camera" as PermissionName }` and subscribes to `change`; return a no-op cleanup when unsupported. Add `MediaAvailability` / `MediaDevice` to `types.ts`.

- [ ] **Step 4: Run and verify it passes** — same command, expect all pass.

- [ ] **Step 5: Commit** — `feat(calls): detect local media availability`

---

### Task 2: Store media state and pending call

**Files:**
- Modify: `src/features/calls/stores/callStore.ts`
- Test: `tests/calls-media-store.test.ts`

**Interfaces:**
- Produces: `CallMediaState`, `PendingCall` (exported); store fields `media`, `pendingCall`; actions `setMediaAvailability`, `openMediaHelp`, `closeMediaHelp`, `setPendingCall`.

- [ ] **Step 1: Failing test** — set the store, call each action, assert defaults (`mic: "unknown"`, `camera: "unknown"`, `help: null`, `pendingCall: null`), assert `resetCallStore()` restores them while keeping `note` behavior.
- [ ] **Step 2: Run** — expect FAIL.
- [ ] **Step 3: Implement** — add types and defaults; actions must not mutate nested objects in place. Include `media` and `pendingCall` in `resetCallStore`.
- [ ] **Step 4: Run** — expect PASS.
- [ ] **Step 5: Commit** — `feat(calls): track media availability and pending calls`

---

### Task 3: Platform recipes and step content

**Files:**
- Create: `src/features/calls/lib/mediaGuidePlatform.ts`, `src/features/calls/lib/mediaGuideSteps.ts`
- Test: `tests/calls-media-guide.test.ts`

**Interfaces:**
- Produces: `MediaGuideRecipe` (`android-chrome | android-pwa | ios-safari | ios-pwa | desktop | generic`); `detectGuideRecipe(input: { userAgent: string; platform?: string; maxTouchPoints?: number; standalone?: boolean }): MediaGuideRecipe`; `mediaGuideSteps(cause: MediaAvailability, recipe: MediaGuideRecipe): string[]` returning English source keys using a `{device}` placeholder where the device label varies.

- [ ] **Step 1: Failing tests** — Android Chrome → `android-chrome`; Android standalone → `android-pwa`; iPhone Safari → `ios-safari`; iPhone standalone → `ios-pwa`; desktop UA → `desktop`; unknown → `generic`; `mediaGuideSteps("blocked", "android-chrome")` has 4 steps and includes `{device}`; `missing`/`busy`/`unsupported` return non-empty and never permission steps.
- [ ] **Step 2: Run** — expect FAIL.
- [ ] **Step 3: Implement** — pure functions, no DOM globals except injected inputs. iOS detection mirrors `src/pwa/useIsIOS.ts` (iPadOS desktop UA counts as iOS). iOS non-Safari browsers fall back to `generic` (their menus differ). `mediaGuideSteps` returns `[]` for `ok` / `unknown`.
- [ ] **Step 4: Run** — expect PASS.
- [ ] **Step 5: Commit** — `feat(calls): add platform media guide recipes`

---

### Task 4: Tolerate publish failures in the room connection

**Files:**
- Modify: `src/features/calls/lib/roomConnection.ts`
- Test: `tests/calls-room-connection.test.ts`

**Interfaces:**
- Consumes: `classifyMediaError`; store actions.
- Produces: connection completes even when `setMicrophoneEnabled` / `setCameraEnabled` reject; store gets `room`, `selfId`, `isMicEnabled`, `media.mic`, `media.camera`.

- [ ] **Step 1: Add failing tests** to the existing fake harness: (a) mic publish rejects `NotAllowedError` → `room` is set, `isMicEnabled === false`, `media.mic === "blocked"`, `onNetworkLost` not called; (b) camera publish rejects in video mode → `isCameraEnabled === false`, `media.camera === "blocked"`, room alive; (c) success → `media.mic === "ok"`, `isMicEnabled === true`.
- [ ] **Step 2: Run** — expect FAIL.
- [ ] **Step 3: Implement** — store the room before publishing; wrap each publish in a helper returning `MediaAvailability`; write results with the existing `disposed` guard; keep mic-first ordering and the disposed unwind after each await.
- [ ] **Step 4: Run the file** — all existing + new tests pass.
- [ ] **Step 5: Commit** — `fix(calls): keep the call alive when a track cannot publish`

---

### Task 5: Recovery engine

**Files:**
- Create: `src/features/calls/lib/mediaRecovery.ts`
- Test: `tests/calls-media-recovery.test.ts`

**Interfaces:**
- Consumes: `detectAvailability`, `classifyMediaError`, store.
- Produces: `retryMedia(device: MediaDevice): Promise<MediaAvailability>`; `applyPublishResult(device, result)` (internal). Publishing uses `useCallStore.getState().room`.

- [ ] **Step 1: Failing tests** with a fake room cast into the store: retry with a blocked probe → store `media.mic = "blocked"`, returns it; probe ok + `setMicrophoneEnabled` resolves → `media.mic = "ok"`, `isMicEnabled = true`; probe ok + publish rejects → `media.mic = "busy"`, `isMicEnabled = false`; no room + probe ok → `media.mic = "ok"` and no publish call.
- [ ] **Step 2: Run** — expect FAIL.
- [ ] **Step 3: Implement** — detect first; if not `ok`, write and return; if `ok` and no room, write `ok` and return; otherwise publish and map the result. Camera success also stores `localVideoTrack` from `getTrackPublication("camera")?.track ?? null`.
- [ ] **Step 4: Run** — expect PASS.
- [ ] **Step 5: Commit** — `feat(calls): publish media after recovery`

---

### Task 6: Start-failure feedback and pending resumes

**Files:**
- Create: `src/features/calls/lib/callStartFeedback.ts`
- Modify: `src/features/calls/hooks/useStartCall.ts`, `src/features/calls/hooks/useVoiceCallStart.ts`, `src/features/calls/components/JoinCallBanner.tsx`, `src/features/calls/lib/activeGroupCall.ts`
- Test: `tests/calls-start-feedback.test.ts`

**Interfaces:**
- Produces: `CallStartError.kind` includes `"media"`, with `media?: MediaAvailability` and `device?: MediaDevice`; `reportStartFailure(error, say): boolean` returns true when it opened recovery; `enterJoinedGroupCall(input)`.

- [ ] **Step 1: Failing test** for `reportStartFailure`: a `CallStartError("media")` with `media: "blocked"`, `device: "mic"` sets `media.mic = "blocked"` and `media.help = { device: "mic" }`, returns true; a busy error only sets the call note and returns false.
- [ ] **Step 2: Run** — expect FAIL.
- [ ] **Step 3: Implement** — replace `requestCallPermissions` usage with `detectAvailability`; throw media errors with the exact availability; keep existing kinds. `useVoiceCallStart` stores `pendingCall` before mutating, clears it on success or non-recovery failure, and calls `reportStartFailure` instead of the permission toast. Group join stores a `join` pending and uses the same reporter. Extract `enterJoinedGroupCall` and use it from the banner.
- [ ] **Step 4: Run** the focused tests + `tests/calls-start-rpc.test.ts`.
- [ ] **Step 5: Commit** — `feat(calls): open recovery when a call cannot use the mic`

---

### Task 7: Accept-incoming listen-only

**Files:**
- Modify: `src/features/calls/lib/callActions.ts`
- Test: `tests/calls-state.test.ts` (only if a pure helper is extracted)

**Interfaces:**
- `acceptIncomingCall()` no longer pre-checks permissions; sets `isMicEnabled: false`, `isCameraEnabled: false`, and keeps the phase transition.

- [ ] **Step 1: Failing test** — if a helper is extracted, assert that accept does not return `"permission"` and joins. Otherwise verify manually.
- [ ] **Step 2-4: Implement and run** — remove the `requestCallPermissions` branch; ensure a join error still resets only the current call.
- [ ] **Step 5: Commit** — `feat(calls): accept calls in listen-only mode when media is blocked`

---

### Task 8: In-call toggles and disable semantics

**Files:**
- Modify: `src/features/calls/hooks/useActiveCallControls.ts`
- Test: `tests/calls-media-recovery.test.ts` (extend) or manual.

**Interfaces:**
- Enable failures → `setMediaAvailability` + `openMediaHelp` is not automatic; the notice appears. Disable failures keep the previous `isMicEnabled` / `isCameraEnabled` and call `notifyCall` with the generic error.

- [ ] **Step 1: Failing test** with a fake room: enabling the mic rejects → `isMicEnabled` stays false and `media.mic` is the mapped cause; disabling rejects → `isMicEnabled` stays true.
- [ ] **Step 2-4: Implement and run.**
- [ ] **Step 5: Commit** — `fix(calls): never claim a device is off when the toggle failed`

---

### Task 9: Notice, guide, controls and watcher

**Files:**
- Create: `src/features/calls/components/CallMediaNotice.tsx`, `src/features/calls/components/CallMediaGuide.tsx`, `src/features/calls/hooks/useMediaRecoveryWatcher.ts`, `src/features/calls/components/PendingCallResume.tsx`
- Modify: `src/features/calls/components/CallControls.tsx`, `ActiveCallModal.tsx`, `ActiveCallBanner.tsx`, `FloatingCallWindow.tsx`, `CallProvider.tsx`, `IncomingCallModal.tsx` (remove the permission toast), `src/features/calls/i18n.ts`, `src/styles/calls.css`

**Interfaces:**
- `CallMediaGuide` props `{ device: MediaDevice; inCall: boolean; onResolved?: () => void; onClose: () => void }`.
- `useMediaRecoveryWatcher()` mounted once in `CallProvider`: on visible/focus and while a definite failure is on screen, calls `retryMedia` once (guarded); subscribes to permission changes while the guide is open.
- `PendingCallResume` renders the predial guide in a `Modal` when `phase === "idle" && pendingCall && media.help`.

- [ ] **Step 1: Failing browser/component checks are impractical here; write the components against the spec and verify with `pnpm typecheck` plus the dev-server smoke.**
- [ ] **Step 2: Implement** — notice gate (`answered && failure`), cause text, primary "Fix it"; guide steps from `mediaGuideSteps`, `{device}` param, status line, retry, success state, focus management; controls pending/blocked states; floating/banner chips maximize + open help; watcher with a single in-flight guard; predial resume on explicit success.
- [ ] **Step 3: Add all copy** to `src/features/calls/i18n.ts` and run `pnpm i18n:extract`.
- [ ] **Step 4: Verify** — `pnpm typecheck`, `pnpm exec biome check` on changed files, `node --experimental-strip-types --test tests/calls-*.test.ts`.
- [ ] **Step 5: Commit** — `feat(calls): guide users through microphone and camera recovery`

---

### Task 10: Final verification and delivery

- [ ] Run `pnpm typecheck`, the calls test files, `pnpm exec biome check` on the changed files, and `pnpm exec biome check` on the new docs (if included).
- [ ] Verify the `pendingCall`/guide flow at 375 / 768 / 1280 px with the dev server; check light/dark and at least the default accent.
- [ ] Confirm `git log --oneline origin/main..HEAD` and `git diff --stat origin/main..HEAD` contain only task files.
- [ ] Commit the spec/plan if not already committed.
