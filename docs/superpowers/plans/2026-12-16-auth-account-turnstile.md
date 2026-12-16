# Auth account detection and Turnstile hardening

**Goal:** Login with an email that has no account should return `account_not_found` and send the user to signup with the email and redirect preserved. Unexpected GoTrue failures should surface as `signin_unavailable` instead of a false success. The Turnstile widget and its error UI must stay contained and usable on narrow mobile viewports.

**Approved decisions:**
- Account enumeration on login is accepted (mitigated by Turnstile and Supabase throttling).
- Email delivery works for existing accounts; the missing-email report applies only to non-existent accounts.

## Task 1: Signin BFF account detection

- Modify `netlify/functions/auth-signin.ts`:
  - In `login`, map GoTrue's missing-account rejection (`signup_disabled` on `shouldCreateUser: false`) to `404 { error: "account_not_found" }`, without setting redirect or resend cookies.
  - For any other unexpected GoTrue error, return `503 { error: "signin_unavailable" }`.
  - Keep `429 rate_limited` and `captcha_failed` behavior.
- Update `tests/auth-bff.test.ts`:
  - Unknown-email login returns `404 account_not_found` and no redirect cookie.
  - Unexpected GoTrue failure returns `503 signin_unavailable`.
  - Existing success, rate-limit, captcha and signup tests stay green.

## Task 2: Signup redirect and prefilled email

- `src/features/auth/hooks/useEmailForm.ts`: handle `account_not_found` by navigating to `/auth/signup` with the submitted `email` and `redirect`.
- `src/features/auth/email-form.tsx`: read `email` from the query string to prefill signup, and show a translated notice when redirected from login.
- `src/features/auth/hooks/useCheckEmail.ts`: handle `account_not_found` on resend by redirecting to signup with the email and redirect.
- Add Spanish copy in `src/features/auth/i18n.ts` and run `pnpm i18n:extract`.
- Extend browser tests to cover login-with-unknown-email redirecting to prefilled signup.

## Task 3: Shared responsive Turnstile fallback

- Extract a shared Turnstile component used by `email-form.tsx` and `auth.check-email.tsx` (same widget config and failure state).
- Disable Cloudflare's feedback/help overlay (`feedbackEnabled: false`, `offlabelShowHelp: false`) and contain the widget in a responsive wrapper so it never causes horizontal page overflow on narrow screens.
- Keep verification failure accessible: translated error message, disabled submit, and a retry action.
- Add browser coverage for blocked/failed Turnstile at narrow and wide viewports, asserting no horizontal overflow and visible error state.

## Task 4: Documentation and verification

- Update `docs/authentication.md` endpoint contract and account-enumeration note.
- Run focused auth tests, browser tests with isolated Vite server, `pnpm build`, `pnpm exec biome check` on changed files, and `pnpm i18n:extract`.
- Commit the completed work on `fix/auth-account-turnstile` after verification.

## Task 5: Map the live GoTrue missing-account error code

Live Staging evidence: `signInWithOtp({ shouldCreateUser: false })` for an unknown email returns `422 { code: "otp_disabled", error_code: "otp_disabled", msg: "Signups not allowed for otp" }`, not `signup_disabled`. The BFF currently falls through to `503 signin_unavailable`, so the frontend never redirects to signup.

- RED: in `tests/auth-bff.test.ts`, make the login unknown-email test (and a resend-without-grant case) mock the real GoTrue payload (`otp_disabled`, 422) and expect `404 { error: "account_not_found" }` with no cookies. Run `pnpm test:auth`; expect the new tests to fail (503 signin_unavailable).
- GREEN: in `netlify/functions/auth-signin.ts`, map both `otp_disabled` and `signup_disabled` to `404 account_not_found` when `!shouldCreateUser`. Keep unexpected failures at 503.
- Run `pnpm test:auth`; all auth tests pass.

## Task 6: Turnstile load timeout fallback

Live evidence: on localhost with the real site key, if `challenges.cloudflare.com` script loads but the challenge request hangs/fails to resolve, `onError`/`onTimeout` never fire; the widget stays pending, the submit stays disabled, and no fallback shows.

- RED: extend the mocked-Turnstile section of `tests/auth-captcha-browser.mjs` with a page where the API script loads and renders a widget but never calls success/error. Assert the contained fallback error appears and the submit remains disabled without horizontal overflow at 375px. Run the browser test; expect it to time out waiting for the fallback.
- GREEN: in `src/features/auth/turnstile-field.tsx`, add a bounded load timeout (15 s) that calls `markUnavailable()` if no success/error has occurred; clear it on success/error/unmount and let a late success clear the fallback.
- Re-run the browser test and `pnpm build`; both pass.
