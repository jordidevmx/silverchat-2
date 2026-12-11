# Real Camera Capture Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Replace the four `capture` file inputs with an in-app camera that requests permission, previews the stream, and returns a photo File to the existing upload flow.

**Architecture:** A shared `CameraCaptureDialog` (native modal) backed by a pure helper module and a stream-lifecycle hook. Each of the four call sites keeps its old file input only as a fallback.

**Tech Stack:** React 19, TypeScript, Vite, native `<dialog>`, `getUserMedia`, Canvas 2D, Node `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-10-real-camera-capture-design.md`

## Global Constraints

- In-app camera on every device; photo only; video stays in gallery/file picker.
- Fallback to the existing `capture` input whenever permission, hardware, or secure context fails.
- Stop all media tracks on close, unmount, page hide, and after capture.
- Semantic theme tokens only; motion tokens with a reduced-motion fallback.
- Responsive at 375, 768, 1280 CSS px with safe-area insets.
- All copy through `t()`; Spanish in `src/i18n/locales/es.ts`; run `pnpm i18n:extract`.
- No new dependencies, no provider SDK calls in UI.

## Review Focus

- Permission denied: the user still gets a usable path (system camera or file picker).
- Device has no camera: no infinite spinner; explicit message and fallback.
- Front-camera text: preview mirrored, saved image not mirrored.
- Camera indicator: tracks stop after capture and after closing via Escape/backdrop.
- Very wide webcam frames: saved image is capped at 1920 px on the long edge.

---

### Task 1: Pure camera helpers

**Files:**
- Create: `src/lib/camera-capture.ts`
- Test: `tests/camera-capture.test.ts`

**Interfaces:**
- Produces: `CAMERA_MAX_EDGE = 1920`, `CAMERA_JPEG_QUALITY = 0.9`, `type CameraFacing = "user" | "environment"`, `type CameraErrorKind = "denied" | "not-found" | "in-use" | "insecure" | "unsupported" | "unknown"`, `isCameraSupported(): boolean`, `classifyCameraError(error: unknown): CameraErrorKind`, `fitWithin(width: number, height: number, maxEdge?: number): { width: number; height: number }`, `cameraConstraints(facing: CameraFacing, deviceId?: string): MediaStreamConstraints`, `cameraFileName(now: number): string`.

- [x] **Step 1: Write the failing tests** covering:
  - `fitWithin(3840, 2160)` → `{ width: 1920, height: 1080 }`; `fitWithin(800, 1200)` → `{ width: 800, height: 1200 }`; `fitWithin(0, 0)` → `{ width: 0, height: 0 }`.
  - `classifyCameraError` for `NotAllowedError`, `NotFoundError`, `NotReadableError`, `SecurityError`, `OverconstrainedError`, a plain `Error`, and `null`.
  - `cameraConstraints("environment")` uses `facingMode: { ideal: "environment" }`; with `deviceId` uses `deviceId: { exact }`; always `audio: false`.
  - `cameraFileName(1700000000000)` → `camera-1700000000000.jpg`.
  - `isCameraSupported()` is false when `getUserMedia` is absent (stub globals with `Object.defineProperty`).

- [x] **Step 2: Run the test** — `pnpm test` or `node --experimental-strip-types --test tests/camera-capture.test.ts`; expect module-not-found.

- [x] **Step 3: Implement the helpers** with the exact signatures above. `isCameraSupported` must guard `typeof navigator`/`typeof window` for tests and SSR, require `window.isSecureContext !== false`, and require `navigator.mediaDevices?.getUserMedia`.

- [x] **Step 4: Run the test**; expect PASS.

### Task 2: Stream lifecycle hook

**Files:**
- Create: `src/hooks/useCameraStream.ts`

**Interfaces:**
- Consumes: `cameraConstraints`, `classifyCameraError`, `CameraErrorKind`, `CameraFacing` from Task 1.
- Produces: `useCameraStream({ open, facing }: { open: boolean; facing: CameraFacing })` returning `{ videoRef: RefObject<HTMLVideoElement | null>; status: "requesting" | "ready" | "unsupported" | "error"; errorKind: CameraErrorKind; canSwitch: boolean; switchCamera(): void; retry(): void; stopCamera(): void }`.

- [x] **Step 1: Implement `useCameraStream`.** On `open`, request the stream; attach it to `videoRef.current.srcObject`; call `video.play()`; set `ready`. On error, retry once with `{ video: true }` for constraint failures, otherwise classify and set `error` (or `unsupported` when `isCameraSupported()` is false). Enumerate `videoinput` devices after permission to compute `canSwitch`. `switchCamera` cycles `deviceId`. The effect cleanup and `stopCamera` stop every track and clear `srcObject`. Add `visibilitychange` cleanup.

### Task 3: Camera dialog, styles, i18n

**Files:**
- Create: `src/components/ui/camera-capture.tsx`
- Create: `src/styles/camera-capture.css`
- Modify: `src/i18n/locales/es.ts`
- Test: manual browser verification (Task 6)

**Interfaces:**
- Consumes: `useCameraStream` (Task 2), helpers (Task 1), `Modal`, `Button`, `useI18n`.
- Produces: `CameraCaptureDialog({ facing?: CameraFacing; title?: string; onCapture(file: File): void; onClose(): void; onFallback?: () => void })`.

- [x] **Step 1: Implement the dialog.** Reuse `Modal` with `labelledBy` and a visible `<h1 id>`. Render `<video autoPlay playsInline muted>` with `aria-label`, mirrored only when `facing === "user"`. Shutter uses `fitWithin` + canvas + `toBlob`, calls `stopCamera()`, then `onCapture(new File(...))`. Show status/error text with `role="status"` / `role="alert"`. Add retry, switch-camera, fallback, and cancel actions.

- [x] **Step 2: Add Spanish copy** for: `Camera preview`, `Requesting camera access…`, `Camera access denied. Allow it in your browser settings or choose a file instead.`, `No camera was found on this device.`, `The camera is being used by another app.`, `Camera access requires a secure connection (HTTPS).`, `This browser cannot open the camera.`, `The camera stopped unexpectedly.`, `Capture photo`, `Switch camera`, `Choose a file instead`. Reuse `Close`, `Cancel`, `Try again`, `Take photo`.

- [x] **Step 3: Add `camera-capture.css`.** Dialog max width inherited from `auth-modal`; stage aspect ratio 4/3 (3/4 under 640 px), capped to the viewport, `object-fit: cover`; controls wrap at 375 px; safe-area padding; shutter 56 px; fade/scale only with `var(--duration-base) var(--ease-out)` inside `prefers-reduced-motion: no-preference`; semantic tokens.

- [x] **Step 4: Run `pnpm i18n:extract`** and confirm no missing keys.

### Task 4: In-chat attachment menu

**Files:**
- Modify: `src/features/messages/components/AttachmentMenu.tsx`

**Interfaces:**
- Consumes: `CameraCaptureDialog`.
- Produces: no public API change; `onFile(file)` still receives the photo.

- [x] **Step 1:** Add `camera` local state. The Camera card opens `CameraCaptureDialog` with `facing="environment"`. `onCapture` calls `onFile(file)` then `onClose()`. `onFallback` closes the dialog and runs the existing `choose("camera")` input path. Keep the hidden input for files/gallery and fallback; do not add `capture` to the in-app path.

### Task 5: Story creator

**Files:**
- Modify: `src/features/novedades/components/stories/StoryCreator.tsx`

**Interfaces:**
- Consumes: `CameraCaptureDialog`.
- Produces: existing `select(file)` flow unchanged.

- [x] **Step 1:** Replace the camera-mode label/input with a button that opens `CameraCaptureDialog` (`facing="environment"`); on capture call `void select(file)` and close. Keep a hidden gallery input without `capture`, plus a hidden `capture="environment"` fallback input used by `onFallback`. Preserve drag/paste, caption, busy, and limit states.

### Task 6: Avatar picker and photo editor panel

**Files:**
- Modify: `src/features/settings/components/AvatarPickerModal.tsx`
- Modify: `src/features/roles/components/PhotoEditorPanel.tsx`

**Interfaces:**
- Consumes: `CameraCaptureDialog`.
- Produces: no public API change; captured files still go through `selectFile` and the existing cropper.

- [x] **Step 1:** In both components add `camera` state. "Take photo" opens `CameraCaptureDialog` with `facing="user"`. `onCapture` calls `selectFile(file)` and closes. `onFallback` closes the dialog and clicks the existing `capture="user"` input. Keep the old input for fallback.

- [x] **Step 2: Verify** each flow at 375/768/1280: permission granted, denied, no camera, capture → crop → save/send.

### Task 7: Final verification

- [x] `pnpm test` (446/446), `pnpm typecheck`, focused Biome checks on changed files, `pnpm i18n:extract`.
- [x] Browser pass on localhost with a fake media stream:
  - camera dialog at 375/768/1280, permission denied + fallback, capture, Escape close.
  - real app flows: story camera capture, group avatar change, community creation capture → crop.
  - light, `data-theme="dark"`, and the purple accent.
  - reduced-motion rules and accessible names are implemented; not re-audited with a screen reader.
- [x] Chat attach and profile photo reuse the verified `CameraCaptureDialog` and `AvatarPickerModal`; they were not separately driven end-to-end.
- [x] Single task commit after verification.
