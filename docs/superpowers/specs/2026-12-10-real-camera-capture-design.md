# Real camera capture — design

## Intent

Every "take photo" control currently opens a hidden `<input type="file" capture="…">`.
Mobile browsers launch the system camera, but desktop browsers ignore `capture` and
only show a file picker. The product wants an in-app camera that requests permission,
shows a live preview, and uses the captured photo in the existing upload flow.

## Scope

Shared camera dialog used by:

- In-chat attachment menu (`AttachmentMenu`).
- Story creator camera mode (`StoryCreator`).
- Profile photo and existing group/community/channel photo (`AvatarPickerModal`).
- New group/community/channel photo (`PhotoEditorPanel`).

In scope: permission request, live preview, still capture, camera switching, error
states, fallback to the system picker, i18n, accessibility, responsive layout.

Non-goals: in-app video recording. Video stays available through the gallery/file
picker.

## Behaviour

1. If `navigator.mediaDevices.getUserMedia` is missing or the context is not secure,
   show an explanation and offer the file picker.
2. Request `getUserMedia({ video: { facingMode: { ideal }, width/height ideal }, audio: false })`.
   Retry with `{ video: true }` on `OverconstrainedError`.
3. Show a muted, inline, autoplaying preview. Enable the shutter only when the stream
   is playing.
4. Capture the current frame to a canvas, capped at 1920 px on the long edge, encode
   JPEG at quality 0.9, and create `camera-<timestamp>.jpg`.
5. Stop every track when the dialog closes, the component unmounts, the page becomes
   hidden, or after capture.
6. Permission denied shows a clear message; "Choose a file instead" remains available
   in every state. On mobile that fallback uses the previous `capture` input; on desktop
   it opens the file picker.
7. Front camera preview is mirrored; the captured file is not mirrored.
8. "Switch camera" appears only when more than one video input is available.
9. The dialog is a native modal, reusing the existing `Modal` primitive for focus,
   Escape, and focus return.

## Architecture

- `src/lib/camera-capture.ts`: pure helpers — support detection, error classification,
  dimension fitting, constraints, file naming.
- `src/hooks/useCameraStream.ts`: stream lifecycle and camera switching.
- `src/components/ui/camera-capture.tsx`: dialog UI.
- `src/styles/camera-capture.css`: stage layout, safe areas, tokenized transitions.
- Integration only adds local state and a callback at each of the four call sites.

## Constraints

- Theme-aware semantic tokens only; no literal colours.
- Motion tokens and `prefers-reduced-motion` fallback.
- Responsive at 375, 768, and 1280 CSS px, with safe-area insets.
- Every string through `t()` with Spanish copy in `src/i18n/locales/es.ts`.
- No new dependencies.
- No provider SDK calls in UI.
