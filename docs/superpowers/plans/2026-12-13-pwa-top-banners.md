# PWA top banners implementation plan

Spec: `docs/superpowers/specs/2026-12-13-pwa-top-banners-design.md`

## Global Constraints

- Follow `AGENTS.md`: worktree isolation, TDD, no new dependencies, no database
  changes, English repository artifacts.
- Use only semantic theme tokens and existing motion tokens.
- Every new user-facing string must be wrapped in `t()` and have Spanish copy.
- Do not touch unrelated surfaces.
- One final commit after all tasks and verification (AGENTS commit policy).

## Task 1: Route visibility semantics

**Files:** `src/lib/banner-visibility.ts`, `tests/banner-visibility.test.ts`

**Steps**

1. RED: Update the test to import `shouldHidePwaBanner` and assert it hides
   `/`, `/auth/login`, `/auth/signup`, `/onboarding` and
   `/onboarding/welcome`, while showing `/chats`, `/chats/123`, `/settings`,
   `/novedades` and `/communities/abc`.
2. Run `pnpm exec node --experimental-strip-types --test tests/banner-visibility.test.ts`.
   Expected: fails because `shouldHidePwaBanner` is not exported or has the old
   `/chats` behavior.
3. GREEN: Implement `normalizePath` + `shouldHidePwaBanner` with the new
   semantics and remove the old `shouldHideFloatingBanner` export.
4. Re-run the focused test. Expected: pass.

## Task 2: TopBanner surface and PWA banner UI

**Files:** `src/components/ui/top-banner.tsx`, `src/components/pwa/UpdateAvailableBanner.tsx`,
`src/components/pwa/NotificationPermissionPrompt.tsx`,
`src/pwa/useServiceWorkerUpdate.ts`, new `src/pwa/ServiceWorkerUpdateProvider.tsx`,
`src/styles/auth.css`, `src/styles/globals.css`, new `tests/pwa-top-banners.test.ts`,
`tests/pwa-banners.test.ts`

**Steps**

1. RED: Create `tests/pwa-top-banners.test.ts` with source assertions for:
   - `TopBanner` supports `placement` (`data-placement`), `tone="accent"` and
     `busy` (`aria-busy`).
   - `UpdateAvailableBanner` consumes the provider, renders an inline accent
     `TopBanner`, disables the action while updating, uses `LoaderCircle`,
     `t("Updating…")`, `t("Update")`, and marks the strip busy.
   - `NotificationPermissionPrompt` renders through `TopBanner`, keeps
     `aside aria-label={t("Notifications")}`, uses `t("Enabling…")` while busy,
     and keeps `Enable` / `Not now`.
   - `pwa-banner-stack`, safe-area, coarse-pointer 44px, inline placement,
     pressed transform and reduced-motion opt-in appear in the styles.
2. Update `tests/pwa-banners.test.ts`: remove the old bottom-offset assertions
   and assert the update strip is an inline top banner.
3. Run both focused test files. Expected: fail on missing props/components.
4. GREEN: Extend `TopBanner`, update the hook with `isUpdating`, add the
   provider, convert both banner components, add the CSS.
5. Re-run both focused tests. Expected: pass.

## Task 3: Authenticated stack and global registration

**Files:** new `src/components/pwa/PwaTopBanners.tsx`,
`src/features/chats/components/ChatLayout.tsx`, `src/app/App.tsx`,
`src/app/router.tsx`, `src/routes/_authenticated.tsx`,
`tests/pwa-top-banners.test.ts`

**Steps**

1. RED: Add source assertions that `ChatLayout` mounts `PwaTopBanners`,
   `router.tsx` no longer imports/renders `UpdateAvailableBanner`,
   `_authenticated.tsx` no longer renders `NotificationPermissionPrompt`,
   `App.tsx` mounts `ServiceWorkerUpdateProvider`, and `PwaTopBanners` uses
   `shouldHidePwaBanner` plus offline/Supabase-down suppression.
2. Run the focused test. Expected: fail.
3. GREEN: Add `PwaTopBanners`, mount it after `ShellBackdrop`, wrap the router
   in `ServiceWorkerUpdateProvider`, remove the old mounts, drop the obsolete
   `hideFloating` state.
4. Re-run the focused test. Expected: pass.

## Task 4: Copy and extraction

**Files:** `src/app/providers/i18n-provider.tsx`, `src/i18n/locales/es.ts`,
`src/i18n/locales/source-keys.json`, `tests/pwa-top-banners.test.ts`

**Steps**

1. RED: Add assertions that Spanish copy exists for `Update`, `Updating…`,
   `Enabling…` and the short notification banner copy.
2. Run the focused test. Expected: fail.
3. GREEN: Add the Spanish entries and run `pnpm i18n:extract`.
4. Re-run the focused test. Expected: pass.

## Task 5: Faster update discovery

The approved design also asks for the update prompt to appear sooner after a
deploy, so discovery is checked when the PWA regains focus/visibility/online and
the poll interval is reduced from one hour to fifteen minutes.

**Files:** `src/pwa/registerSW.ts`, `tests/pwa-sw.test.ts`

**Steps**

1. RED: Assert the exported poll interval is 15 minutes and the source wires
   `visibilitychange`, `focus` and `online` to `registration.update()`, with
   listener cleanup.
2. Run `pnpm exec node --experimental-strip-types --test tests/pwa-sw.test.ts`.
   Expected: fail on the old interval and missing listeners.
3. GREEN: Export the 15-minute constant and add the guarded lifecycle checks.
4. Re-run the focused test. Expected: pass.

## Task 6: Full verification and commit

**Files:** all task files

**Steps**

1. Run `pnpm test`. Expected: all tests pass.
2. Run `pnpm typecheck`. Expected: pass.
3. Run `pnpm exec biome check` on changed JS/TS/JSON files. Expected: pass.
4. Run `pnpm exec vite build`. Expected: pass.
5. Run the browser suite `tests/pwa-offline-browser.mjs` against an isolated
   Vite server on port 5175 with disposable env values. Expected: pass.
6. Review the rendered strip at 375, 768 and 1280 CSS px, light/dark and
   accent themes, reduced motion and keyboard focus. Record any skipped check.
7. Commit all task files in one commit with an English message.
