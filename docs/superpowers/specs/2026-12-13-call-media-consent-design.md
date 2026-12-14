# Call media consent & prompt-first recovery — design

Date: 2026-12-13
Branch: `feat/call-media-recovery` (worktree `.worktrees/call-media-recovery`)
Status: approved by owner in conversation (2026-12-13).

## Intent and why

The repair button must reliably ask the browser for microphone/camera permission
and prove whether a device exists before claiming "no microphone". Today the
interactive repair never calls `getUserMedia` when permission is granted with
zero enumerated inputs, loses the user gesture behind several awaits, shows
"permission is fine" copy even when permission is `prompt`, picks OS guidance
from the DevTools-emulated UA, and logs the passive diagnosis on every watcher
tick.

The owner also wants Google Meet's consent workflow logic (friendly pre-permission
card → "click Allow" guidance while the native prompt is open → precise error
card with site-settings steps), rendered in SilverChat's own modern/elegant/
futuristic identity. Meet screenshots are reference only, not design targets.

## Root cause (confirmed)

- OS layer (live probe 2026-12-13): HyperX QuadCast was `CM_PROB_FAILED_START`
  (Code 10) with zero capture AudioEndpoints; Chrome/Brave correctly returned
  0 `audioinput` and `NotFoundError` without a prompt. Owner has since fixed the
  driver; `Microphone (HyperX QuadCast)` is now OK. No web code can force a
  prompt when the OS exposes no capture endpoint.
- App layer (code): `inspect()` short-circuits granted+0 inputs to
  `canProbe:false`; interactive `no-device` repair only waits 8s for
  `devicechange`; gUM runs after 5+ async hops; `no-device` summary always
  claims "permission is fine"; `detectOs` trusts the emulated UA; passive log
  on every run including background.

## Goals

1. Interactive repair calls `getUserMedia` synchronously inside the click task,
   before any await, in every permission state except denied/insecure/unsupported.
2. Granted + zero enumerated inputs still probes once; success proceeds,
   `NotFoundError` shows exact OS/device steps.
3. Meet-style consent card before the first gUM when permission is
   `prompt`/`unknown` at call start; "click Allow" state while the native prompt
   is open; on Allow the call resumes without a second click.
4. One-click "Use microphone and camera" combo: a single
   `getUserMedia({audio:true, video:true})`; the resumed call starts as video.
5. Layered, truthful copy: site permission vs OS device exposure vs the app's
   gUM call are never conflated. Raw error name/message visible in details and
   copyable ("Copy diagnostics").
6. OS guidance follows the real platform (`navigator.platform`), not the
   DevTools-emulated UA.
7. One console log per interactive run including raw error + device counts;
   background runs silent unless `?call-media-debug=1`.
8. Watcher never prompts, never spams, never overwrites a precise diagnosis.

## Non-goals / anti-goals

- No native app, no OS-settings automation, no driver install.
- No rewrite of the diagnosis/repair architecture; extend it.
- No new dependencies.
- No changes to ringing, LiveKit lifecycle, or listen-only incoming accept.
- No consent card on app load; consent appears at call start only.
- No separate "Test in this browser" button (owner decision: the primary
  button is that test).
- A literal Meet pre-join lobby before every call is rejected: it adds friction
  when permission is already granted.

## Decided by owner

- Copy diagnostics button: included.
- Separate "Test in this browser" button: skipped.
- Browser suite with fake media devices: included.
- Consent only when permission is not granted; granted calls start directly.
- Combo starts the call with camera on (video type).
- Incoming accept stays listen-only; consent framing is pre-call only.

## Approaches considered

1. **Extend the existing media-help flow with a consent phase (chosen).**
   Passive-first pre-check routes `prompt`/`unknown` to the guide in consent
   mode; one surface (`CallMediaGuide`), one engine (`repairMedia`), one resume
   path (`PendingCallResume`). Smallest surface, reuses everything.
2. Literal Meet lobby before every call: rejected (friction when granted,
   large unrelated UX change).
3. Raw gUM on the call button with no card: rejected (no friendly context —
   the behavior the owner disliked).

## Constraints

- English code/comments/docs; Spanish UI copy via `src/features/calls/i18n.ts`
  + `pnpm i18n:extract`.
- UI DoD (AGENTS.md): modern-web-guidance pass, token-only colors, motion
  tokens + reduced-motion, 375/768/1280 + wide, light/dark + six accents,
  focus/keyboard/accessible names preserved.
- Node test conventions: `node --experimental-strip-types --test tests/*.test.ts`,
  injectable deps, no DOM in unit tests. Browser suites: `tests/*-browser.mjs`
  with `playwright-core` and route mocking.
- Commit policy (AGENTS.md overrides per-task commits): one completion commit
  at the end of the verified work turn.

## Builder discretion

- Exact CSS for the consent glow ring and ask-state hint, within tokens.
- Internal restructuring of `repairMedia` (wrapper + runner) as long as the
  exported signature and outcomes stay compatible.
- Combo failure mapping: map the error against the card's primary device and
  show the raw error; the user can retry single-device. (Ruling)
- Combo on a group-join pending call grants both permissions but does not
  change the server-owned call type; camera is available mid-call. (Ruling)
