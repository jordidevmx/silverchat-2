# PWA top banners design

## Intent

Make SilverChat PWA updates visible and responsive after login. The update
prompt must read as part of the app chrome instead of a floating card, and the
update action must show immediate progress when clicked. The notification
permission prompt follows the same placement and visual language.

## Goals

- Show PWA update and notification banners as an in-flow top strip inside the
  authenticated app shell.
- Appear from login onward, including `/chats`, and never on the public landing,
  auth routes or onboarding.
- Stack both banners when both are active.
- Replace the floating update banner with a top strip that shares the existing
  `TopBanner` surface and SilverChat tokens.
- On `Update`, show a pressed state, disable the action, swap the refresh icon
  for a spinner, and change the label to "Updating…".
- Keep service worker registration global so it still runs before login while
  the banner UI stays authenticated-only.
- Keep the notification prompt's persistent dismissal and accessible name.

## Non-goals

- Replacing the fixed security or connection banner system.
- Database changes.
- New dependencies.

## UX decisions

- **Chats home:** both banners show on `/chats` right after login.
- **Placement:** in-flow strip at the top of `.authenticated-content`, above
  the conversation/list workspace. It pushes content down and never covers the
  chat header.
- **Both active:** stack update above notifications.
- **Visibility:** hide on `/`, `/auth/*` and onboarding. The UI is mounted only
  under `ChatLayout`; the route guard is defensive.
- **Connectivity:** suppress the PWA strip while offline or while Supabase is
  marked down, because both actions need the network and the fixed connection
  banner owns the top edge in that state.
- **Update action:** persistent until applied (no dismiss). The spinner stays
  until the service worker reloads the page.
- **Notification action:** `Enable` shows a busy label, then the prompt
  dismisses. `Not now` keeps the existing persistent dismissal.

## Visual direction

- Full-width metallic/glass strip with a neon hairline along the bottom edge.
- Leading icon in a rounded neon-tinted tile with a soft glow.
- Copy on the left, actions on the right; compact on desktop.
- On narrow screens the row wraps, actions move to their own line and keep
  44px touch targets.
- First row respects `env(safe-area-inset-top)`.
- Motion uses `var(--duration-fast|base)` and `var(--ease-out)`. Enter and
  spinner animations are opt-in under `prefers-reduced-motion: no-preference`.
- Pressed action: `translateY(1px)`, `scale(0.97)`, reduced glow and brightness.

## Architecture

- `ServiceWorkerUpdateProvider` calls the existing service worker hook once at
  app root and exposes `{ needUpdate, isUpdating, reloadToUpdate }`.
- `UpdateAvailableBanner` becomes a consumer and renders the top strip.
- `NotificationPermissionPrompt` renders through `TopBanner` and keeps its
  `<aside aria-label="Notifications">` wrapper for the existing browser test.
- `PwaTopBanners` mounts both in `ChatLayout` after `ShellBackdrop`.
- `TopBanner` gains `placement` (`fixed` default, `inline` for the strips),
  `tone="accent"` and `busy`.

## Verification

- Unit/source tests for route visibility, top-strip placement, updating copy
  and the new provider/consumer wiring.
- `pnpm test`, `pnpm typecheck`, focused Biome checks and `pnpm exec vite build`.
- Browser suite for the notification prompt and responsive review at 375, 768
  and 1280 CSS px, light/dark and accent themes, reduced motion and keyboard
  focus.
