# Chat Avatar Photo Viewer — Design

**Status:** Approved by the product owner on 2026-12-13.
**Scope:** Chat avatars in the main chat list, the community chat sidebar, the in-chat header, and group/community message senders.

## Intent

Tapping a chat's photo should feel like the photo lifts out of the avatar and grows, the way WhatsApp's profile-photo viewer does. A second tap fills the screen with the image. Closing reverses the motion back into the original avatar.

This is a presentation feature only. It does not change how avatars are stored, uploaded, signed, or pruned.

## Behavior

### Trigger surfaces

- Main chat list avatar (`ChatListItemSurface`).
- Community chat sidebar avatar (`CommunityChatListItem`).
- In-chat header avatar (`ChatHeader`), including direct, group, community and self chats when a photo exists.
- Sender avatar on group/community messages (`MessageBubble`, only when the avatar is shown).

An avatar with no photo (initials/gradient or the group placeholder icon) is not a viewer trigger.

### Three states

1. **Closed.** The avatar is in its normal position and size.
2. **Enlarged.** The photo is centered over the current view, on a dimmed and blurred scrim. It has a rounded rectangle shape, a small name label, and a visible close control. The image is bounded by roughly `min(78vw, 560px)` and `62dvh`.
3. **Full screen.** The same image is centered and contained within the whole viewport on an opaque dark background. The name label is hidden; a close control remains. Tapping the image again returns to **Enlarged**.

Closing from either open state (close button, `Esc`, mobile back gesture, scrim click) animates the image back to the trigger avatar and then closes the dialog. If the trigger is gone, the viewer closes with a fade from its current position.

### Interactions that must not regress

- In the main list, tapping the avatar opens the viewer; tapping the name, preview, timestamp, padding, or hover actions keeps its current behavior. Multi-select mode keeps the checkbox and never opens the viewer.
- Long-press and right-click on a list avatar still open the chat context menu. A consumed long-press does not also open the viewer.
- Swipe-to-archive/pin/mute still works and suppresses the click after a swipe.
- In the header, the whole header opens the expanded chat info **except** the photo, the options/menu button, search, call, and back. The header's name/subtitle button remains the keyboard path to the same info.
- If the chat options menu is open, a header click closes the menu without also opening chat info.
- Tapping a sender avatar opens the viewer without opening message actions or triggering swipe-to-reply.
- Clicking the scrim, pressing `Esc`, or using the browser back gesture closes the viewer instead of navigating away.

## Visual and motion design

- The enlarged photo grows from the exact source rectangle. The full-screen state grows from the enlarged rectangle and reverses on the way back.
- The corner shape morphs from the avatar circle into the enlarged rounded rectangle and then to square corners in full screen.
- The scrim fades in and out; the scrim is darker in full screen.
- Durations come from the existing motion tokens: opening is `--duration-slow`, closing is `--duration-base`, and state changes use `--duration-slow`, all with `--ease-out`.
- `prefers-reduced-motion: reduce` skips transforms and opens/closes instantly.
- The source avatar is hidden while the viewer is open so the growing photo never shows a duplicate underneath it.
- The viewer is a native `<dialog>` opened with `showModal()`. This provides the top layer, inert background, focus containment, `Esc`/back dismissal, and focus return to the trigger without a hand-written focus trap.

## Architecture

### Viewer

A shared `AvatarViewerProvider` mounts once in `ChatLayout` and renders an `AvatarViewerDialog` on demand. It exposes:

```ts
type AvatarViewerRequest = {
  src: string;
  name: string;
  source: HTMLElement;
};

type AvatarViewerContextValue = {
  open: (request: AvatarViewerRequest) => void;
};
```

The provider captures the source element, not a stale rectangle, so the close animation returns to the avatar's current position.

The dialog owns:

- Native dialog lifecycle and focus.
- The enlarged/full-screen state.
- Image decoding and the "photo unavailable" fallback.
- FLIP animation in both directions.
- Hiding and restoring the source element.
- Localized labels.

### FLIP geometry

A pure module computes the inverse transform and circle radius:

```ts
type Rect = { x: number; y: number; width: number; height: number };

function computeFlipTransform(from: Rect, to: Rect): string;
function circleRadius(rect: Rect): number;
```

The dialog applies the inverse transform to an image sized for the destination state, then animates to identity. The element's `transform-origin` is its center. The border radius is animated in pixels, derived from the destination layout size so the start/end reads as a true circle.

### Triggers

- `Avatar` gains an optional `viewerName`. If present and a signed URL is available, the avatar renders inside a real `<button>` with the localized label `View photo of {name}`. This is used for message sender avatars, where the avatar is standalone.
- `AvatarViewerOverlay` is an absolutely positioned transparent sibling button used where the visual avatar sits inside another control:
  - Main list row.
  - Community sidebar row.
  - Chat header identity.

The overlay is a sibling, never a nested button. It has its own accessible name, focus ring and a minimum 44 px hit area. It resolves the signed avatar URL lazily: it reads the already-cached query used by the visible avatar and only enables a request for that path if the user taps before the avatar has resolved.

### Header click

`ChatHeader` extracts an `openInfo` action. The header delegates clicks to it unless the event target is inside an interactive control (`button`, `a`, `input`, `select`, `textarea`, `[role="button"]`). The avatar overlay and the header controls are therefore excluded automatically. Self chats have no info destination and do nothing. When the chat options menu is open, the header click is ignored so the first click only dismisses the menu.

## Accessibility

- Dialog accessible name: `Photo of {name}`.
- Image control toggles between `View full screen` and `Exit full screen`.
- Close control: `Close photo`.
- Decorative source overlays have no extra announcement; the button label carries the meaning.
- Focus starts on the image control, stays inside the native modal, and returns to the trigger on close.
- The scrim is mouse/touch only and is not a tab stop; `Esc` and the close button provide keyboard dismissal.
- All new copy is translated in English and Spanish.
- The viewer respects `prefers-reduced-motion`.
- The overlay buttons keep a visible `:focus-visible` ring and do not overlap the options/menu or message action controls.

## Constraints

- No new dependencies.
- No database or storage changes.
- Theme-aware tokens only; no literal colors in new component styles. The backdrop uses a new token in the token layer.
- Must work at 375, 768, and 1280 CSS px, in light mode, `data-theme="dark"`, and the six accent themes.
- Images can be non-square (group avatars are not center-cropped) and can be animated GIFs.
- Personal avatars are stored at a 512 px maximum; full screen may soften them. This is an accepted limitation.

## Out of scope

- Avatars outside the four surfaces above (profiles, member lists, pickers, stories, settings).
- Download/share actions, pinch zoom, drag-to-pan, or rotation.
- Changing avatar upload, compression, or storage.
- Replacing the message media lightbox.

## Testing strategy

- Pure unit tests for the FLIP geometry.
- A mocked-browser suite that exercises:
  - Main list avatar → enlarged → full screen → enlarged → close.
  - Row body still opens the chat; multiselect has no viewer.
  - Long-press menu still opens on the avatar.
  - Header photo opens the viewer; header name and empty header space open info; search/call/menu/back keep their actions; self chat does nothing.
  - Sender avatar in a group opens the viewer.
  - Community sidebar avatar opens the viewer while the row still navigates.
  - Reduced motion opens/closes without running transforms.
  - 375/768/1280 layouts have no overflow and keep the close control reachable.
- Existing chat, chat-settings and community browser suites must still pass.
- `pnpm i18n:extract`, `pnpm exec biome check` on touched files, and `pnpm typecheck`.
