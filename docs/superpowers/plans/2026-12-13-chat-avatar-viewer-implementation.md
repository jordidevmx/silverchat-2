# Chat Avatar Photo Viewer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tapping any chat photo lifts it into a centered enlarged viewer and a second tap takes it full screen, with the reverse zoom on close, from the chat list, community sidebar, chat header and group/community message avatars.

**Architecture:** A native `<dialog>` mounted by one provider in `ChatLayout` renders the photo. The dialog animates the image with a measured FLIP (Web Animations API) from the source avatar rectangle to the enlarged state and then to full screen, reversing on close. Source avatars stay outside other controls by using real sibling buttons (overlays where the visual sits inside a row link/button). Header clicks delegate to the existing info action except interactive controls and the photo overlay.

**Tech Stack:** React 19, TypeScript, TanStack Router, native `<dialog>`, Web Animations API, `node:test`, `playwright-core`, Vite.

**Spec:** `docs/superpowers/specs/2026-12-13-chat-avatar-viewer-design.md`

## Global Constraints

- No new dependencies.
- No DB, migration or storage changes.
- Use only semantic theme tokens in new component styles. Add the backdrop colors in `src/styles/globals.css` (`:root`) and reference them; never put literal hex/rgb/hsl values in the new component styles.
- Motion uses `--duration-fast|base|slow|slower` and `--ease-out|ease-in-out`; honor `prefers-reduced-motion: reduce` with an instant fallback.
- Every new user-facing string goes through `t()`/`say()` and gets Spanish copy in `src/i18n/locales/es.ts`; run `pnpm i18n:extract`.
- Preserve `.chat-row-main` and `button.conversation-identity` selectors used by existing suites.
- Verify at 375, 768 and 1280 CSS px, light, `data-theme="dark"`, and the six accent themes.
- One work-turn commit at the end (project Git policy), not a micro-commit per task.

## Review Focus

- Source avatar removed or moved while the viewer is open: closing must not throw and must not leave focus stranded.
- Long-press/right-click on a list avatar: the chat menu opens and the viewer does not.
- Swipe and multiselect: no accidental viewer, no broken row navigation.
- Non-square, large, animated GIF, or failed avatar images: no layout explosion, no broken viewer.
- Header controls (search, call, menu, back) and the open options menu: never trigger chat info.
- Keyboard and focus: tab order, accessible names, focus return to the exact trigger, 44 px hit targets.
- Reduced motion and 375 px height/width: no animation, no clipped close control, no horizontal overflow.

---

### Task 1: FLIP geometry helper

**Files:**
- Create: `src/lib/avatar-viewer-flip.ts`
- Test: `tests/avatar-viewer-flip.test.ts`

**Interfaces:**
- Produces: `type AvatarViewerRect = { x: number; y: number; width: number; height: number }`, `computeFlipTransform(from: AvatarViewerRect, to: AvatarViewerRect): string`, `circleRadius(rect: AvatarViewerRect): number`.

- [ ] **Step 1: Write the failing test**

Create `tests/avatar-viewer-flip.test.ts` with `node:test` and `assert/strict`:

```ts
import assert from "node:assert/strict";
import test from "node:test";
import { circleRadius, computeFlipTransform } from "../src/lib/avatar-viewer-flip.ts";

test("maps the source avatar rectangle onto the centered enlarged rectangle", () => {
  assert.equal(
    computeFlipTransform(
      { x: 0, y: 0, width: 48, height: 48 },
      { x: 150, y: 50, width: 500, height: 500 },
    ),
    "translate(-376px, -276px) scale(0.096, 0.096)",
  );
});

test("identical rectangles produce the identity transform", () => {
  assert.equal(
    computeFlipTransform({ x: 10, y: 20, width: 40, height: 40 }, { x: 10, y: 20, width: 40, height: 40 }),
    "translate(0px, 0px) scale(1, 1)",
  );
});

test("non-uniform scales preserve the source and destination centers", () => {
  assert.equal(
    computeFlipTransform(
      { x: 0, y: 0, width: 100, height: 40 },
      { x: 100, y: 200, width: 200, height: 160 },
    ),
    "translate(-150px, -240px) scale(0.5, 0.25)",
  );
});

test("circleRadius is half the shorter side and never negative", () => {
  assert.equal(circleRadius({ x: 0, y: 0, width: 40, height: 60 }), 20);
  assert.equal(circleRadius({ x: 0, y: 0, width: 0, height: 0 }), 0);
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `node --experimental-strip-types --test tests/avatar-viewer-flip.test.ts`
Expected: FAIL because `src/lib/avatar-viewer-flip.ts` cannot be resolved.

- [ ] **Step 3: Implement the helper**

Create `src/lib/avatar-viewer-flip.ts`. Round each value to four decimals and trim trailing zeros so the output is stable. Centers are `x + width / 2` and `y + height / 2`; the translation is `sourceCenter - targetCenter`; the scale is `sourceSize / targetSize` (fall back to `1` when the target side is zero).

- [ ] **Step 4: Run it to verify it passes**

Run: `node --experimental-strip-types --test tests/avatar-viewer-flip.test.ts`
Expected: PASS (4 tests).

---

### Task 2: Viewer, provider and list trigger

**Files:**
- Create: `src/features/settings/components/avatar-viewer.tsx`
- Create: `src/styles/avatar-viewer.css`
- Modify: `src/styles/globals.css` (new photo-viewer scrim tokens in `:root`)
- Modify: `src/features/chats/components/ChatLayout.tsx` (mount provider)
- Modify: `src/features/chats/components/ChatListItemSurface.tsx` (avatar overlay + shared gesture hook)
- Modify: `src/features/chats/components/ChatListItem.tsx` (pass the resolved avatar path/name)
- Modify: `src/styles/chats.css` (overlay geometry/focus)
- Modify: `src/i18n/locales/es.ts` (viewer copy)
- Test: `tests/avatar-viewer-browser.mjs` (first slice)

**Interfaces:**
- Produces: `AvatarViewerProvider({ children })`, `useAvatarViewer(): { open(request: { src: string; name: string; source: HTMLElement }): void } | null`, `AvatarViewerOverlay({ profile, name, sourceRef, className, consumedRef?, interaction? })`, `Avatar` gains `viewerName?: string` (used in Task 4).
- Consumes: `computeFlipTransform` and `circleRadius` from Task 1.

- [ ] **Step 1: Write the first browser test slice**

Create `tests/avatar-viewer-browser.mjs` with the existing mock pattern:
- Mock `/api/auth/**` and `https://supabase.test/**`.
- One direct chat with an avatar (`avatars/sofia.svg`), one group with an avatar, one group without.
- Return an SVG for `/storage/v1/object/sign/avatars/**`.
- Log in, open `/chats`, and wait for `.chat-row-main`.

Test `main list avatar opens the enlarged viewer, full screen, then closes`:
1. Click `.chat-list-item[data-chat-id="<direct id>"] .chat-avatar-view-overlay`.
2. Wait for `dialog.avatar-viewer[open]`.
3. Assert `[data-stage="1"]` and that the image button is centered within 2 px.
4. Assert the row avatar is hidden (`visibility: hidden`).
5. Click `.avatar-viewer-image`; assert `[data-stage="2"]` and that the image button width/height is within 1 px of `min(innerWidth, innerHeight)`.
6. Click `.avatar-viewer-image`; assert `[data-stage="1"]`.
7. Press `Escape`; assert the dialog is gone and focus is back on the overlay button.
8. Assert the URL is still `/chats` (the row did not navigate).

Test `row body still opens the chat and multiselect has no viewer`:
1. Click the row's `.chat-row-main` away from the avatar; assert the conversation page or active row.
2. Enter selection mode with the row context menu / `Select`; assert the avatar overlay is absent.

Test `long-press on the avatar opens the chat menu`:
1. Use `pointerdown`, wait >500 ms, assert `.chat-menu-surface` or the menu label, then `pointerup`; assert no viewer.

Run: `$env:TEST_BASE_URL="http://127.0.0.1:5176"; node tests/avatar-viewer-browser.mjs`
Expected: FAIL — no `.chat-avatar-view-overlay` and no `dialog.avatar-viewer`.

- [ ] **Step 2: Add the token layer**

In `src/styles/globals.css` `:root`, add `--photo-viewer-scrim: oklch(0.08 0.01 255 / 0.74);` and `--photo-viewer-solid: oklch(0.06 0.01 255);`. Do not hardcode colors in `avatar-viewer.css`.

- [ ] **Step 3: Implement the viewer and provider**

Create `src/features/settings/components/avatar-viewer.tsx`:
- `AvatarViewerProvider` holds the request state and renders `AvatarViewerDialog` when set.
- `AvatarViewerDialog` is a native `<dialog>` with `showModal()` in a layout effect, an `onCancel` that prevents default and runs the closing animation, and a scrim `<div aria-hidden="true">` that closes on click.
- Markup: toolbar (name, close button) + centered image `<button className="avatar-viewer-image" autoFocus>` containing `<img>`.
- `data-stage` on the dialog and `data-ready` when the image has decoded.
- On open: measure the source element, measure the stage-1 image button, hide the source (`visibility: hidden`), and animate the image from `computeFlipTransform(sourceRect, targetRect)` + a circular `borderRadius` to identity + the CSS stage-1 radius. Animate the scrim opacity from 0 to 1. Use `el.animate([...], { duration, easing, fill: "both" })` and cancel the animation on finish.
- On stage toggle: record the current rect/radius, set the stage, measure the new rect in a layout effect, apply the inverse transform and animate to identity. Use `--duration-slow`/`--ease-out`.
- On close: if reduced motion or the source is disconnected, restore the source, `dialog.close()`, and `onClose()`. Otherwise animate from the current rect to the current source rect with the border radius ending at `circleRadius(layoutRect)`, fade the scrim, then close and restore focus.
- `useAvatarViewer()` returns `null` outside the provider.
- `AvatarViewerOverlay`: absolute transparent sibling `<button>` with `aria-label={t("View photo of {name}", { name })}`, `data-slot="avatar-viewer-overlay"`, focus ring styling, and a lazy URL query. It renders nothing when the provider is absent or there is no avatar path. It checks `consumedRef` before opening and resets it when consumed.

- [ ] **Step 4: Style the viewer**

Create `src/styles/avatar-viewer.css` inside `@layer components`:
- Full-viewport dialog reset (`inset: 0`, `100vw`, `100dvh`, no margin/padding/border, transparent background, `overscroll-behavior: contain`).
- Scrim: absolute inset 0, `background: var(--photo-viewer-scrim)`, `backdrop-filter: blur(10px)`, `transition: background-color var(--duration-slow) var(--ease-out)`; stage 2 uses `var(--photo-viewer-solid)`.
- Stage: absolute inset, grid place-items center, safe-area-aware padding.
- Image button: fit-content, rounded `var(--radius-2xl)`, `cursor: zoom-in`, `max-width: min(78vw, 560px)`, `max-height: 62dvh`, `overflow: hidden`, `box-shadow: var(--shadow-silver)`, focus ring.
- Image: block, `max-width`/`max-height` inherit, `object-fit: contain`, `opacity: 0` until `data-ready`.
- Stage 2: zero padding, `max-width: 100vw`, `max-height: 100dvh`, square corners, `cursor: zoom-out`; hide the name label.
- Toolbar: absolute, safe-area top, flex end; name pill uses `color-mix(in oklab, var(--card) 80%, transparent)` + `var(--card-foreground)`; close button uses the same tokens and a visible `aria-label`.
- Overlay button: `position: absolute`, exact list geometry (`left: var(--chat-row-pad-x, 12px)`, `top: 50%`, 48 px circle, `translateY(-50%)`, transparent) and a `::after` 44 px hit-area expansion; focus-visible ring.
- `@media (prefers-reduced-motion: reduce)` disables the new transitions.
- Import the sheet from `avatar-viewer.tsx`.

- [ ] **Step 5: Mount the provider and add the list trigger**

- Mount `<AvatarViewerProvider>` inside `ChatLayout` around `.app-shell` content so list, header, sidebar and messages share it.
- In `ChatListItemSurface`, extract the existing long-press/right-click logic into a `useRowMenuGesture` hook returning `{ consumedRef, handlers }`; attach the handlers to both `.chat-row-main` and the new overlay. Keep `activate` checking `consumedRef`.
- Render `<AvatarViewerOverlay profile={{ id: chat.otherUserId ?? chat.id, avatar_url: chat.avatarUrl }} name={chat.displayName} sourceRef={avatarRef} consumedRef={consumedRef} interaction={handlers} className="chat-avatar-view-overlay" />` inside `.chat-row` after the row button, only when `!selecting && chat.avatarUrl`.
- Add `avatarRef` to the existing `.chat-avatar` span.
- Add a CSS variable for the row horizontal padding and its 699 px override in `chats.css`.

- [ ] **Step 6: Add copy**

Add to `src/i18n/locales/es.ts`:

```ts
"View photo of {name}": "Ver foto de {name}",
"Photo of {name}": "Foto de {name}",
"Close photo": "Cerrar foto",
"View full screen": "Ver en pantalla completa",
"Exit full screen": "Salir de pantalla completa",
"Photo unavailable": "Foto no disponible",
```

- [ ] **Step 7: Run the slice and fix until green**

Start Vite in a separate terminal/background command:

```powershell
$env:VITE_SUPABASE_URL="https://supabase.test"
$env:VITE_SUPABASE_PUBLISHABLE_KEY="test-anon"
$env:VITE_TURNSTILE_SITE_KEY="1x00000000000000000000AA"
pnpm dev --host 127.0.0.1 --port 5176
```

Run: `$env:TEST_BASE_URL="http://127.0.0.1:5176"; node tests/avatar-viewer-browser.mjs`
Expected: PASS for the Task 2 tests.

- [ ] **Step 8: Run the existing chat suite**

Run: `$env:UI_BASE_URL="http://127.0.0.1:5176"; node tests/chats-browser.mjs`
Expected: PASS unchanged. If a selector changed, restore `.chat-row-main` behavior rather than rewriting the suite.

---

### Task 3: Whole header click and header photo

**Files:**
- Modify: `src/features/messages/components/ChatHeader.tsx`
- Modify: `src/styles/messages.css`
- Modify: `src/styles/chats.css` or the new viewer sheet (header overlay geometry)
- Test: `tests/avatar-viewer-browser.mjs` (header cases)

**Interfaces:**
- Consumes: `AvatarViewerOverlay` from Task 2.
- Produces: `openInfo` behavior shared by the copy button and the header background.

- [ ] **Step 1: Add failing header tests**

Add tests:
1. `header photo opens the viewer, name opens info`: open a direct chat with an avatar; click `.conversation-avatar-view-overlay`; assert the viewer. Close. Click `button.conversation-identity`; assert the contact modal (`dialog` with contact info) or the direct-chat contact surface.
2. `header empty space opens info`: click `.conversation-header` at a safe empty coordinate (e.g., 70% width, 50% height, away from the actions); assert the same info surface.
3. `header controls are excluded`: click search, call and options; assert info did not open; clicking options opens `.chat-menu-surface`.
4. `open options menu consumes the header click`: open the options menu, click header empty space; assert the menu closes and info does not open.
5. `self chat header does nothing`: open the self chat and click empty header space; assert no info surface.
6. `group and community headers open their info`: click empty header space and assert navigation to `/chats/<id>/info` or `/communities/<id>/info`.

Run: `$env:TEST_BASE_URL="http://127.0.0.1:5176"; node tests/avatar-viewer-browser.mjs`
Expected: FAIL for the new header tests.

- [ ] **Step 2: Implement the header click delegation**

In `ChatHeader`:
- Extract `openInfo` from the existing identity button click.
- Add `handleHeaderClick(e)` that returns when the target is inside `button, a, input, select, textarea, [role="button"]`, when `chat.type === "self"`, or when `ui.chatId === chat.id && ui.modal?.kind === "menu"`; otherwise calls `openInfo`.
- Pass `onClick={handleHeaderClick}` and `data-clickable={chat.type !== "self" ? "true" : undefined}` to `ConversationHeaderSurface`.
- Keep the existing `button.conversation-identity` markup and click behavior. Add a `span` with `ref` around the header `Avatar` and render `AvatarViewerOverlay` as a sibling of the identity button inside a new `.conversation-identity-shell` wrapper, only when the avatar path exists.
- Keep the group placeholder non-interactive and inside the identity button.

- [ ] **Step 3: Style the header shell and overlay**

In `messages.css`:
- `.conversation-identity-shell { display: flex; align-items: center; gap: 12px; min-width: 0; }`
- Move the avatar sizing selectors from `.conversation-identity .avatar` to `.conversation-identity-shell .avatar`, including the 699 px override.
- Apply blocked opacity to `.conversation-identity-shell`.
- `.conversation-header[data-clickable="true"] { cursor: pointer; }`.
- Header overlay geometry: left 0 within the shell, 40 px (36 px below 699 px), 44 px hit area, circular focus ring.

- [ ] **Step 4: Run the header tests and the existing header-dependent suites**

Run: `$env:TEST_BASE_URL="http://127.0.0.1:5176"; node tests/avatar-viewer-browser.mjs`
Expected: PASS.

Run: `$env:UI_BASE_URL="http://127.0.0.1:5176"; node tests/chat-settings-browser.mjs`
Expected: PASS; `button.conversation-identity` still opens the info surfaces.

---

### Task 4: Message sender and community sidebar triggers

**Files:**
- Modify: `src/features/settings/components/shared.tsx` (`Avatar` `viewerName`)
- Modify: `src/features/messages/components/MessageBubble.tsx`
- Modify: `src/features/communities/components/CommunityChatListItem.tsx`
- Modify: `src/styles/messages.css`, `src/styles/communities.css`, `src/styles/avatar-viewer.css`
- Test: `tests/avatar-viewer-browser.mjs` (sender + community cases)

**Interfaces:**
- Consumes: `useAvatarViewer()` and `AvatarViewerOverlay`.
- Produces: `Avatar` optional `viewerName?: string`, `className?: string`.

- [ ] **Step 1: Add failing sender and community tests**

- `sender avatar opens the viewer without message actions`: open a group chat with an incoming message from a sender with a photo; click the message avatar (`[data-slot="avatar"]` inside `.message-row`); assert the viewer dialog. Close; assert the message action menu did not open.
- `community sidebar avatar opens the viewer and the row still navigates`: open a community; click the community sidebar avatar overlay; assert the viewer; close; click the row text; assert the community chat route.

Run: `$env:TEST_BASE_URL="http://127.0.0.1:5176"; node tests/avatar-viewer-browser.mjs`
Expected: FAIL for these two tests.

- [ ] **Step 2: Add `viewerName` to `Avatar`**

- Extend the adapter props with `viewerName?: string` and `className?: string`.
- When `viewerName`, the signed URL is available, and `useAvatarViewer()` returns a context, render a `<button type="button" className={cn("avatar-view-trigger", className)} aria-label={t("View photo of {name}", { name: viewerName })}>` around the existing primitive.
- The button is `display: inline-grid`, no padding/border/background, circular focus ring, `cursor: zoom-in`, and a 44 px `::after` hit area.
- If the URL is unavailable or there is no provider, render the existing non-interactive primitive.

- [ ] **Step 3: Use it in `MessageBubble`**

Replace the sender `<Avatar>` with `viewerName={message.sender?.display_name ?? say("Member", "Miembro")}`. The trigger must not be rendered when `showAvatar` is false.

- [ ] **Step 4: Add the community sidebar overlay**

In `CommunityChatListItem`, wrap the existing `NavLink` in `<div className="community-chat-row-shell">`, wrap the `avatar` node in a `span` with `ref`, and render `AvatarViewerOverlay` as a sibling of the link when `chat.avatar_url` exists. Add `.community-chat-row-shell { position: relative; }` and overlay geometry matching the 38 px avatar at `left: 20px`, with a 44 px hit area. Keep the fallback message icon non-interactive.

- [ ] **Step 5: Run the new tests and the affected suites**

Run: `$env:TEST_BASE_URL="http://127.0.0.1:5176"; node tests/avatar-viewer-browser.mjs`
Expected: PASS.

Run: `$env:TEST_ORIGIN="http://127.0.0.1:5176"; node tests/communities-browser.mjs`
Run: `$env:UI_BASE_URL="http://127.0.0.1:5176"; node tests/messages-browser.mjs`
Expected: PASS.

---

### Task 5: Motion, responsive and final verification

**Files:**
- Test: `tests/avatar-viewer-browser.mjs`
- Possibly adjust only the files above; no new functional surface.

- [ ] **Step 1: Add reduced-motion and viewport tests**

- With `page.emulateMedia({ reducedMotion: "reduce" })`, open the viewer and assert no `document.getAnimations()` are running for the image, and the dialog opens/closes immediately.
- At 375 px width, assert the viewer image fits within the viewport, the close button is inside the viewport and has a 44 px hit target, and there is no horizontal overflow.
- At 768 and 1280 px, assert the stage-1 image is centered and bounded.

Run: `$env:TEST_BASE_URL="http://127.0.0.1:5176"; node tests/avatar-viewer-browser.mjs`
Expected: PASS.

- [ ] **Step 2: Run the focused project checks**

```powershell
pnpm test
pnpm i18n:extract
pnpm exec biome check tests/avatar-viewer-browser.mjs tests/avatar-viewer-flip.test.ts src/lib/avatar-viewer-flip.ts src/features/settings/components/avatar-viewer.tsx src/features/settings/components/shared.tsx src/features/chats/components/ChatLayout.tsx src/features/chats/components/ChatListItemSurface.tsx src/features/chats/components/ChatListItem.tsx src/features/messages/components/ChatHeader.tsx src/features/messages/components/MessageBubble.tsx src/features/communities/components/CommunityChatListItem.tsx src/i18n/locales/es.ts src/styles/avatar-viewer.css src/styles/globals.css src/styles/chats.css src/styles/messages.css src/styles/communities.css
pnpm typecheck
```

Expected: all pass. `i18n:extract` may update the catalog; review and include only the new keys.

- [ ] **Step 3: Visual verification**

Run the app at 375, 768 and 1280 px; exercise the list, header, sender and community surfaces in light mode, `data-theme="dark"`, and the six accents (blue, purple, red, orange, yellow, green). Verify no clipping, no horizontal scroll, readable name pill/close button, and the zoom animation in both directions. Verify keyboard: open with `Enter`, toggle with `Enter`, close with `Escape`, focus returns to the trigger.

- [ ] **Step 4: Final commit**

After all checks pass, stage only the files in this plan and commit with an English message:

```powershell
git add docs/superpowers/specs/2026-12-13-chat-avatar-viewer-design.md docs/superpowers/plans/2026-12-13-chat-avatar-viewer-implementation.md src/lib/avatar-viewer-flip.ts tests/avatar-viewer-flip.test.ts tests/avatar-viewer-browser.mjs src/features/settings/components/avatar-viewer.tsx src/features/settings/components/shared.tsx src/features/chats/components/ChatLayout.tsx src/features/chats/components/ChatListItemSurface.tsx src/features/chats/components/ChatListItem.tsx src/features/messages/components/ChatHeader.tsx src/features/messages/components/MessageBubble.tsx src/features/communities/components/CommunityChatListItem.tsx src/i18n/locales/es.ts src/styles/avatar-viewer.css src/styles/globals.css src/styles/chats.css src/styles/messages.css src/styles/communities.css
git commit -m "feat: add zoomable chat avatar photo viewer"
```
