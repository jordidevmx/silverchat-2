# Story Creator Redesign Design

## Intent

The story creator currently mixes three modes (`camera`, `gallery`, `text`) with
standalone actions. The media dropzone looks interactive but is not, the gallery
action is duplicated, the camera action is visually detached, the text color
picker is the unstyled native browser control, and mobile leaves a large empty
area below the controls.

This redesign gives the creator one clear hierarchy, one camera entry point, a
clickable media dropzone, and a branded custom-color experience. It keeps the
existing upload, paste, drag-and-drop, story publishing, and camera capture
contracts unchanged.

## Goals

- One mode switch: `Media` and `Text`.
- The large media surface opens the gallery on click, keyboard activation, and
  programmatic file picking, while paste and drag-and-drop keep working.
- Exactly one camera action, with a representative icon and consistent styling.
- A two-column desktop layout and a full-height mobile layout with no dead space.
- A custom color picker that belongs to SilverChat instead of the operating
  system, with accessible sliders and a validated hex field.
- Automatic text contrast on custom solid backgrounds, in the editor, viewer,
  and story card.

## Non-goals

- Changing upload, compression, video duration, GIF, or publishing behavior.
- Adding new dependencies.
- Changing the story viewer navigation, cube animation, or reply flow.
- Adding camera support for text stories.

## Constraints

- Reuse `Modal`, `Button`, `say`, and the existing design tokens.
- Mobile: `100dvh`, safe-area insets, footer reachable without scrolling.
- Desktop: two columns from 900 px; preview/canvas gets the larger share.
- Targets at least 44x44; selected states use shape as well as color.
- Motion uses `--duration-*` and `--ease-*`, with reduced-motion fallbacks.
- No raw color literals in feature CSS; dynamic user colors are inline data.
- All copy goes through `say` with Spanish inline and `pnpm i18n:extract`.

## Approaches Considered

1. **Keep the three mode buttons and only restyle them.** Rejected: it keeps the
   gallery/camera redundancy and the confusing hierarchy.
2. **Cards for Camera and Gallery, Text as a third card.** Rejected: the
   dropzone already opens the gallery, so a gallery card duplicates the largest
   action on the screen.
3. **Two-mode canvas with a single camera action.** Chosen: it removes the
   duplicate gallery entry, gives the media surface one job, and keeps text
   stories as a first-class mode.

For the custom color, the native `<input type="color">` popup cannot be styled.
A fully custom picker is justified: HSL sliders are native range inputs, the hex
field is a native text input, and the preview is ordinary DOM.

## Chosen Design

### Shell

- Shared dialog width `min(960px, calc(100vw - 32px))` and `max-height: 92dvh`.
- Shell is a flex column: mode switch, active pane, no separate floating rows.
- Mobile: full viewport, 16 px inline padding, safe-area bottom padding, no
  border radius, internal scroll only in the controls rail.
- Desktop: mode switch spans the top; the active pane is a two-column grid.

### Media pane

- Left: clickable dropzone with `ImagePlus`, `Choose from gallery`, and a hint
  for paste/drag. When a file exists, it renders the preview and a 44x44 remove
  button as a sibling overlay.
- The dropzone is a real `<button>`; the remove control is not nested inside it.
- Right rail: one `Open camera` button with a camera icon, caption field,
  error/progress, and footer with `Cancel` and `Send story`.
- Switching to text and back preserves the selected media because the hook state
  lives outside the pane.

### Text pane

- The gradient canvas grows and contains the textarea and character counter.
- Below the canvas: a background toolbar with eight preset gradient swatches and
  a `Custom color` trigger.
- The trigger shows a conic-gradient swatch and opens a nested dialog with:
  - live preview using the current story text,
  - hue, saturation, and lightness native range sliders,
  - hex input with validation,
  - `Cancel` and `Apply color`.
- Applying a color sets a six-digit hex, which `safeStoryColor` accepts.

### Contrast

`safeStoryColor` remains the single source of truth for backgrounds. A new
`storyTextColor` helper computes relative luminance for solid hex backgrounds and
returns the higher-contrast of white or near-black. Gradients keep white text.

## Testing Strategy

- Unit tests for hex normalization, HSL conversion, and contrast selection.
- Browser suite: mode switch, single camera action, dropzone opens the file
  chooser, text mode presets, custom picker sliders/hex/apply, and responsive
  footer visibility.
- Manual checks at 375, 768, and 1280 px in light, dark, and all six accents.
- `pnpm test`, `pnpm typecheck`, focused Biome, and `pnpm i18n:extract`.

## Known External Issue

`tests/novedades-browser.mjs` has a pre-existing failure around line 1265
(story pause after the pointer leaves the stage). It is unrelated to this work
and will be reported, not fixed.
