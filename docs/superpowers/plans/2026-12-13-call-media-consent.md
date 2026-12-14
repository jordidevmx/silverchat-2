# Call Media Consent & Prompt-First Recovery — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task (owner chose inline execution). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the repair/consent flow reliably trigger the browser permission prompt, prove device presence with a real probe, and guide the user with truthful layered copy — Meet's workflow logic in SilverChat's design.

**Architecture:** Extend the existing layered diagnosis (`mediaDiagnosis`) and single repair engine (`mediaRepair`). The start pre-check becomes passive-first and routes `prompt`/`unknown` permission to the existing help surface in a new consent mode. Interactive repair starts `getUserMedia` synchronously in the click task; a combo option asks for both devices in one call and resumes as video.

**Tech Stack:** React 19 + TypeScript + Vite, Zustand, LiveKit, node:test with `--experimental-strip-types`, playwright-core browser suites.

**Spec:** `docs/superpowers/specs/2026-12-13-call-media-consent-design.md`

## Global Constraints

- Worktree `.worktrees/call-media-recovery`, branch `feat/call-media-recovery`; never touch the primary checkout or `main`.
- English code/comments/docs; every user-facing string through `say()` with Spanish in `src/features/calls/i18n.ts`; run `pnpm i18n:extract` (Task 8).
- No new dependencies. No changes to ringing, LiveKit lifecycle, listen-only accept.
- UI: semantic tokens only (`var(--neon)`, `var(--card)`, `color-mix(in oklab, …)`), motion tokens `var(--duration-*)` + `var(--ease-out)`, reduced-motion fallback, 375/768/1280 + wide, light/dark + six accents.
- Unit tests: `node --experimental-strip-types --test tests/<file>.test.ts`, injectable deps, no DOM.
- **Commit policy (AGENTS.md overrides per-task commits): NO per-task commits. One completion commit in Task 9 after full verification.** `task-done` still runs per task and records tests in the ledger.
- Background repair never prompts; watcher never overwrites a precise diagnosis with a less precise one.

## Review Focus

1. **Combo gUM failure with one device present** (mic exists, camera missing): user gets a truthful error with the raw name, not a false "no microphone" for the device that works.
2. **Abort/close while the native prompt is open**: late gUM resolution must not write the store, publish, or resume a canceled call; tracks stopped.
3. **Consent card when Permissions API is unavailable (iOS Safari, permission `unknown`)**: card still appears, click still prompts, resume still works.
4. **Preferred device stale after consent**: resume must fall back to the working default, not fail on `OverconstrainedError`.
5. **Watcher focus/visibility churn while consent is open**: no background probes, no logs, no store writes, no prompt.

---

### Task 1: Diagnosis — the probe is authoritative even with zero enumerated inputs

**Files:**
- Modify: `src/features/calls/lib/mediaDiagnosis.ts:219-221`
- Test: `tests/calls-media-diagnosis.test.ts`

**Interfaces:**
- Consumes: nothing new.
- Produces: `inspect()` returns `canProbe:true` for granted+0 inputs (passive cause stays `no-device`). `diagnoseMedia`/`probeMedia` signatures unchanged. Tasks 3 and 5 rely on active probes running with zero inputs.

- [ ] **Step 1: Rewrite the codified-wrong test + add probe-decides tests**

In `tests/calls-media-diagnosis.test.ts`, replace the test `"granted with zero enumerated inputs is no-device without probing"` with:

```ts
test("granted with zero enumerated inputs still probes; the probe decides", async () => {
  const ok = await diagnoseMedia(
    "mic",
    { ...baseDeps, queryPermission: async () => "granted", enumerateDevices: async () => [], getUserMedia: async () => stream() },
    { active: true },
  );
  assert.equal(ok.cause, "ok");
  const missing = await diagnoseMedia(
    "mic",
    { ...baseDeps, queryPermission: async () => "granted", enumerateDevices: async () => [], getUserMedia: async () => { throw new DOMException("none", "NotFoundError"); } },
    { active: true },
  );
  assert.equal(missing.cause, "no-device");
  assert.equal(missing.errorName, "NotFoundError");
  assert.equal(missing.errorMessage, "none");
});

test("passive granted with zero inputs hints no-device without probing", async () => {
  let probed = 0;
  const diagnosis = await diagnoseMedia("mic", {
    ...baseDeps, queryPermission: async () => "granted", enumerateDevices: async () => [],
    getUserMedia: async () => { probed++; return stream(); },
  });
  assert.equal(diagnosis.cause, "no-device");
  assert.equal(probed, 0);
});
```

- [ ] **Step 2: Run, verify the first new test FAILS** (current code returns `no-device` without probing).

Run: `node --experimental-strip-types --test tests/calls-media-diagnosis.test.ts`
Expected: FAIL on "still probes; the probe decides" (`ok.cause` is `no-device`, not `ok`).

- [ ] **Step 3: Implement** — in `inspect()`, change the granted+0 short-circuit to keep `canProbe:true`:

```ts
if (permission === "granted" && enumerated && inputs === 0) {
  return { diagnosis: { ...diagnosis, cause: "no-device" }, canProbe: true, getUserMedia };
}
```

Update the file header comment if it claims enumeration blocks probing.

- [ ] **Step 4: Run, verify PASS.** Same command. Expected: all diagnosis tests pass.

### Task 2: Platform detection — real OS beats the emulated UA

**Files:**
- Modify: `src/features/calls/lib/mediaGuidePlatform.ts:40-49` (`detectOs`)
- Test: `tests/calls-media-platform.test.ts`

**Interfaces:**
- Consumes: existing `PlatformInput.platform` (already plumbed from `navigator.platform` in `mediaDiagnosis` deps and `CallMediaGuide.readPlatform`).
- Produces: `detectOs` priority: explicit desktop `platform` (`Win32`/`Win64` → windows; `MacIntel` → macos unless touch>1 → ios) wins over a mobile UA; `Linux arm*`/`Linux aarch64` + Android UA → android; UA fallback otherwise. `PlatformInfo` shape unchanged.

- [ ] **Step 1: Write failing tests** (append to `tests/calls-media-platform.test.ts`; reuse its UA constants or define locally):

```ts
test("DevTools Android emulation on Windows shows desktop Windows guidance", () => {
  const info = detectPlatform({ userAgent: ANDROID_UA, platform: "Win32", maxTouchPoints: 5 });
  assert.equal(info.os, "windows");
  assert.equal(info.recipe, "desktop");
});
test("real Android keeps android guidance", () => {
  assert.equal(detectPlatform({ userAgent: ANDROID_UA, platform: "Linux armv8l" }).os, "android");
  assert.equal(detectPlatform({ userAgent: ANDROID_UA, platform: "Linux aarch64" }).recipe, "android-chrome");
});
test("iPhone UA emulated on Windows shows desktop", () => {
  assert.equal(detectPlatform({ userAgent: IPHONE_UA, platform: "Win32" }).os, "windows");
});
test("iPadOS desktop UA with touch stays iOS", () => {
  assert.equal(detectPlatform({ userAgent: MAC_UA, platform: "MacIntel", maxTouchPoints: 5 }).os, "ios");
});
```

(Define `ANDROID_UA`, `IPHONE_UA`, `MAC_UA` constants matching the existing test UAs; import `detectPlatform`.)

- [ ] **Step 2: Run, verify FAIL** on the emulation tests. Run: `node --experimental-strip-types --test tests/calls-media-platform.test.ts`
- [ ] **Step 3: Implement** the platform-first `detectOs` per Interfaces. Keep the iPadOS heuristic; no signature change.
- [ ] **Step 4: Run, verify PASS** (including pre-existing platform tests).

### Task 3: Prompt-first interactive repair + log gating

**Files:**
- Modify: `src/features/calls/lib/mediaRepair.ts`
- Test: `tests/calls-media-repair.test.ts`

**Interfaces:**
- Consumes: Task 1 `canProbe` behavior; `diagnoseMedia`, `probeMedia`, `publishDevice` unchanged.
- Produces: `repairMedia(device, options, deps)` signature unchanged; `MediaRepairOutcome` unchanged (Task 6 adds `camera?`). Interactive mode starts gUM synchronously before any await; one `console.info("[call-media]", …)` per interactive run (fixed/failed, not cancelled) with `{cause, permission, inputs, enumerated, browser, os, errorName, errorMessage, mode}`; background silent unless `location.search` has `call-media-debug`. Task 6 extends the first-probe constraints; Task 7 relies on the first emitted step being `permission:active` while the prompt is open.

- [ ] **Step 1: Write failing tests** (append; update the two old-behavior tests noted below):

```ts
test("interactive repair calls getUserMedia before any permission query or enumeration", async () => {
  const order: string[] = [];
  await repairMedia("mic", { mode: "interactive" }, {
    ...base,
    getUserMedia: async () => { order.push("gum"); return stream(); },
    queryPermission: async () => { order.push("permission"); return "granted"; },
    enumerateDevices: async () => { order.push("enumerate"); return [input()]; },
    measureLevel: async () => 0.2,
  });
  assert.equal(order[0], "gum");
});

test("interactive granted with zero inputs probes once and succeeds", async () => {
  let probes = 0;
  const outcome = await repairMedia("mic", { mode: "interactive" }, {
    ...base, queryPermission: async () => "granted", enumerateDevices: async () => [],
    getUserMedia: async () => { probes++; return stream(); }, measureLevel: async () => 0.2,
  });
  assert.equal(outcome.kind, "fixed");
  assert.equal(probes, 1);
});

test("interactive prompt with zero inputs succeeds on Allow without a second click", async () => {
  const outcome = await repairMedia("mic", { mode: "interactive" }, {
    ...base, queryPermission: async () => "prompt", enumerateDevices: async () => [],
    getUserMedia: async () => stream(), measureLevel: async () => 0.2,
  });
  assert.equal(outcome.kind, "fixed");
  assert.equal(useCallStore.getState().media.mic, "ok");
});

test("NotFoundError probes first, waits, re-probes once, then fails truthfully", async () => {
  let probes = 0; let waits = 0;
  const outcome = await repairMedia("mic", { mode: "interactive" }, {
    ...base, queryPermission: async () => "granted", enumerateDevices: async () => [],
    getUserMedia: async () => { probes++; throw new DOMException("none", "NotFoundError"); },
    waitForDevice: async () => { waits++; return true; },
  });
  assert.equal(outcome.kind, "failed");
  if (outcome.kind === "failed") {
    assert.equal(outcome.diagnosis.cause, "no-device");
    assert.equal(outcome.diagnosis.errorName, "NotFoundError");
  }
  assert.equal(probes, 2);
  assert.equal(waits, 1);
});

test("abort while the first probe is pending cancels and stops the late track", async () => {
  const controller = new AbortController();
  const stopped: string[] = [];
  const outcome = await repairMedia("mic", { mode: "interactive", signal: controller.signal }, {
    ...base, queryPermission: async () => "granted", enumerateDevices: async () => [input()],
    getUserMedia: async () => { controller.abort(); return stream(stopped); },
  });
  assert.equal(outcome.kind, "cancelled");
  assert.deepEqual(stopped, ["audio"]);
  assert.equal(useCallStore.getState().media.mic, "unknown");
});

test("a stale preferred device after consent falls back to the working default", async () => {
  useCallStore.setState({ media: { ...useCallStore.getState().media, preferred: { mic: "gone" } } });
  const outcome = await repairMedia("mic", { mode: "interactive" }, {
    ...base, queryPermission: async () => "granted", enumerateDevices: async () => [input("dev-1")],
    getUserMedia: async (constraints) => {
      const exact = (constraints.audio as { deviceId?: { exact?: string } })?.deviceId?.exact;
      if (exact === "gone") throw new DOMException("stale", "OverconstrainedError");
      return stream();
    },
    measureLevel: async () => 0.2,
  });
  assert.equal(outcome.kind, "fixed");
  assert.equal(useCallStore.getState().media.mic, "ok");
});

test("interactive logs once with the raw error; background stays silent", async () => {
  const logs: unknown[][] = [];
  const original = console.info;
  console.info = (...args: unknown[]) => { logs.push(args); };
  try {
    await repairMedia("mic", { mode: "interactive" }, {
      ...base, queryPermission: async () => "granted", enumerateDevices: async () => [],
      getUserMedia: async () => { throw new DOMException("none", "NotFoundError"); },
      waitForDevice: async () => false,
    });
    assert.equal(logs.length, 1);
    const payload = logs[0][1] as Record<string, unknown>;
    assert.equal(payload.errorName, "NotFoundError");
    assert.equal(payload.errorMessage, "none");
    assert.equal(payload.inputs, 0);
    logs.length = 0;
    await repairMedia("mic", { mode: "background" }, {
      ...base, queryPermission: async () => "denied", enumerateDevices: async () => [],
    });
    assert.equal(logs.length, 0);
  } finally { console.info = original; }
});
```

Update existing tests: `"no-device fails truthfully when no device appears"` — gUM is now called and must throw `NotFoundError` (rename to reflect probe-first); `"no-device waits for a device and continues when one appears"` — first gUM throws `NotFoundError`, `waitForDevice` true, second gUM succeeds. Keep all other existing tests green (background never prompts, fallback, abort, silent check, in-call publish).

- [ ] **Step 2: Run, verify FAIL** on the new order/probe tests. Run: `node --experimental-strip-types --test tests/calls-media-repair.test.ts`
- [ ] **Step 3: Restructure `repairMedia`** (wrapper + internal runner; wrapper logs once):

```text
repairMedia(device, options, deps):
  outcome = await runRepair(...)          // called synchronously; no await before it
  if interactive && outcome.kind != "cancelled":
    diagnosis = outcome.kind == "failed" ? outcome.diagnosis
                : store.media.diagnosis[device]
    logDiagnosis(diagnosis, "interactive")   // once, with errorName/errorMessage/inputs/enumerated
  return outcome

runRepair:
  gum = resolve gUM from deps (sync)
  firstProbe = (interactive && gum) ? gum(constraintsFor(device)) : null   // SYNC, preserves gesture
  emit([{permission, active}])                          // ask state visible immediately
  passive = await diagnoseMedia(active:false)
  insecure/unsupported → failed (stop late track)
  denied → failed (stop late track; background prompt/unknown keeps 06e989f no-write rule)
  if firstProbe:
    {track|error} = await firstProbe; if aborted → stop track, cancelled
    error → diagnosis = passive + mapError(error, …, active:true)
      no-device → rebuild steps with wait-device; wait 8s; found → re-probe gUM once
        success → continue with track; failure/abort → failed/cancelled
      device-missing → fall through to the existing candidate loop (skip the just-failed default)
      other → failed(diagnosis)
    success → probeTrack = track
  rebuild full step plan (permission done, scan done, activate active, [publish], [test-sound], done)
  predial with probeTrack: workingId = undefined; if preferred set, probeMedia(preferred) once,
    swap track on success (stop old); no full candidate loop
  predial without probeTrack (device-missing path): existing candidate loop
  in-call: stop probeTrack, existing publishDevice candidate loop unchanged
  sound check / final store writes / preferred device: unchanged
```

`logDiagnosis(diagnosis, mode)`: background returns early unless `typeof location !== "undefined" && new URLSearchParams(location.search).has("call-media-debug")`. Payload adds `enumerated`, `errorName`, `errorMessage`, `mode`.

- [ ] **Step 4: Run, verify PASS** — full repair suite green.

### Task 4: Truthful layered copy

**Files:**
- Modify: `src/features/calls/lib/mediaGuideSteps.ts` (`mediaCauseSummary`)
- Modify: `src/features/calls/components/CallMediaGuide.tsx:232` (caller)
- Modify: `src/features/calls/i18n.ts` (new/changed keys)
- Test: `tests/calls-media-guide.test.ts`

**Interfaces:**
- Consumes: `MediaDiagnosis.permission`.
- Produces: `mediaCauseSummary(cause, device, permission?: PermissionState | "unknown")` — third parameter changes from `permissionUnknown: boolean` to the permission state (default `"granted"` for back-compat in tests that omit it). `no-device` + granted keeps the existing key; `no-device` + prompt/unknown returns new key `"The browser sees no {device}. We asked it directly and no device answered."` (two device-specific keys, no concatenation). `blocked` uses `permission === "unknown"` for the combined copy. Task 7 consumes this.

- [ ] **Step 1: Write failing tests:**

```ts
test("no-device summary never claims permission is fine unless granted", () => {
  const granted = mediaCauseSummary("no-device", "mic", "granted");
  assert.match(granted, /permission is fine/i);
  for (const permission of ["prompt", "unknown"] as const) {
    const summary = mediaCauseSummary("no-device", "mic", permission);
    assert.doesNotMatch(summary, /permission is fine/i);
    assert.match(summary, /asked it directly/i);
  }
  assert.notEqual(mediaCauseSummary("no-device", "camera", "prompt"), mediaCauseSummary("no-device", "mic", "prompt"));
});
```

Update existing `mediaCauseSummary` callers in the test file to the new third argument.

- [ ] **Step 2: Run, verify FAIL.** Run: `node --experimental-strip-types --test tests/calls-media-guide.test.ts`
- [ ] **Step 3: Implement** the signature + copy; update the `CallMediaGuide` caller to pass `diagnosis.permission`; add Spanish keys in `i18n.ts`:
  - `"The browser sees no microphone. We asked it directly and no device answered."` → `"El navegador no ve ningún micrófono. Se lo pedimos directamente y ningún dispositivo respondió."`
  - camera variant → `"El navegador no ve ninguna cámara. Se lo pedimos directamente y ningún dispositivo respondió."`
- [ ] **Step 4: Run, verify PASS.**

### Task 5: Consent routing in the start flow

**Files:**
- Modify: `src/features/calls/lib/startMedia.ts`
- Modify: `src/features/calls/lib/callStartError.ts` (kind `"media-consent"`)
- Modify: `src/features/calls/hooks/useStartCall.ts:86-89,112-115`
- Modify: `src/features/calls/lib/callStartFeedback.ts`
- Modify: `src/features/calls/stores/callStore.ts:120-124` (`openMediaHelp(device, mode?)`)
- Modify: `src/features/calls/types.ts:80` (`help: { device: MediaDevice; mode?: "consent" } | null`)
- Modify: `src/features/calls/hooks/useMediaRecoveryWatcher.ts` (skip when `help?.mode === "consent"`)
- Test: `tests/calls-start-media.test.ts`, `tests/calls-media-store.test.ts`

**Interfaces:**
- Consumes: Task 1 passive diagnosis.
- Produces: `StartMediaResult` failure variant gains `consent?: boolean`. `checkStartMedia` passive-first: insecure/unsupported/denied → failure with passive diagnosis (no probe); permission `prompt`/`unknown` → `{ok:false, device, diagnosis, consent:true}` (no probe); granted → active probe as today (mic then camera for video). `CallStartErrorKind` gains `"media-consent"`; `useStartCall` throws it when `result.consent`. `reportStartFailure` handles both media kinds → `openMediaHelp(device, "consent" | undefined)`. `openMediaHelp(device, mode?: "consent")`. Tasks 6/7 consume `help.mode`.

- [ ] **Step 1: Write failing tests** in `tests/calls-start-media.test.ts`:

```ts
test("prompt permission routes to consent without probing", async () => {
  let probed = 0;
  const result = await checkStartMedia({ type: "voice" }, {
    ...baseDeps, queryPermission: async () => "prompt", enumerateDevices: async () => [input()],
    getUserMedia: async () => { probed++; return stream(); },
  });
  assert.equal(result.ok, false);
  if (!result.ok) { assert.equal(result.consent, true); assert.equal(result.device, "mic"); }
  assert.equal(probed, 0);
});
test("unknown permission (no Permissions API) routes to consent", async () => {
  const result = await checkStartMedia({ type: "voice" }, {
    ...baseDeps, queryPermission: async () => { throw new TypeError("unsupported"); },
    enumerateDevices: async () => [input()], getUserMedia: async () => stream(),
  });
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.consent, true);
});
test("denied permission fails blocked without probing", async () => {
  let probed = 0;
  const result = await checkStartMedia({ type: "voice" }, {
    ...baseDeps, queryPermission: async () => "denied", enumerateDevices: async () => [input()],
    getUserMedia: async () => { probed++; return stream(); },
  });
  assert.equal(result.ok, false);
  if (!result.ok) { assert.equal(result.diagnosis.cause, "blocked"); assert.notEqual(result.consent, true); }
  assert.equal(probed, 0);
});
test("granted permission still probes and succeeds", async () => {
  const result = await checkStartMedia({ type: "voice" }, {
    ...baseDeps, queryPermission: async () => "granted", enumerateDevices: async () => [input()],
    getUserMedia: async () => stream(),
  });
  assert.equal(result.ok, true);
});
test("video call with camera prompt routes to camera consent after mic passes", async () => {
  const result = await checkStartMedia({ type: "video" }, {
    ...baseDeps,
    queryPermission: async (name) => (name === "microphone" ? "granted" : "prompt"),
    enumerateDevices: async () => [input(), input("videoinput", "cam-1")],
    getUserMedia: async () => stream(),
  });
  assert.equal(result.ok, false);
  if (!result.ok) { assert.equal(result.device, "camera"); assert.equal(result.consent, true); }
});
```

(Use the file's existing helpers/constants; add `input()` if absent.) In `tests/calls-media-store.test.ts`: `openMediaHelp("mic", "consent")` stores `help.mode === "consent"`; `openMediaHelp("mic")` leaves mode undefined; `closeMediaHelp` clears. Add a feedback test (new `tests/calls-start-feedback.test.ts` or extend store test) that `reportStartFailure(new CallStartError("media-consent", undefined, diagnosis, "mic"), say)` opens help with mode consent and returns true.

- [ ] **Step 2: Run, verify FAIL.** Run: `node --experimental-strip-types --test tests/calls-start-media.test.ts tests/calls-media-store.test.ts`
Add a watcher test (pure helper): export `recoveryWatchDevice(help, phase, mic, camera)` from `useMediaRecoveryWatcher.ts` (the hook uses it) and test in `tests/calls-media-store.test.ts`:

```ts
test("the watcher never targets a device while consent is open", () => {
  assert.equal(recoveryWatchDevice({ device: "mic", mode: "consent" }, "idle", "unknown", "unknown"), null);
  assert.equal(recoveryWatchDevice({ device: "mic" }, "idle", "blocked", "unknown"), "mic");
  assert.equal(recoveryWatchDevice(null, "answered", "busy", "ok"), "mic");
  assert.equal(recoveryWatchDevice(null, "idle", "ok", "ok"), null);
});
```

- [ ] **Step 3: Implement** per Interfaces. `checkStartMedia` structure: passive mic → branch; granted → active mic; video → passive camera → branch → active camera. Watcher: extract `recoveryWatchDevice(help, phase, mic, camera)` returning null when `help?.mode === "consent"`, else the existing `help?.device ?? (phase === "answered" ? …)` logic; the hook calls it.
- [ ] **Step 4: Run, verify PASS** (both files + `tests/calls-media-access.test.ts` unaffected).

### Task 6: Combo repair + video resume hand-off

**Files:**
- Modify: `src/features/calls/lib/mediaRepair.ts` (combo option/outcome)
- Modify: `src/features/calls/lib/pendingCall.ts` (`pendingStartType`)
- Modify: `src/features/calls/hooks/useVoiceCallStart.ts` (`type` option)
- Test: `tests/calls-media-repair.test.ts`, `tests/calls-start-media.test.ts` (or new `tests/calls-pending-call.test.ts`)

**Interfaces:**
- Consumes: Task 3 first-probe structure.
- Produces: `MediaRepairOptions.combo?: boolean`; fixed outcome gains `camera?: boolean`. Combo first probe uses `{audio:true, video:true}`; success sets `camera:true`; predial stops the video track immediately (room reopens on resume), keeps audio for the sound check; in-call publishes mic then camera via `publishDevice`. `pendingStartType(pending, outcome?) → CallType`: `"video"` when `outcome?.camera` and `pending.kind === "start"`, else `pending.type`. `useVoiceCallStart.start` accepts `type?: CallType` (default `"voice"`) and passes it to `setPendingCall` and `mutate`. Task 7 wires these in `PendingCallResume`.

- [ ] **Step 1: Write failing tests:**

```ts
test("combo asks for both devices in one getUserMedia and reports camera", async () => {
  const seen: MediaStreamConstraints[] = [];
  const outcome = await repairMedia("mic", { mode: "interactive", combo: true }, {
    ...base, queryPermission: async () => "prompt", enumerateDevices: async () => [],
    getUserMedia: async (constraints) => { seen.push(constraints); return { getTracks: () => [
      { kind: "audio", stop: () => {} }, { kind: "video", stop: () => {} },
    ] } as unknown as MediaStream; },
    measureLevel: async () => 0.2,
  });
  assert.equal(outcome.kind, "fixed");
  if (outcome.kind === "fixed") assert.equal(outcome.camera, true);
  assert.deepEqual(seen, [{ audio: true, video: true }]);
});
test("combo failure maps the error and does not claim camera", async () => {
  const outcome = await repairMedia("mic", { mode: "interactive", combo: true }, {
    ...base, queryPermission: async () => "prompt", enumerateDevices: async () => [],
    getUserMedia: async () => { throw new DOMException("denied", "NotAllowedError"); },
  });
  assert.equal(outcome.kind, "failed");
});
test("pendingStartType resumes as video only after a combo fix", () => {
  const pending = { kind: "start", chatId: "c", type: "voice" } as const;
  assert.equal(pendingStartType(pending, { camera: true }), "video");
  assert.equal(pendingStartType(pending, {}), "voice");
  assert.equal(pendingStartType(pending), "voice");
});
```

- [ ] **Step 2: Run, verify FAIL.** Run: `node --experimental-strip-types --test tests/calls-media-repair.test.ts`
- [ ] **Step 3: Implement** combo in the Task 3 first-probe path (constraints, track split, outcome flag, in-call camera publish after the mic loop); `pendingStartType`; `useVoiceCallStart` type option.
- [ ] **Step 4: Run, verify PASS.**

### Task 7: Guide UI — consent mode, ask state, details + Copy diagnostics

**REQUIRED before coding:** invoke `modern-web-guidance` skill; search guides for getUserMedia/permissions, clipboard, native dialog; apply or state no-match.

**Files:**
- Modify: `src/features/calls/components/CallMediaGuide.tsx`
- Modify: `src/features/calls/components/PendingCallResume.tsx` (consent prop + video resume)
- Modify: `src/features/calls/lib/mediaGuideSteps.ts` (consent copy helpers)
- Modify: `src/styles/calls.css` (consent icon glow, ask hint, copy button — append near existing guide rules)
- Modify: `src/features/calls/i18n.ts`
- Test: `tests/calls-media-guide.test.ts`

**Interfaces:**
- Consumes: Tasks 3/4/5/6 (`repairMedia` combo, `mediaCauseSummary(cause, device, permission)`, `help.mode`, `pendingStartType`, outcome `camera`).
- Produces: `CallMediaGuide` gains `consent?: boolean`. Pure helpers in `mediaGuideSteps.ts`: `mediaConsentCopy(device) → { title, summary, primary, combo }` (English keys). Consent framing renders only while `phase === "idle"`; running+`permission` step active+permission not granted renders the ask state; failed/done use existing framing.

- [ ] **Step 1: Write failing tests** for `mediaConsentCopy`:

```ts
test("consent copy is device-specific and offers the combo", () => {
  const mic = mediaConsentCopy("mic");
  assert.equal(mic.title, "Do you want people to hear you in the call?");
  assert.equal(mic.primary, "Use microphone");
  assert.equal(mic.combo, "Use microphone and camera");
  const camera = mediaConsentCopy("camera");
  assert.equal(camera.title, "Do you want people to see you in the call?");
  assert.equal(camera.primary, "Use camera");
  assert.notEqual(camera.summary, mic.summary);
});
```

- [ ] **Step 2: Run, verify FAIL** (`mediaConsentCopy` undefined).
- [ ] **Step 3: Implement UI** (after the modern-web-guidance pass):
  - `mediaConsentCopy` + ask-state keys in `mediaGuideSteps.ts`; Spanish in `i18n.ts`:
    - `"Do you want people to hear you in the call?"` → `"¿Quieres que te escuchen en la llamada?"`
    - `"Do you want people to see you in the call?"` → `"¿Quieres que te vean en la llamada?"`
    - `"You can turn off your microphone anytime during the call."` → `"Puedes apagar el micrófono cuando quieras durante la llamada."`
    - `"You can turn off your camera anytime during the call."` → `"Puedes apagar la cámara cuando quieras durante la llamada."`
    - `"Use microphone"` → `"Usar micrófono"`; `"Use camera"` → `"Usar cámara"`
    - `"Use microphone and camera"` → `"Usar micrófono y cámara"`
    - `"Click Allow in the browser's permission box"` → `"Haz clic en Permitir en el cuadro de permisos del navegador"`
    - `"The browser is asking for permission. The box appears near the address bar."` → `"El navegador está pidiendo permiso. El cuadro aparece junto a la barra de direcciones."`
    - `"Asking the browser for permission"` → `"Pidiendo permiso al navegador"`
    - `"Copy diagnostics"` → `"Copiar diagnóstico"`; `"Copied"` → `"Copiado"`; `"Could not copy"` → `"No se pudo copiar"`
    - `"Error message"` → `"Mensaje de error"`
  - `CallMediaGuide`: `consent` prop; consent framing (icon `Mic`/`Video` with `data-state="consent"` neon glow ring, title/summary from `mediaConsentCopy`, primary → `startRepair`, combo → `startRepair` with `combo:true`, secondary cancel keeps `close`); ask state replaces title/summary while the first probe is pending; details gains `errorMessage` row + Copy diagnostics button (clipboard JSON, 2s "Copied" state, failure → "Could not copy", `role="status"`); `STEP_LABEL.permission` shows the ask label when permission not granted.
  - `PendingCallResume`: pass `consent={help.mode === "consent"}`; `resolved` uses `pendingStartType(pending, outcome)` and passes `type` to `start`.
  - CSS: `.call-media-guide-icon[data-state="consent"]` neon glow (`color-mix(in oklab, var(--neon) …)`), ask-hint layout, copy button reusing existing secondary/quiet styles; motion tokens only; no literal colors.
- [ ] **Step 4: Run unit tests PASS**; verify rendering in the browser suite (Task 8) at 375/768/1280, light/dark, accents.

### Task 8: Browser suite + i18n extract

**Files:**
- Create: `tests/call-media-recovery-browser.mjs`
- Modify: `src/features/calls/i18n.ts` (extract output if any)

**Interfaces:**
- Consumes: all prior tasks; `tests/lib/browser.mjs` `launchBrowser`; route-mock pattern from `tests/call-minimized-browser.mjs`.
- Produces: runnable suite `node tests/call-media-recovery-browser.mjs` against an isolated Vite dev server.

- [ ] **Step 1: Write the suite** following the existing route-mock pattern (fake JWT/profiles/chats, Supabase REST interception, LiveKit token endpoint mocked or call-start asserted up to ringing):
  - Launch args: `--use-fake-device-for-media-stream`, `--use-fake-ui-for-media-stream`, `--autoplay-policy=no-user-gesture-required`.
  - Scenario A: permission prompt (fresh context) → start voice call → consent card visible (`¿Quieres que te escuchen…` / English key) → click "Use microphone" → fake UI auto-allows → call resumes to outgoing-ringing without a second click.
  - Scenario B: combo click → call starts as video (start_call RPC payload `p_type: "video"`).
  - Scenario C: context with Android UA override + desktop platform → blocked/error guide shows Windows steps, not Android (grant permission then deny via context permissions to force blocked, or assert `detectPlatform` output through the details "System" row).
  - Scenario D: widths 375/768/1280 + light/dark: consent card renders without horizontal overflow; focus lands on the heading; primary button reachable by keyboard.
- [ ] **Step 2: Run the suite** against an isolated Vite dev server with disposable env values (per AGENTS.md browser-suite convention). Expected: all scenarios pass.
- [ ] **Step 3: Run `pnpm i18n:extract`**; confirm no missing keys.

### Task 9: Full verification + completion commit

**Files:** all touched files.

- [ ] **Step 1: Focused suites** — `node --experimental-strip-types --test tests/calls-media-diagnosis.test.ts tests/calls-media-platform.test.ts tests/calls-media-repair.test.ts tests/calls-media-guide.test.ts tests/calls-start-media.test.ts tests/calls-media-store.test.ts tests/calls-media-access.test.ts` → all pass.
- [ ] **Step 2: `pnpm typecheck`** → clean.
- [ ] **Step 3: `pnpm exec biome check`** on every changed JS/TS/JSON/CSS file → clean (LF-safe).
- [ ] **Step 4: Browser suite** re-run → pass.
- [ ] **Step 5: Manual matrix via `pnpm review`** (owner at machine): Chrome normal/incognito × prompt/granted/denied; Brave normal + Shields down; DevTools mobile emulation shows Windows steps; consent → Allow → call resumes; combo → video. Record results in the ledger.
- [ ] **Step 6: Completion commit** — `git fetch origin`; verify `git log --oneline origin/main..HEAD` and `git diff --stat origin/main..HEAD` contain only this task's files (prior branch commits 1ed293f/06e989f included); stage task files only; one commit, English message: `fix(calls): prompt-first media repair with Meet-style consent flow`.
- [ ] **Step 7: Final whole-branch review** (fresh reviewer subagent), fix pass for Critical/Important, ledger rulings, then `finishing-a-development-branch`. No push/PR without separate owner approval.
