# Call media feedback and recovery — design

**Status:** approved · **Date:** 2026-12-10 · **Owner decisions:** listen-only on accept; store-backed media state with a single guide/recovery surface.

## Intent

Calls show almost no feedback when the microphone or camera cannot be used. In a real phone test with the browser fully blocking mic/camera, the caller saw one generic notice that disappeared after 4 s, far from the action. On the incoming side, accepting with a blocked mic showed that notice, kept ringing for the rest of the 15 s window, and logged the call as missed. Inside a call the app actively lies: if the mic fails to publish, the mic button still reads as enabled while nobody can hear the user.

The app must always tell the truth about local media, never lose an incoming call because of a blocked mic, and walk the user step by step to fix the problem: exact instructions for their browser/platform plus a Retry that re-checks and resumes.

## Goals

- One store-backed source of truth for local media availability, read by every call surface.
- Incoming calls join listen-only when the mic is unavailable.
- Feedback appears in the surface where the action happened, persists until resolved, and has one primary recovery action.
- A guided checklist per cause/platform, with a Retry that re-requests access, publishes the track, and resumes a predial call without extra taps.
- The same mechanism covers microphone and camera.
- All copy translated (English source keys + Spanish catalog).

## Non-goals

- Device picker (choose among multiple microphones).
- Signaling to the remote peer that the local mic is unavailable. v1: the peer hears silence; 1:1 calls already show a muted badge derived from audio level.
- Post-call diagnostics or analytics.
- Reworking the messages voice-recorder permission UI.
- Replacing the existing call `note` toast for non-media failures (busy, peer hung up).
- Detecting an unexpected mid-call device unplug. Only the initial publish and explicit toggles are covered.

## Media model

`callStore` gains:

```ts
type MediaAvailability = "ok" | "blocked" | "missing" | "busy" | "unsupported" | "unknown";

media: {
  mic: MediaAvailability;      // default "unknown"
  camera: MediaAvailability;   // default "unknown"
  help: { device: "mic" | "camera" } | null;
};

pendingCall:
  | { kind: "start"; chatId: string; type: CallType; memberIds?: string[] }
  | { kind: "join"; callId: string; chatId: string; type: CallType; title: string }
  | null;
```

- `isMicEnabled` / `isCameraEnabled` remain the publication truth. A failed publish sets them false.
- `media.*` explains why.
- Actions: `setMediaAvailability(device, value)`, `openMediaHelp(device)`, `closeMediaHelp()`, `setPendingCall(pending)`. `resetCallStore` resets media and pendingCall.

Gating rules:

- The notice renders only for an answered call and a definite failure (`blocked` / `missing` / `busy` / `unsupported`). `unknown` renders nothing.
- While an answered call is still resolving, controls show a pending "Connecting…" state instead of claiming the device is on.
- `media.*` becomes `ok` only after a successful publish, or after a successful probe when there is no room.
- `isMicEnabled` / `isCameraEnabled` are set false at answer/connect and true only after a successful publish.

## Detection

New module `src/features/calls/lib/mediaAccess.ts`:

- `classifyMediaError(error): Exclude<MediaAvailability, "ok" | "unknown">` — NotAllowedError / PermissionDeniedError / SecurityError → `blocked`; NotFoundError / DevicesNotFoundError / OverconstrainedError → `missing`; NotReadableError / TrackStartError / AbortError → `busy`; otherwise `missing` (never falsely `blocked`).
- `detectAvailability(device, deps?)`: no `navigator.mediaDevices.getUserMedia` → `unsupported`; Permissions API `denied` → `blocked` without prompting; otherwise probe with `getUserMedia`, stop the tracks, and map errors. A `granted` reading is only a hint; the probe is authoritative. Dependencies are injectable for tests.
- `watchAvailability(device, onChange)`: subscribe to `PermissionStatus` change where supported; no-op on iOS Safari.

Recovery engine `src/features/calls/lib/mediaRecovery.ts`:

- `retryMedia(device)`: probe, then publish into the live room when one exists (no gesture needed for a granted permission); write the result to the store; return the final availability.
- Publishing: mic via `localParticipant.setMicrophoneEnabled(true)`; camera via `setCameraEnabled(true)` plus the published track. Failures are classified and never throw to the caller.
- Re-check triggers: `visibilitychange → visible` and window `focus`, only while a definite failure is on screen. Returning from browser settings flips the state without extra taps.

Predial continuation: the failed start is stored in `pendingCall`; a successful recovery can resume it with the original chat/member selection. Recovery never auto-dials from a background check — only the explicit Retry/continue action dials.

## LiveKit connection

`startRoomConnection` (`lib/roomConnection.ts`):

1. Connect as today (receiving works without publishing).
2. Seed participants, then store `{ room, selfId }` before publishing so a retry can publish into the live room.
3. Attempt the mic publish (mic-first, Safari constraint), then the camera only when the mode is video or was promoted mid-call.
4. A publish rejection must not reject `connect()` or hang up. Record `isMicEnabled/camera = false` and the mapped cause; keep the room alive.
5. Preserve the per-attempt `disposed` / `ownsStore` guards after every await.

## Entry points

1. **Outgoing** (`useStartCall` + `useVoiceCallStart`): keep the L6 pre-check. On media failure do not dial; store `pendingCall`, write `media`, open the predial guide. Primary action: "Retry and call".
2. **Incoming** (`acceptIncomingCall`): remove the pre-check (a limited, conscious revisit of L6 for accept only: the call row already exists and must not be lost). Join runs, the phase becomes answered, and the room publishes what it can. A blocked mic means listen-only plus the in-call notice.
3. **Group join** (`JoinCallBanner`): keep the pre-check. On failure store `pendingCall` (`kind: "join"`), write `media`, open the predial guide; a successful recovery joins.
4. **In-call toggles** (`useActiveCallControls`): enable failures map to `media.*` and keep the device off. Disable failures keep the previous state and use the existing generic note — the UI never claims a device is muted while its track may still be live. Tapping a failed control opens the guide instead of toggling.

## Surfaces

- `CallMediaNotice` (new): compact, persistent, `role="alert"`. "No one can hear you · Microphone blocked" (or "They can't see you" for the camera) plus a primary "Fix it" action that opens the guide. Mounted in the active call modal and the floating window; the minimized banner and the floating window get a compact "No mic" chip that maximizes the call and opens the guide.
- `CallMediaGuide` (new, presentation-only):
  - Heading and one-line cause.
  - Numbered steps for the detected platform, with the exact label to tap emphasized.
  - A "Can't find it?" expander with the OS-level path and a generic fallback.
  - A live status line ("Permission: blocked" → "Permission: allowed").
  - Primary Retry (predial: "Retry and call") with a pending state; success shows "Done, they can hear you", announces it, then closes. In predial mode it resumes the pending call.
  - Secondary "Back to the call" (in-call) or "Cancel" (predial). Always a way back.
  - Auto-resolves when the status flips to `ok` while open; predial shows a "Call now" action instead of dialing on its own.
  - Mounting: a full-height panel inside `ActiveCallModal`, and a `Modal` (from `CallProvider`) when the flow is predial. A second top-layer dialog nested inside the call's native `<dialog>` is not safe.
- Steps matrix: `blocked` → platform recipe (Android Chrome site, Android installed PWA OS permissions, iOS Safari "aA" website settings, iOS PWA path validated on a device, desktop lock icon, generic fallback); `missing`, `busy`, `unsupported` → cause-specific content. Retry only where it can help. No deep-linking into browser settings (the web cannot).
- Platform detection: new pure module `mediaGuidePlatform.ts` with injectable UA/platform/standalone inputs (unit-testable). The PWA install hook is untouched.
- `CallControls`: pending and blocked states for mic and camera; tapping a blocked control opens the guide.

Focus and accessibility: the guide heading receives focus on open; focus returns to the triggering control on close. The notice is `role="alert"`; status and success are announced. Steps are an ordered list. Motion uses existing tokens and respects reduced motion.

## Verification

- Unit: error→availability mapping, denied-permission short-circuit, detect with fake media devices, platform detection, step content, store actions, `reportStartFailure`, room-connection publish tolerance.
- Manual matrix (required before release; permission-blocked browsers are impractical in CI): Android Chrome site + installed PWA, iOS Safari + installed PWA, desktop Chrome; outgoing/incoming/group; block then unblock with the guide open and mid-call; light/dark/accents and 375/768/1280 widths.

## Risks

- iOS has no Permissions API, so blocked vs prompt cannot be distinguished upfront; rely on the probe and retry-on-return.
- The iOS installed-PWA menu path must be validated on a real device before shipping that copy.
- Listen-only means the caller hears silence until the callee fixes the mic (accepted).
- Storing the room before the publishes finish changes the previous all-or-nothing write; the disposed/ownership guards must hold.
- L6 is revisited only on the accept path; outgoing and group joins keep the pre-check.

## Alternatives considered

- Reactive per-failure overlay: rejected — state is lost across surfaces and the in-call truth stays wrong.
- Preflight blocking gate: rejected — contradicts listen-only and does not fix an active call.
