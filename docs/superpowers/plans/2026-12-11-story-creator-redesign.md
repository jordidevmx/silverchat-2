# Story Creator Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the story creator one clear mode hierarchy, a clickable gallery dropzone, one camera action, a branded custom color dialog, and a full-height responsive layout.

**Architecture:** Keep `StoryCreator` as the shell, reduce its state to `media | text`, move the custom picker into its own dialog component, and add pure color helpers in `storyColors.ts`. The media pane and text pane each own a two-column desktop grid and a stacked mobile layout.

**Tech Stack:** React 19, TypeScript, Tailwind utilities, existing `Modal`/`Button` primitives, CSS in `src/styles/novedades.css`, `node:test`, and the existing browser suite.

**Spec:** `docs/superpowers/specs/2026-12-11-story-creator-redesign-design.md`

## Global Constraints

- No new dependencies.
- All copy through `say(en, es)`; run `pnpm i18n:extract`.
- Reuse `Modal`, `Button`, tokens, and duration/easing variables.
- No raw color literals in `novedades.css`; add hue/custom gradient tokens to `src/styles/globals.css`.
- Mobile must use `100dvh` and safe-area insets.
- Exactly one camera action and no `Gallery` mode.
- Custom colors are six-digit hex and drive automatic text contrast.
- Keep paste, drag-and-drop, camera fallback, upload, and publish behavior.

## Review Focus

- Clicking the dropzone must open the file picker and must not trigger when the
  remove button is used.
- Switching between media and text must not lose a selected file or a typed text.
- A light custom background must keep story text readable in editor, viewer, and
  card.
- The custom picker must be usable by keyboard and must not submit the story.
- Mobile must keep the footer visible at 375x667 and 375x812 without horizontal
  overflow.

---

### Task 1: Pure story color helpers

**Files:**
- Modify: `src/features/novedades/lib/storyColors.ts`
- Test: `tests/story-colors.test.ts`

**Interfaces:**
- Produces: `normalizeStoryHex(value: string): string | null`
- Produces: `hexToHsl(hex: string): { h: number; s: number; l: number } | null`
- Produces: `hslToHex(h: number, s: number, l: number): string`
- Produces: `storyTextColor(background: string): "#ffffff" | "#0b0d12"`

- [ ] **Step 1: Write failing tests**

```ts
import assert from "node:assert/strict";
import test from "node:test";
import {
  hexToHsl,
  hslToHex,
  normalizeStoryHex,
  storyTextColor,
} from "../src/features/novedades/lib/storyColors.ts";

test("normalizeStoryHex accepts 3 and 6 digit hex and rejects other values", () => {
  assert.equal(normalizeStoryHex("#abc"), "#aabbcc");
  assert.equal(normalizeStoryHex("8B5CF6"), "#8b5cf6");
  assert.equal(normalizeStoryHex("#12345"), null);
  assert.equal(normalizeStoryHex("linear-gradient(red, blue)"), null);
});

test("hexToHsl and hslToHex round-trip primary colors", () => {
  assert.deepEqual(hexToHsl("#ff0000"), { h: 0, s: 100, l: 50 });
  assert.deepEqual(hexToHsl("#00ff00"), { h: 120, s: 100, l: 50 });
  assert.deepEqual(hexToHsl("#0000ff"), { h: 240, s: 100, l: 50 });
  assert.equal(hslToHex(0, 100, 50), "#ff0000");
  assert.equal(hslToHex(120, 100, 50), "#00ff00");
  assert.equal(hslToHex(240, 100, 50), "#0000ff");
});

test("storyTextColor picks the readable ink for solid backgrounds", () => {
  assert.equal(storyTextColor("#111111"), "#ffffff");
  assert.equal(storyTextColor("#f8fafc"), "#0b0d12");
  assert.equal(storyTextColor("linear-gradient(135deg, #111, #222)"), "#ffffff");
});
```

- [ ] **Step 2: Run the test and watch it fail**

Run: `pnpm test tests/story-colors.test.ts`
Expected: FAIL because the new exports do not exist.

- [ ] **Step 3: Implement the helpers**

Implement standard HEX -> HSL and HSL -> HEX conversion. `normalizeStoryHex`
returns lower-case six-digit hex or `null`. `storyTextColor` computes relative
sRGB luminance and returns `#0b0d12` when black has the higher contrast, otherwise
`#ffffff`; gradients return `#ffffff`.

- [ ] **Step 4: Run the test and the full suite**

Run: `pnpm test tests/story-colors.test.ts`
Expected: PASS.
Run: `pnpm test`
Expected: all tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/features/novedades/lib/storyColors.ts tests/story-colors.test.ts
git commit -m "feat(stories): add story color and contrast helpers"
```

---

### Task 2: Custom color picker dialog

**Files:**
- Create: `src/features/novedades/components/stories/StoryColorPickerDialog.tsx`
- Modify: `src/styles/novedades.css`
- Modify: `src/styles/globals.css`
- Test: `tests/novedades-browser.mjs`

**Interfaces:**
- Consumes: `normalizeStoryHex`, `hexToHsl`, `hslToHex`, `storyTextColor`
- Produces: `StoryColorPickerDialog({ color, text, onApply, onClose })`

- [ ] **Step 1: Add failing browser assertions**

In the text-story section of `tests/novedades-browser.mjs`, after opening the
text editor, assert that a `Custom color` button exists, click it, and wait for a
dialog named `Custom color`. Assert that three sliders and a `Hex color` textbox
exist. Set the hex field to `#f8fafc`, click `Apply color`, and assert the story
canvas uses the light background and dark text.

- [ ] **Step 2: Run the browser suite and watch the new step fail**

Run the existing dev-server + `node tests/novedades-browser.mjs` workflow.
Expected: FAIL because the custom picker does not exist.

- [ ] **Step 3: Add the hue and custom gradient tokens**

In `src/styles/globals.css` under `:root`, add
`--story-hue-gradient` and `--story-custom-gradient` using OKLCH hue
interpolation or the existing palette. Do not add raw hex to `novedades.css`.

- [ ] **Step 4: Implement `StoryColorPickerDialog`**

Use `createPortal` and the existing `Modal` with a labelled heading. Keep local
state for hue, saturation, lightness, and hex. Sliders update the hex live; a
valid hex input updates the sliders. Show a preview using the passed story text
and `storyTextColor`. Buttons are `Cancel` and `Apply color`. The dialog does not
submit the story form.

- [ ] **Step 5: Style the dialog**

Use a preview card, three labeled native range inputs with visible values, a hex
field, and a right-aligned action row. Style range tracks with the hue token and
`color-mix`; keep 44 px interaction height, visible focus, and reduced-motion
safe transitions.

- [ ] **Step 6: Run the browser suite step and the unit suite**

Run: `node tests/novedades-browser.mjs`
Expected: the custom-picker step passes; the pre-existing line 1265 failure may
still remain.
Run: `pnpm test`
Expected: all tests pass.

- [ ] **Step 7: Commit**

```bash
git add src/features/novedades/components/stories/StoryColorPickerDialog.tsx src/styles/novedades.css src/styles/globals.css tests/novedades-browser.mjs
git commit -m "feat(stories): add branded custom color picker"
```

---

### Task 3: Story text editor redesign

**Files:**
- Modify: `src/features/novedades/components/stories/StoryTextEditor.tsx`
- Modify: `src/styles/novedades.css`
- Test: `tests/novedades-browser.mjs`

**Interfaces:**
- Consumes: `StoryColorPickerDialog`, `storyTextColor`, `STORY_COLORS`
- Produces: the `Text` mode pane used by `StoryCreator`

- [ ] **Step 1: Extend the browser assertions**

Assert the text pane has exactly eight preset swatches, a visible `Background`
label, and a `Custom color` trigger. Assert that applying a preset changes the
canvas background. Assert that the `Discard` and `Send story` buttons stay
visible at a 375x667 viewport.

- [ ] **Step 2: Run the browser suite and watch the new assertions fail**

Expected: FAIL until the editor structure exists.

- [ ] **Step 3: Restructure the editor**

Render a `.story-text-canvas` with the textarea and counter, a `.story-text-toolbar`
with the eight presets and the custom trigger, and a `.story-creator-footer` with
`Discard` and `Send story`. Apply `background` and `color` from the current value
and `storyTextColor`. Keep `onBusyChange`, retry, error, and `create.mutate`.

- [ ] **Step 4: Wire the picker**

Open `StoryColorPickerDialog` from the custom trigger. Seed it with the current
hex or a neutral default. Applying sets the color and closes the dialog.

- [ ] **Step 5: Style the editor**

The canvas grows, the toolbar stays compact, the footer is pinned, and the layout
becomes two columns from 900 px. Use tokens, 44 px targets, and reduced-motion
safe transitions for the picker expansion.

- [ ] **Step 6: Run the browser suite and the unit suite**

Run: `node tests/novedades-browser.mjs`
Expected: text-story steps pass; the known line 1265 failure may remain.
Run: `pnpm test`
Expected: all tests pass.

- [ ] **Step 7: Commit**

```bash
git add src/features/novedades/components/stories/StoryTextEditor.tsx src/styles/novedades.css tests/novedades-browser.mjs
git commit -m "feat(stories): redesign the text story editor"
```

---

### Task 4: Story creator shell and media pane

**Files:**
- Modify: `src/features/novedades/components/stories/StoryCreator.tsx`
- Modify: `src/features/novedades/hooks/stories/useStoryCreator.ts`
- Modify: `src/styles/novedades.css`
- Test: `tests/novedades-browser.mjs`

**Interfaces:**
- Consumes: the text editor from Task 3
- Produces: `mode: "media" | "text"` and the two-pane shell

- [ ] **Step 1: Extend the browser assertions**

Assert the mode switch has `Media` and `Text`, there is no `Gallery` button, and
there is exactly one `Open camera` button. Click the dropzone and assert the file
chooser opens. Assert the media preview and remove button work. Assert the footer
is visible at 375x667 and the two-column layout exists at 1280x900.

- [ ] **Step 2: Run the browser suite and watch the new assertions fail**

Expected: FAIL because the shell still has three modes and no clickable dropzone.

- [ ] **Step 3: Reduce the mode state**

Update `useStoryCreator` to expose `"media" | "text"`, mapping `camera` and
`gallery` to `media` and keeping `text`. Keep the `initialMode` prop union for
callers.

- [ ] **Step 4: Rebuild the media pane**

Use a full-width mode switch with `ImagePlus`/`Type` icons and `aria-pressed`.
Render a real dropzone button with the empty-state icon and copy, a sibling
remove button, one `Open camera` button with the camera icon, the caption, the
error/progress, and the footer with `Cancel` and `Send story`.

- [ ] **Step 5: Apply responsive layout**

Mobile: full viewport, flex column, dropzone grows, footer pinned. Desktop:
two-column grid from 900 px with the dropzone on the left and controls on the
right. Keep the controls rail scrollable and the footer visible.

- [ ] **Step 6: Run the browser suite and the full verification**

Run: `node tests/novedades-browser.mjs`
Expected: all story-creator assertions pass; the known line 1265 failure may
remain.
Run: `pnpm test`
Expected: all tests pass.
Run: `pnpm typecheck`
Expected: clean.
Run: `pnpm exec biome check --line-ending=crlf <changed files>`
Expected: clean.
Run: `pnpm i18n:extract`
Expected: catalog updated.

- [ ] **Step 7: Commit**

```bash
git add src/features/novedades/components/stories/StoryCreator.tsx src/features/novedades/hooks/stories/useStoryCreator.ts src/styles/novedades.css tests/novedades-browser.mjs src/i18n/locales/source-keys.json
git commit -m "feat(stories): unify the story creator hierarchy"
```

---

### Task 5: Contrast-aware story rendering

**Files:**
- Modify: `src/features/novedades/components/stories/StoryCubeSlide.tsx`
- Modify: `src/features/novedades/components/stories/StoryCard.tsx`
- Modify: `src/components/ui/story-surfaces.tsx`
- Test: `tests/novedades-browser.mjs`

**Interfaces:**
- Consumes: `storyTextColor`
- Produces: readable text on solid custom backgrounds in viewer and card

- [ ] **Step 1: Extend the browser assertions**

After publishing a light custom text story, open it and assert the `.story-text`
color is the dark ink. Assert the story card text also uses the dark ink.

- [ ] **Step 2: Run the browser suite and watch the assertion fail**

Expected: FAIL because the viewer still inherits white.

- [ ] **Step 3: Apply the helper**

Pass the computed color to the viewer paragraph and add an optional `textColor`
prop to `StoryCardSurface`, used by `StoryCard` for text stories. Keep gradients
white.

- [ ] **Step 4: Run the browser suite and the full suite**

Run: `node tests/novedades-browser.mjs`
Expected: contrast assertions pass.
Run: `pnpm test`
Expected: all tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/features/novedades/components/stories/StoryCubeSlide.tsx src/features/novedades/components/stories/StoryCard.tsx src/components/ui/story-surfaces.tsx tests/novedades-browser.mjs
git commit -m "feat(stories): keep text readable on custom backgrounds"
```

---

### Task 6: Final verification and cleanup

**Files:**
- Modify: `docs/ui-css-consumers.md` if classes changed
- No production changes unless verification finds a defect

- [ ] **Step 1: Run the full project verification**

Run: `pnpm test`
Run: `pnpm typecheck`
Run: focused Biome on all changed files
Run: `pnpm i18n:extract`

- [ ] **Step 2: Run the browser suite at desktop and mobile widths**

Verify 375x667, 375x812, 768x1024, and 1280x900; light, dark, and the six
accents; keyboard-only; reduced motion.

- [ ] **Step 3: Confirm the diff belongs to this task**

Run: `git fetch origin`, `git log --oneline origin/main..HEAD`, and
`git diff --stat origin/main..HEAD`.

- [ ] **Step 4: Commit any final docs or fixes**

```bash
git add <files>
git commit -m "docs(stories): document the story creator redesign"
```
