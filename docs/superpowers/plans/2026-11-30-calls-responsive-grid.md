# Calls Page Responsive Fluid Grid — Implementation Plan

**Spec:** `docs/superpowers/specs/2026-11-30-calls-responsive-grid-design.md`
**Branch:** `fix/calls-responsive-grid`
**Size:** Small change

## Context

The Calls history view is capped at `max-w-2xl` and its call cards are capped at
`min(22rem, 100%)` and centered, so the page reads like a mobile column on every
viewport. The page must fill 100% of `.authenticated-content` and adapt to that
parent's real inline size, including dynamic resizes that do not change the
viewport.

The approved design is followed with two corrections found during planning:

1. **No `container-type` on `.calls-page`.** `container-type: inline-size`
   implies `contain: layout`, which makes the element a containing block for
   fixed-position descendants. The `NewCallFloatingActionButton` rendered inside
   `<main>` would stop being fixed to the viewport. The grid (`auto-fit`) and the
   toolbar (`flex-wrap`) react intrinsically to the parent width, so the page
   container is unnecessary; only the card is a size container.
2. **The search input has no max width** (owner decision): it grows with the
   toolbar; the filter tabs stay at the far end of the same row when they fit and
   wrap below the input when they do not.

## Global Constraints

- Do not change `CallEventCard` inside the chat timeline (`MessageBubble.tsx`) or
  the compact preview (`ChatListItemSurface.tsx`); the shared
  `.call-event-row` / `.call-event-card` base rules stay untouched.
- No JavaScript resize observers; native CSS only.
- No new dependencies, no new i18n strings, no data-layer changes.
- No horizontal overflow down to 320px.
- All repository artifacts in English.

## Task 1: Fluid, container-reactive calls grid

### Files

- `src/features/calls/components/CallsPage.tsx`
- `src/styles/calls.css`
- `tests/call-events-browser.mjs`
- `docs/superpowers/specs/2026-11-30-calls-responsive-grid-design.md` (align the
  technical outline with the two corrections above)

### Step 1 — RED: extend the browser suite

In `tests/call-events-browser.mjs`:

- Seed a terminal call log (four calls today, one yesterday, all in
  `directChatId`) and return it from the `**/calls` mock when the request has no
  `id` filter.
- Add a "calls history layout" section that, after the NewCallModal check:
  - at 360, 768, 1280 and 1920 viewports asserts `.calls-page` width equals
    `.authenticated-content` width, `.calls-grid` fills the page content box, the
    card width equals its grid track, the column count is 1 / ≥2 / ≥3 / ≥4
    respectively, the toolbar wraps at 360 and shares a row at 1280, and
    `documentElement.scrollWidth <= innerWidth + 1`;
  - narrows `.authenticated-content` to `max-inline-size: 700px` at 1280 without
    changing the viewport and asserts the grid collapses to one column;
  - asserts the "New call" FAB stays fixed to the viewport (regression guard for
    the containment pitfall);
  - asserts the chat timeline call card stays `<= 22rem` (352px) on
    `/chats/:directChatId`.

Run: start Vite with disposable env and `UI_BASE_URL=http://127.0.0.1:5175 node
tests/call-events-browser.mjs`.
Expected: FAIL on the layout assertions (page still 672px wide, cards 352px).

### Step 2 — GREEN: page shell and grid

`CallsPage.tsx`: `<main id="main" className="calls-page">`, header
`calls-header`, search + tabs inside `calls-toolbar` (input class `calls-search`,
no `w-full`), groups `calls-groups`, day section `calls-day-group`, list
`calls-grid`.

`calls.css` new section:

```css
.calls-page {
  inline-size: 100%;
  min-inline-size: 0;
  padding-block: clamp(1.25rem, 2vw + 0.75rem, 2rem) calc(6rem + env(safe-area-inset-bottom));
  padding-inline: clamp(1rem, 2.5vw + 0.5rem, 3rem);
}
.calls-header { display: flex; flex-direction: column; align-items: flex-start; gap: .25rem; margin-block-end: 1rem; }
.calls-toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .75rem; margin-block-end: 1rem; }
.calls-search { flex: 1 1 16rem; min-inline-size: 0; }
.calls-tabs { display: flex; flex-wrap: wrap; gap: .5rem; }
.calls-groups { display: grid; gap: 1.25rem; min-inline-size: 0; }
.calls-day-group { display: grid; gap: .25rem; min-inline-size: 0; }
.calls-grid {
  display: grid; inline-size: 100%; min-inline-size: 0;
  grid-template-columns: repeat(auto-fit, minmax(min(20rem, 100%), 1fr));
  gap: .75rem; margin: 0; padding: 0; list-style: none;
}
.calls-grid .call-event-row { display: block; }
.calls-grid .call-event-card { inline-size: 100%; container: call-card / inline-size; }
.calls-grid .call-event-subject { max-inline-size: none; }
@container call-card (min-width: 26rem) {
  .calls-grid .call-event-body { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; column-gap: 1rem; }
  .calls-grid .call-event-primary { grid-column: 1; }
  .calls-grid .call-event-meta { grid-column: 2; justify-content: flex-end; }
}
```

The `.calls-header` rule is unlayered and therefore wins over the global
`header:not([data-slot])` rule inside `@layer components`; it stacks the title and
subtitle instead of splitting them to opposite edges.

### Step 3 — GREEN: verify

Run the browser suite again. Expected: PASS, including the pre-existing call
timeline, modal, search and theme checks.

Then:
- `pnpm typecheck`
- `pnpm exec biome check src/features/calls/components/CallsPage.tsx tests/call-events-browser.mjs`

### Step 4 — Commit

Update the spec's technical outline to match the corrections, then commit the
spec, plan, page, styles and test together on `fix/calls-responsive-grid`.

## Verification Summary

| Check | Command | Expected |
|---|---|---|
| Responsive layout + FAB + chat regression | `UI_BASE_URL=... node tests/call-events-browser.mjs` | pass |
| Types | `pnpm typecheck` | pass |
| Format/lint (changed files) | `pnpm exec biome check <files>` | pass |

## Review Focus

- Fixed-position FAB must not be captured by any containment on the page.
- `.calls-grid` must keep a definite inline size so `auto-fit` computes tracks.
- Chat timeline call card must stay compact and centered.
- No horizontal overflow at 320px; toolbar wraps instead of clipping.
