# Auth PWA Handoff Implementation Plan

> **Execution:** inline, task by task. The approved design is in the
> 2026-12-13 conversation; this file is the binding execution plan.

## Context

A user requests a magic link from the installed PWA and opens the email link in
another browser tab. The callback (`netlify/functions/auth-callback.ts`) sets the
`sb-refresh-token` cookie and redirects the tab to `/auth/post-login`. The PWA
shares that cookie on the same browser profile, but it never revalidates while
unauthenticated: `src/lib/auth-provider.tsx` only resumes on visibility when a
session already exists, and the public auth routes do not redirect an
authenticated user. The PWA therefore stays on "Check your email" until an
unrelated reload happens.

The approved fix is a client-side handoff, not an OS-level redirect:

1. Publish a same-origin `BroadcastChannel` message when a session appears.
2. Revalidate an unauthenticated session on `focus`, `visibilitychange`,
   `pageshow`, and `online`.
3. Redirect authenticated users away from login, signup, and check-email.
4. Clarify the check-email copy.

No backend, database, manifest, dependency, or email-template changes.

## Global Constraints

- Worktree: `auth-pwa-handoff`, branch `fix/pwa-magic-link-handoff`, cut from
  `main` at `2bfd576`. Never edit `main`.
- No new dependencies.
- Channel name: `silverchat:auth`. Message shape: `{ type: "signed-in" }`.
  Messages carry no tokens or user data; receiving a message only triggers the
  existing server-validated `refreshSession()`.
- `BroadcastChannel` must be feature-detected. Unsupported browsers fall back to
  focus/visibility revalidation.
- Do not change the existing session refresh, MFA, logout, or offline logic.
- All user-facing copy goes through `t()` and has Spanish in the owning
  `src/features/auth/i18n.ts`. Run `pnpm i18n:extract`.
- English for repository artifacts. Chat may be Spanish.
- TDD: every behavior change has a test that was watched failing first.
- One commit at the end of the work turn, not one per task.
- No push and no pull request without separate explicit approval.

## Non-Goals

- OS-level redirect of an `https://` email link into the installed PWA.
- A 6-digit email code fallback (deferred option B).
- iOS home-screen PWA support (separate storage; requires option B).
- Cross-browser-profile sync.
- Logout synchronization between tabs.
- Manifest `launch_handler`, `protocol_handlers`, or service-worker focus tricks.

## Interfaces

```ts
// src/lib/auth-sync.ts
export interface AuthSyncMessage {
  type: "signed-in";
}
export function isAuthSyncMessage(value: unknown): value is AuthSyncMessage;
export function publishSignedIn(): void;
export function subscribeToSignedIn(listener: () => void): () => void;

// src/features/auth/hooks/useRedirectWhenAuthenticated.ts
export function useRedirectWhenAuthenticated(redirect: string): void;
```

`publishSignedIn` never throws when `BroadcastChannel` is unavailable.
`subscribeToSignedIn` returns a no-op cleanup in that case and closes the
channel on cleanup otherwise.

---

## Task 1: Add the same-origin auth handoff channel

**Files**

- `src/lib/auth-sync.ts` (new)
- `tests/auth-sync.test.ts` (new)

**Steps**

1. Write `tests/auth-sync.test.ts` with three tests:
   - `isAuthSyncMessage` accepts only `{ type: "signed-in" }` and rejects
     `{ type: "signed-out" }`, `null`, and `"signed-in"`.
   - `publishSignedIn` invokes a subscriber registered through
     `subscribeToSignedIn` after one event-loop turn.
   - A malformed message on a raw `BroadcastChannel("silverchat:auth")` does not
     invoke the subscriber, and after cleanup a valid publish does not either.
   Use Node's global `BroadcastChannel`; close every raw channel. Add a
   `tick = () => new Promise((resolve) => setTimeout(resolve, 0))` helper.
2. Run:
   `pnpm exec node --experimental-strip-types --test tests/auth-sync.test.ts`
   **Expected:** the suite fails with `ERR_MODULE_NOT_FOUND` for
   `src/lib/auth-sync.ts`.
3. Create `src/lib/auth-sync.ts` with the exported interface and functions.
   Feature-detect `BroadcastChannel`; publisher opens, posts, and closes in a
   `finally`; subscriber validates `event.data` with `isAuthSyncMessage`, adds
   the listener, and removes plus closes on cleanup.
4. Re-run the command.
   **Expected:** `# pass 3`, `# fail 0`, exit code 0.

**Completion:** the three tests pass, and the failure in step 2 was observed.

---

## Task 2: Revalidate an unauthenticated session and leave auth routes

**Files**

- `src/lib/auth-provider.tsx`
- `src/features/auth/hooks/useRedirectWhenAuthenticated.ts` (new)
- `src/features/auth/hooks/useEmailForm.ts`
- `src/features/auth/hooks/useCheckEmail.ts`
- `tests/auth-handoff-browser.mjs` (new)

**Steps**

1. Create `tests/auth-handoff-browser.mjs` with a mocked BFF and Supabase:
   - `let signedIn = false;`
   - Mock `**/api/auth/refresh` to return `401 {"error":"no_session"}` while
     `signedIn` is false and a valid session (`accessToken`, `expiresAt`, `user`,
     `aal: "aal1"`, `mfaRequired: false`, `mfaFactorId: null`, `factorId: null`)
     when true.
   - Mock `https://supabase.test/**`: `/user` returns the user, `/profiles`
     returns a profile with `username: "alice"`, and every other path returns
     `[]` or `{}` so the authenticated shell does not crash.
   - Scenario A: load `/auth/check-email?email=alice%40example.test&redirect=%2Fchats`,
     wait for the "Check your email" heading, set `signedIn = true`, dispatch
     `window.dispatchEvent(new Event("focus"))`, then wait for URL `/chats`.
   - Print `PASS check-email focus revalidation` and collect `pageerror`
     messages; assert the array is empty.
2. Start an isolated Vite server:
   `$env:VITE_SUPABASE_URL="https://supabase.test"; $env:VITE_SUPABASE_PUBLISHABLE_KEY="test"; $env:VITE_TURNSTILE_SITE_KEY="test-turnstile-site-key"; pnpm dev --port 5175`
   then run `$env:UI_BASE_URL="http://127.0.0.1:5175"; node tests/auth-handoff-browser.mjs`.
   **Expected:** the test fails because the page stays on `/auth/check-email`
   until the 10 s timeout.
3. In `src/lib/auth-provider.tsx`, add an effect that runs when `isLoading`
   becomes false:
   - `revalidate(force: boolean, requireVisible: boolean)` returns if inactive,
     already in flight, `navigator.onLine === false`, or
     `getAccessToken()`/`getSessionSnapshot()` already exists. It skips when
     `requireVisible` and `document.visibilityState !== "visible"`, throttles
     non-forced calls to one every 2 000 ms, then calls
     `refreshSession().catch(() => undefined)` and clears the in-flight flag.
   - Listen to `focus`, `visibilitychange` (only when visible), `pageshow`, and
     `online`; call the non-forced, visible-required path.
   - Subscribe with `subscribeToSignedIn(() => revalidate(true, false))` and
     clean up the listeners and subscription.
   Do not set `auth.error` from this effect; a later successful refresh clears it
   through the existing session effect.
4. Create `useRedirectWhenAuthenticated(redirect)`:
   - Return while `auth.isLoading` or without `auth.user`.
   - `mfaRequired` → navigate to `/auth/2fa-verify?redirect=...` with
     `replace: true`.
   - Wait while `auth.profile` is missing.
   - Otherwise navigate to `nextDestination(auth.profile.username, redirect)`
     with `replace: true`.
   Use `auth.profile?.username` in the dependency list.
5. Call the hook from `useEmailForm` after computing `redirect`, and from
   `useCheckEmail` after computing a single `redirect` value from
   `safeRedirect(params.get("redirect"))`; reuse that value in `resend`.
6. Re-run the browser suite.
   **Expected:** `PASS check-email focus revalidation`, exit code 0.
7. Stop the Vite server.

**Completion:** scenario A passes, no page errors, and the pre-change run failed
on the missing navigation.

---

## Task 3: Broadcast session creation and advance open auth routes

**Files**

- `src/lib/auth-provider.tsx`
- `tests/auth-handoff-browser.mjs`

**Steps**

1. Extend the suite with scenario B:
   - Reset to `signedIn = false`.
   - Open `page1` at `/auth/check-email?...` and wait for the heading.
   - Set `signedIn = true`.
   - Open `page2` in the same browser context at
     `/auth/post-login?at=temporary-access-token&redirect=%2Fchats`.
   - Without dispatching focus or touching `page1`, wait for `page1` URL
     `/chats`.
   - Assert `page2` does not leak `temporary-access-token` in its URL.
   - Print `PASS cross-tab magic link handoff`.
   Reuse the route mocks from the same context.
2. Run the suite against Vite.
   **Expected:** scenario B fails; `page1` stays on `/auth/check-email`.
3. In `src/lib/auth-provider.tsx`, add a `useRef(false)` previous-session flag
   and an effect: when `session` becomes truthy and the previous value was
   false, call `publishSignedIn()`; always store `Boolean(session)` after.
4. Re-run the suite.
   **Expected:** both scenarios pass, exit code 0.
5. Stop the Vite server.

**Completion:** scenario B passes without a focus event, and the pre-change run
failed on the missing navigation.

---

## Task 4: Clarify the check-email handoff copy and translate it

**Files**

- `src/routes/auth.check-email.tsx`
- `src/features/auth/i18n.ts`
- `tests/auth-handoff-browser.mjs`

**Steps**

1. Add an assertion in scenario A before flipping `signedIn`: the note text
   `SilverChat will pick up your session here.` is visible on check-email.
2. Run the suite.
   **Expected:** the assertion fails; the current copy is "Open the link in this
   browser to finish signing in."
3. Replace the old note in `src/routes/auth.check-email.tsx` with:
   `Keep this window open. After you use the link, SilverChat will pick up your session here.`
   Add the Spanish key in `src/features/auth/i18n.ts`:
   `Mantén esta ventana abierta. Cuando uses el enlace, SilverChat retomará tu sesión aquí.`
   Remove the now-unused old key.
4. Run `pnpm i18n:extract`.
   **Expected:** exit code 0 and no missing-key report for the new string.
5. Re-run the suite.
   **Expected:** the copy assertion and both handoff scenarios pass.
6. Stop the Vite server.

**Completion:** the new copy renders, both languages are present, and extraction
is clean.

---

## Task 5: Full verification, UI definition of done, and commit

**Files:** all task files above.

**Steps**

1. Run `pnpm test:auth`.
   **Expected:** all `tests/auth*.test.ts` suites pass, including
   `auth-sync.test.ts`.
2. Run `pnpm typecheck`.
   **Expected:** exit code 0.
3. Run `pnpm exec biome check` on every changed/new JS/TS/JSON file.
   **Expected:** exit code 0. If Windows CRLF makes a file look clean when CI's
   LF run would not, inspect `git diff --check` and the changed files directly.
4. Run the handoff browser suite once more, plus
   `tests/auth-browser.mjs` if the existing auth flow could be affected.
   **Expected:** both exit 0.
5. UI definition of done:
   - In the handoff suite (or a focused check), assert the check-email note is
     visible and `document.documentElement.scrollWidth <= innerWidth` at 375,
     768, and 1280 CSS px.
   - Verify the note in light and `data-theme="dark"`, and with each of
     `theme-blue`, `theme-purple`, `theme-red`, `theme-orange`, `theme-yellow`,
     `theme-green` applied to `<html>`; it must remain visible and readable.
   - No new colors, animations, transitions, or layout rules are introduced, so
     there are no motion tokens or reduced-motion changes to verify.
6. Run `git fetch origin`, then `git log --oneline origin/main..HEAD` and
   `git diff --stat origin/main..HEAD`; confirm only this task's files are
   present. Do not push or open a PR.
7. Stage only the task files and commit:
   `fix: sync magic link sessions into the installed PWA`.
8. Record the completion line and final verification output.

**Completion:** test, typecheck, lint, browser, and UI checks pass; the worktree
contains one task commit and no push/PR.
