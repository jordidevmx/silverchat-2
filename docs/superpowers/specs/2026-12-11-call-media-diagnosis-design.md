# Call media diagnosis and one-tap repair — design

**Status:** proposed · approach B approved · **Date:** 2026-12-11 · **Predecessor:** `2026-12-10-call-media-recovery-design.md`

## Intent

The previous flow told the truth about whether a track published, but its recovery copy was
generic. In a real Windows 10 + Brave session the guide said "No microphone found" with
"make sure it is connected", while the browser permission was already `granted` and the real
failure was one layer below: Windows exposed **zero capture endpoints** to the browser (the
USB microphone's audio function was not started / the device was disabled). The user changed
the site permission, which could never help, and had no way to learn what was actually wrong.

The app must diagnose **which layer** is failing, say it in plain language, and perform every
repair a web page can actually perform — with real progress. It must not pretend a web page can
change OS privacy toggles, start a driver or install hardware.

## Goals

- One pure, injectable diagnostic engine shared by every call surface.
- A precise cause from: page context, browser support, site permission, OS/app permission,
  device presence, device busy, constraints, unknown.
- One clear action per cause, written for someone who only presses buttons.
- Real repair work: re-request permission, re-scan devices, wait for a device to appear,
  try every available input, publish the track, and verify that sound actually arrives.
- Visible progress per step, with a spinner/check/error per step, not a decorative spinner.
- Mic and camera; outgoing, incoming, group join and in-call.
- All user-facing copy translated (English source keys + Spanish catalog).

## Non-goals

- "Continue on my phone" / QR handoff. Deferred, as agreed; noted for the next iteration.
- A device-picker UI. The engine may switch automatically, but there is no list to choose from.
- Changing OS or browser settings, starting drivers or installing hardware. Impossible from a
  web page; the UI says so honestly and gives the exact manual path instead.
- Notifying the remote peer that the local mic is unavailable. 1:1 already shows a muted badge.
- Reworking non-media call failures (busy, peer hung up, group unavailable).
- A persistent media-health center or a mic level meter outside the recovery flow.

## Anti-goals

- Showing "try again" when the cause is known.
- Blaming the user or exposing raw error names in the main copy.
- Fake progress bars or retry loops that cannot succeed.
- Stacking a second native dialog under the recovery guide.
- Claiming success without a successful device probe; the sound check may be unavailable (iOS) or
  explicitly skipped, and the UI then says the sound could not be tested instead of claiming it was.

## Constraints

- A page cannot open `chrome://settings`, `ms-settings:` or `brave://settings`, cannot toggle OS
  privacy, and cannot restart a failed device. Guidance is the only path for those layers.
- `navigator.permissions.query({ name: "microphone" | "camera" })` is unavailable on iOS Safari;
  there, the active probe is the only source of truth.
- `enumerateDevices()` labels are empty until permission is granted; `deviceId` may be empty.
- `AudioContext` needs a user gesture; the repair button provides it. Respect reduced motion.
- The platform matrix is broad: Android, iOS, Windows, macOS, Linux, embedded browsers, smart TVs.

## Approaches considered

- **A. Honest patch.** Keep the static list, improve the wording, add a "Check again" spinner.
  Cheap, but still cannot distinguish permission from OS from hardware, and cannot repair.
- **B. Diagnosis + repair (chosen).** A pure diagnosis engine, a per-cause repair plan with real
  actions and progress, automatic input fallback, and a sound check.
- **C. Media health center.** B plus a pre-call check, device picker, level meter and persisted
  preferred devices. Larger, overlaps the deferred "call from my phone" work.

A cannot answer "why did it fail"; C is more than this issue needs. B is the smallest design that
actually helps the user.

## Diagnosis model

New pure module `src/features/calls/lib/mediaDiagnosis.ts`:

```ts
type MediaDiagnosisCause =
  | "ok"              // the probe succeeded
  | "insecure"        // page is not a secure context
  | "unsupported"     // no mediaDevices / getUserMedia
  | "blocked"         // the site permission is denied
  | "os-blocked"      // browser permission granted, OS/app privacy denies
  | "no-device"       // the OS exposes zero inputs of this kind
  | "device-missing"  // inputs exist, but the default one cannot be opened
  | "busy"            // another app/driver holds the device
  | "constraints"     // OverconstrainedError
  | "silent"          // the probe succeeded but the sound check heard nothing
  | "unknown";

interface MediaDiagnosis {
  device: MediaDevice;
  cause: MediaDiagnosisCause;
  permission: PermissionState | "unknown";
  secure: boolean;
  supported: boolean;
  inputs: number;              // audioinput or videoinput count
  enumerated: boolean;         // whether enumerateDevices answered
  labels: string[];            // only when permission is granted
  errorName?: string;
  errorMessage?: string;
  browser: BrowserFamily;      // chrome | brave | edge | firefox | safari | samsung | other
  os: OsFamily;                // windows | macos | linux | android | ios | other
  standalone: boolean;
  active: boolean;             // whether a getUserMedia probe ran
}
```

`MediaDiagnosis` also carries `permissionUnknown: boolean` (the Permissions API could not answer,
as on iOS Safari) and an optional `error?: unknown` for a failure already known from a publish.

`diagnoseMedia(device, deps, { active, error? })`:

- Passive (`active: false`, used on guide open and by the watcher): secure context → API →
  `permissions.query` → `enumerateDevices`. No prompt. `granted` + zero inputs is already a
  definite `no-device`; `denied` is `blocked`; `prompt` is not yet a cause. A known publish
  `error` is mapped on top of the passive data.
- Active (`active: true`, used by the repair button): the passive pass plus `getUserMedia`.
- Error mapping:
  - `NotAllowedError` with permission `granted` → `os-blocked`; with `denied`/`prompt` → `blocked`.
  - `NotAllowedError` with permission `unknown` → `blocked` + `permissionUnknown: true` (the UI
    shows both the system and browser paths, because the two layers are indistinguishable).
  - `NotFoundError` + `inputs === 0` → `no-device`; + `inputs > 0` → `device-missing`.
  - `NotReadableError` / `TrackStartError` → `busy`.
  - `OverconstrainedError` → `constraints`.
  - Anything else → `unknown`, never falsely `blocked`.
- Dependencies are injectable (getUserMedia, enumerateDevices, queryPermission, isSecureContext,
  UA/platform/touch/standalone) so the entire matrix is unit-testable.
- `detectAvailability()` becomes a thin mapping from `diagnoseMedia` to the existing coarse
  `MediaAvailability` (`ok | blocked | missing | busy | unsupported | silent | unknown`), so there
  is one source of truth and no second classifier.

### Where the precise diagnosis lives

- `CallMediaState` gains `diagnosis: { mic?: MediaDiagnosis; camera?: MediaDiagnosis }` and
  `preferred: { mic?: string; camera?: string }`.
- `detectAvailability` (and the room publish path) return the full diagnosis to the caller; the
  existing `CallStartError` carries it instead of only the coarse value.
- The guide opens with the stored diagnosis. If none exists (legacy path), it runs the passive
  pass and leaves the active probe for the button. The guide never prompts on open.
- The watcher writes the refreshed diagnosis, so an open guide updates without re-mounting.
- A publish failure in `roomConnection` builds a diagnosis from the error plus the passive pass
  before writing `media.*`; the guide then has a precise cause from the first frame.

`mediaGuidePlatform.ts` grows into browser/OS detection:

- Brave via `navigator.brave` first, then UA; Chrome, Edge, Firefox, Safari, Samsung Internet.
- OS: Windows, macOS, Linux, Android, iOS/iPadOS (touch points).
- Installed PWA via `display-mode: standalone`.
- Pure and injectable; the existing PWA install hook stays untouched.

## Repair model

New module `src/features/calls/lib/mediaRepair.ts`:

```ts
type MediaRepairStepId =
  | "permission"
  | "scan"
  | "wait-device"
  | "activate"
  | "publish"
  | "test-sound"
  | "done";

interface MediaRepairStep {
  id: MediaRepairStepId;
  state: "pending" | "active" | "done" | "failed";
}

type MediaRepairOutcome =
  | { kind: "fixed"; deviceId?: string; levelCheck: "heard" | "silent" | "unavailable" }
  | { kind: "failed"; diagnosis: MediaDiagnosis }
  | { kind: "cancelled" };

repairMedia(
  device,
  { mode: "interactive" | "background", signal?: AbortSignal },
  deps,
): Promise<MediaRepairOutcome>
```

The plan, chosen from the diagnosis:

1. **Permission.** `prompt` → `getUserMedia` opens the native prompt (interactive only).
   `blocked` → do not loop; show the exact site-settings path. `os-blocked` → show the OS privacy
   path. `blocked` + `permissionUnknown` → show both paths. Background mode stops here unless
   the permission is already `granted`.
2. **Scan.** `enumerateDevices()`; refresh the input count and labels.
3. **Wait for a device.** Only for `no-device` and only in interactive mode: listen to
   `devicechange` for up to 8 s while the guide shows "Connect it now" and a countdown. If a
   device appears, continue automatically. The listener and timer are removed on abort.
4. **Activate.** Interactive: try `getUserMedia({ audio: true })` (or video). If the default
   fails and inputs exist, try each `deviceId` in turn and keep the first that works. For a
   working alternate, remember it in the store as the preferred input. The exact `deviceId` is
   included in the outcome so a predial resume can probe that device instead of the default.
5. **Publish.** In-call: `room.switchActiveDevice(kind, deviceId)` when an alternate was chosen,
   then `setMicrophoneEnabled(true)` / `setCameraEnabled(true)`. A publish failure never hangs
   up and never rejects the room connection. Predial: write `ok` and store the preference; the
   room connection applies it before the first publish. `pendingCall` carries the working
   `deviceId`; `useStartCall` re-checks **that** device, and `enterOutgoingCall` preserves
   `media.preferred` instead of spreading defaults over it.
6. **Test the sound (mic only, interactive only).** In-call, analyse the **published LiveKit
   track** so the measurement is the same device the peer hears and no second capture is opened;
   predial, use the probe stream. Analyse RMS for ~3 s and show a live level bar. Silence is a
   distinct outcome: write `media.mic = "silent"` (never `ok`), keep the track and the call
   alive, and show "The microphone is open, but no sound is arriving" + the hardware-mute hint +
   "Continue anyway" / "Try again". If `AudioContext` cannot start (iOS after awaits), the
   level check is `unavailable`, not `silent`; the probe still succeeded and the UI says the
   sound could not be tested.
7. **Done.** Write `ok`, announce success, and resume the pending call or close after 2 s.

Every step reports `onStep` so the UI shows real progress. The engine never throws to the UI.
The watcher runs `mode: "background"`: passive diagnosis only, no prompt, no wait-device, no
sound check; when permission is already `granted` and an input exists it probes and publishes
(the existing auto-recovery). It writes the refreshed diagnosis so an open guide updates. It
does nothing for `silent` (no reliable background audio analysis).

Abort contract: closing the guide, unmounting the call, or ending the call aborts the run via
`AbortSignal`. Abort stops the probe tracks, removes the `devicechange` listener and timers,
closes the `AudioContext`, and drops every store write. A publish that was already in flight is
awaited but its UI result is ignored; the room teardown owns the track. The outcome is
`cancelled`, which the UI ignores.

A `console.info("[call-media]", diagnosis)` line is emitted for support; the user-facing panel
shows the same data in human language behind "See details".

## Surfaces

`CallMediaGuide` is still the one surface for predial and in-call. It becomes a small state
machine instead of a static list:

- **Open:** passive diagnosis runs immediately (no prompt) and the title/body/action reflect the
  precise cause. The panel does not wait for a button press to explain itself.
- **Running:** an ordered list of the plan's steps with spinner/check/error, `aria-live="polite"`,
  and the "Connect it now" countdown when waiting for a device.
- **Result:** success (green icon, "You are all set", auto-resume) or failure (cause, one action,
  platform steps, optional "See details" with permission, input count, error name, browser, OS).
- **Actions:** one primary button whose label is cause-specific ("Allow microphone", "Find
  microphone", "Try again", "I changed it, check again"); a secondary "Back to the call" or
  "Cancel" always exists; "Continue anyway" only for the silent outcome.
- **Focus and accessibility:** the heading receives focus on open; focus returns to the trigger
  or the matching media control; steps are an `<ol>`; the level bar has a text equivalent; motion
  respects `prefers-reduced-motion`.

`CallMediaNotice` keeps its persistent `role="alert"` and "Fix it" action. It uses improved
cause titles (`blocked` / `missing` / `busy` / `unsupported` / `silent`) and no longer implies
that a site permission is the only possible cause. `silent` shows "No sound is arriving from
your microphone" while the call stays alive.

`CallControls`, the floating window, the banner and the incoming listen-only path keep their
current behavior; the mic control gets a distinct "Microphone silent" warning state, and only
the cause titles change where they show one.

## Copy and guidance

Main copy avoids error names and tech jargon; the technical name lives only in "See details".
Per cause:

- **no-device:** "Your device has no microphone available." / "The browser permission is fine;
  Windows (or this device) is not giving the browser any microphone."
  Steps: tap the microphone's mute button if it has one; unplug/replug, avoid a hub; Windows
  Settings → System → Sound → Input; restart if it persists.
- **blocked:** "Your browser is blocking the microphone." Steps by browser (Brave/Chrome/Edge/
  Firefox/Safari) with the exact icon; "I changed it, check again".
- **os-blocked:** "Windows is blocking the microphone." Steps: Settings → Privacy → Microphone →
  allow desktop apps; restart the browser.
- **device-missing:** "The default microphone is not available." The engine tries the others.
- **busy:** "Another app is using the microphone." Close calls/recorders, then retry.
- **unsupported / insecure:** exact browser or HTTPS guidance.
- **silent:** "The microphone is open, but no sound is arriving." Tap the hardware mute, raise
  the input level, then retry or continue.

Recipes stay platform-specific (Android Chrome site/PWA, iOS Safari/PWA, Windows/macOS/Linux
desktop, generic) and add Brave/Chrome/Edge/Firefox distinctions. iOS installed-app wording
stays cautious until validated on a device.

## Integration

- `mediaAccess.ts`: add `diagnoseMedia`; keep `classifyMediaError` and `detectAvailability` as
  wrappers; keep `watchAvailability`. `MediaAvailability` gains `"silent"` and
  `isMediaFailure` includes it.
- `mediaRepair.ts`: new engine with `interactive`/`background` modes, `AbortSignal`, step events
  and the `fixed | failed | cancelled` outcome. `mediaRecovery.ts` keeps `publish`, toggle
  success/failure and the store writes. `retryMedia` becomes a thin wrapper over the background
  mode for the watcher.
- `callStore.ts`: `CallMediaState` gains `diagnosis` and `preferred`, reset on call teardown.
  `enterOutgoingCall` preserves `media.preferred` instead of spreading defaults over it; the
  diagnosis is cleared per attempt. `media.help` and `pendingCall` keep their shape.
- `PendingCall` gains `deviceId?: string`; `useVoiceCallStart` passes it and `useStartCall`
  re-checks that device (falling back to the default only if it disappeared).
- `roomConnection.ts`: before the first mic/camera publish, apply `preferred` with
  `switchActiveDevice` when set; a publish failure builds and stores a diagnosis; failures stay
  tolerated and never hang up.
- `useMediaRecoveryWatcher`: background diagnosis on focus/visibility; publishes only when the
  permission is already `granted`; never prompts; ignores `silent`.
- `useVoiceCallStart`, `useStartCall`, `callStartFeedback`, `callStartError`: the richer diagnosis
  is carried through the existing error path; the start/join flow otherwise stays the same.
- `CallMediaGuide`, `CallMediaNotice`, `mediaGuideSteps`, `mediaGuidePlatform`, `calls.css`:
  updated in place. No new dialog layer.

## Verification

- Unit: cause mapping for every branch (insecure, unsupported, denied, granted + 0 inputs,
  granted + NotAllowedError, unknown permission + NotAllowedError, NotFoundError, NotReadable,
  Overconstrained, unknown); browser/OS detection; repair plan per cause; device fallback order;
  wait-for-device; abort during wait, activate and sound check (streams stopped, timers removed,
  no late store writes); silent and unavailable level checks; predial resume probing the repaired
  device; `preferred` surviving `enterOutgoingCall`; store reset.
- Existing suites must stay green (`tsc -b`, full node test suite, `vite build`, Biome on changed
  files).
- Browser layout: the guide in its states at 375/768/1280, light/dark and the six accents; no
  overflow, 44 px targets, focus visible, reduced motion.
- Manual matrix (required before release): Windows Brave/Chrome/Edge/Firefox, Android Chrome,
  iOS Safari, installed PWA; permission prompt, denied, granted + no device, device busy,
  alternate device, tap-to-mute (silent), insecure context.
- Real-device flows cannot be simulated in CI; the owner validates on the two phones and the PC.

## Risks

- A hardware mute may either remove the OS endpoint (`no-device`) or keep it open but silent
  (`silent`); the design covers both when the repair flow runs, but a call that publishes
  successfully is not continuously monitored for silence in this iteration.
- The sound check can false-positive in a very quiet room; it is skippable, never blocks the
  call, and the user can continue with a persistent warning rather than a hang-up.
- `permissionUnknown` shows both the system and browser paths because the layers cannot be
  distinguished; the copy says so instead of guessing.
- iOS has no Permissions API; passive diagnosis cannot distinguish prompt from denied there.
- Device IDs rotate per origin/session; a stored preference is best-effort and re-validated.
- Automatic device fallback may surprise; it only runs when the default fails, and the chosen
  device is shown in the result.
- Brave may hide `navigator.brave` in some automation contexts; UA is the fallback.
