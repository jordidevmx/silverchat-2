# Calls Page Responsive Fluid Grid Design

**Date:** 2026-11-30
**Branch:** `fix/calls-responsive-grid`
**Size:** Small change

## Intent & Problem

The Calls history view (`/calls`) currently renders like a fixed narrow mobile column centered inside `.authenticated-content`:

- `CallsPage.tsx` wraps the page in `<main id="main" className="mx-auto w-full max-w-2xl px-4 pt-6 pb-24">`, capping the whole view at `42rem` (`672px`) and leaving unused space on wider screens.
- `globals.css` applies `header:not([data-slot]) { display: flex; align-items: center; justify-content: space-between; }`, pushing the title and subtitle to opposite edges rather than letting them compose cleanly inside a responsive header/toolbar.
- `CallLogItem.tsx` renders `CallEventCard` (`presentation="full"`), whose shared rules in `src/styles/calls.css` apply `.call-event-row { display: flex; justify-content: center; }`, `.call-event-card { width: min(22rem, 100%); }`, and `.call-event-subject { max-inline-size: 9rem; }`. Every call card is capped at `352px` and centered inside the day group.

The goal is for the Calls page and its call cards to use 100% of the available parent container space and adapt reactively across all viewports and dynamic parent-container dimension changes.

## Goals, Non-Goals & Anti-Goals

### Goals
- Make the Calls `<main>` container (`.calls-page`) span `100%` of its parent container's inline size (`.authenticated-content`) with fluid padding and no fixed `max-w-*` cap.
- Establish CSS containment on the call card (`container: call-card / inline-size` inside `.calls-grid`) so card internals adapt automatically to the card's real width. The page and its grid react intrinsically (`auto-fit` grid + `flex-wrap` toolbar), so no page-level container is needed—and adding one would capture the fixed `NewCallFloatingActionButton` rendered inside `<main>` (`contain: layout` becomes a containing block for `position: fixed` descendants).
- Lay out each day group's call list (`.calls-grid`) as a reactive fluid CSS Grid (`grid-template-columns: repeat(auto-fit, minmax(min(20rem, 100%), 1fr))`), scaling smoothly from 1 full-width column on narrow containers to 2, 3, or more balanced columns on wider containers.
- Make call cards inside `/calls` fill `100%` of their grid track (removing the `22rem` cap and centered row alignment inside `.calls-grid`), and allow `.call-event-subject` and metadata to expand cleanly with available card space.
- Fix `.calls-header` layout so `<h1>` and its subtitle stack cleanly (not split by `header:not([data-slot])`), and let the search input grow without a cap while the filter tabs stay at the end of the toolbar row when they fit and wrap below it when they do not.

### Non-Goals
- Do not change `CallEventCard` presentation inside chat timelines (`MessageBubble.tsx`), where centered `min(22rem, 100%)` cards are intentional.
- Do not change `CallEventCard` compact previews in `ChatListItemSurface.tsx`.
- Do not modify call data fetching, filtering behavior, `NewCallModal`, or active/incoming/floating call modals.

### Anti-Goals
- No JavaScript resize listeners (`ResizeObserver`) to compute columns or card sizes when native CSS Grid + Container Queries handle it declaratively.
- No horizontal overflow or clipped buttons/labels down to `320px` viewport width.

## Approaches Considered

1. **Full-width single-column rows (`100%` stacked list):** Each call card fills 100% of the page width as a single horizontal row. *Trade-off:* clean chronological scan, but creates overly stretched rows with dead horizontal space on wide desktop screens.
2. **Reactive fluid CSS Grid + Container Queries (Selected):** Remove the `max-w-2xl` cap on `.calls-page`, use CSS Grid with `repeat(auto-fit, minmax(min(20rem, 100%), 1fr))` per day section, override `.call-event-row` / `.call-event-card` width inside `.calls-grid` to `inline-size: 100%`, and use `@container` queries for card internals. *Trade-off:* calls within a single day flow in a multi-column grid on wide screens rather than a single vertical list, in exchange for 100% dynamic parent-width utilization and zero brittle viewport assumptions.

## Technical Outline & Scope

- `src/features/calls/components/CallsPage.tsx`: Replace `mx-auto w-full max-w-2xl px-4 pt-6 pb-24` with semantic `.calls-page` / `.calls-header` / `.calls-toolbar` / `.calls-groups` / `.calls-day-group` / `.calls-grid` classes.
- `src/styles/calls.css`:
  - Define `.calls-page` with `inline-size: 100%`, `min-inline-size: 0`, fluid padding (`padding-block`, `padding-inline`), and no containment (see Implementation Decisions).
  - Define `.calls-header` (`display: flex; flex-direction: column; align-items: flex-start; gap: 0.25rem;`) to override the global `header:not([data-slot])` rule cleanly.
  - Define `.calls-toolbar` as a wrapping flex row: the uncapped `.calls-search` (`flex: 1 1 16rem`) grows with the container and `.calls-tabs` stay at the end of the row when they fit, wrapping below the input on narrow containers.
  - Define `.calls-grid` with `display: grid; grid-template-columns: repeat(auto-fit, minmax(min(20rem, 100%), 1fr)); gap: 0.75rem;` and scope `.calls-grid .call-event-row` + `.calls-grid .call-event-card` to `inline-size: 100%` and `container: call-card / inline-size`, allowing `.call-event-subject` and body content to adapt to the card's actual inline size.
  - Preserve existing `.call-event-row` and `.call-event-card` defaults for chat timeline cards (`MessageBubble.tsx`).

## Implementation Decisions

- **No `container-type` on `.calls-page`.** `container-type: inline-size` implies `contain: layout`, which makes the element a containing block for `position: fixed` descendants; the `NewCallFloatingActionButton` rendered inside `<main>` would no longer stay fixed to the viewport. The grid (`auto-fit`) and the toolbar (`flex-wrap`) react to the parent's real inline size without page-level containment, so only the card is a size container.
- **The search input has no maximum width.** It grows with the available toolbar space; the filter tabs stay at the end of the same row when they fit and wrap below the input when they do not.
- **Verification:** Run existing unit/browser call tests (`tests/call-events-browser.mjs`), add responsive layout + dynamic container-resize Playwright assertions across mobile, tablet, and desktop widths, and verify TypeScript + Biome checks.
