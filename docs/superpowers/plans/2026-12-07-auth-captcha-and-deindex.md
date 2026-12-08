# Auth CAPTCHA and Search De-indexing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Require Cloudflare Turnstile for login, signup and resend with Supabase Auth validating the token, and make every public response non-indexable while opting AI crawlers out.

**Architecture:** The browser renders one Turnstile widget per auth action and posts its token to the existing BFF. The BFF forwards the token as `options.captchaToken` to `signInWithOtp`; Supabase validates it, so direct calls to the project's public `/auth/v1/otp` endpoint cannot bypass the check. In the same branch, the build stops publishing a sitemap/canonical/JSON-LD, emits `noindex` metadata and headers, and writes an AI opt-out `robots.txt`.

**Tech Stack:** TypeScript, React 19, TanStack Router, `@marsidev/react-turnstile`, Netlify Functions, Supabase Auth, Node test runner, Vite.

**Spec:** `docs/superpowers/specs/2026-12-07-auth-captcha-and-deindex-design.md`

## Global Constraints

- Do not add, remove or upgrade dependencies; `@marsidev/react-turnstile` 1.6.2 is already installed.
- Do not change DNS, Cloudflare, Netlify hosting, database schema or RLS.
- Repository artifacts (code, comments, docs, tests, commits) are written in English.
- Keep captcha policy in pure, runtime-agnostic modules where practical; serverless handlers stay thin.
- Production builds fail closed when the captcha is not configured; development builds allow the existing browser suites to run without a site key.
- Keep every user-facing string in the existing i18n catalog (`src/features/auth/i18n.ts`).
- Do not modify `.roadmap/` (historical) or `graphify-out/` (local index).

## Review Focus

- A direct anonymous-key call to `/auth/v1/otp` must be rejected once Supabase CAPTCHA is enabled; the app must never send a privileged key to skip it.
- A production login/resend without `VITE_TURNSTILE_SITE_KEY` must fail closed with a clear message, not silently submit.
- A `captcha_failed` response from Supabase must surface as a retryable user error, never as the uniform `{ ok: true }` success.
- Search-engine crawlers must be able to fetch the HTML and read `noindex`; only AI/archive crawlers get a blanket `Disallow: /`.
- Magic-link verification, PKCE exchange and token refresh must keep working without a captcha token.

---

### Task 1: Forward the CAPTCHA token to Supabase

**Files:**
- Modify: `netlify/functions/auth-signin.ts`
- Delete: `netlify/functions/_lib/turnstile.ts`
- Delete: `netlify/functions/auth-turnstile-verify.ts`
- Modify: `tests/auth-bff.test.ts`
- Modify: `.env.example`
- Modify: `netlify.toml`
- Modify: `docs/authentication.md`
- Modify: `docs/provider-agnostic-architecture.md`

**Interfaces:**
- Consumes: `signInWithOtp({ email, options: { shouldCreateUser, emailRedirectTo, captchaToken, data } })` from `@supabase/ssr`.
- Produces: `auth-signin` returns `400 { error: "captcha_failed" }` when Supabase rejects the token; a tokenless request still reaches GoTrue so the CAPTCHA-disabled local and client-first rollout windows work; every successful or uniform outcome keeps `{ ok: true }`.

- [ ] **Step 1: Write the failing BFF tests**

In `tests/auth-bff.test.ts`:
- Delete `process.env.TURNSTILE_SECRET_KEY = "test-turnstile";`.
- Replace the Cloudflare Siteverify mocks with assertions on the Supabase OTP body.
- Add the token to every `request("signin", …)` call that reaches upstream.
- Assert `body.gotrue_meta_security.captcha_token` equals the submitted token for login, signup and resend.
- Add a test where the mock Supabase response is `response({ code: 400, error_code: "captcha_failed", msg: "captcha protection: request disallowed" }, 400)` and assert `400 { error: "captcha_failed" }` with no `sb-resend` cookie.
- Add a tokenless delegation test: a signup without `turnstileToken` reaches the mocked GoTrue (assert the call) and its `captcha_failed` response maps to 400.
- Add a tokenless login/resend test: while CAPTCHA is disabled, both reach GoTrue and return 200.
- Add a test asserting the upstream `apikey` header is `test-anon`, never `test-service-only`.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm test -- tests/auth-bff.test.ts`  
Expected: FAIL because `auth-signin` still calls Cloudflare and ignores the token for login/resend.

- [ ] **Step 3: Update `netlify/functions/auth-signin.ts`**

- Remove the `verifyTurnstile` import.
- Keep `turnstileToken` optional in the Zod schema.
- Do not pre-check the token: Supabase is the verifier, and a tokenless request must still work while CAPTCHA is disabled. Spread `captchaToken` into `options` only when the token is present.
- In the error branch, after the 429 handling, return `json({ error: "captcha_failed" }, 400, headers)` when `error.code === "captcha_failed"`.
- Leave all other behaviour unchanged.
- Keep the second handler parameter for the Netlify signature but stop reading `context.ip` (for example `_context: Context`).

- [ ] **Step 4: Remove the dead verifier files**

Delete `netlify/functions/_lib/turnstile.ts` and `netlify/functions/auth-turnstile-verify.ts`.

- [ ] **Step 5: Update environment and deployment docs**

- `.env.example`: remove `TURNSTILE_SECRET_KEY` from the Netlify server block and add a comment that the Turnstile secret is configured in the Supabase dashboard, not here.
- `netlify.toml`: remove the `[context.deploy-preview.build.environment]` block and its `SECRETS_SCAN_OMIT_KEYS` comment, because the test secret no longer lives in the repository.
- `docs/authentication.md`: update the endpoint table and environment table, remove `auth-turnstile-verify`, state that Supabase validates turnstile for login/signup/resend, and replace the old "do not enable global Supabase captcha" instruction with the new setup.
- `docs/provider-agnostic-architecture.md`: change the BFF function count from 7 to 6 and remove `auth-turnstile-verify` from the list.

- [ ] **Step 6: Run the focused tests**

Run: `pnpm test -- tests/auth-bff.test.ts`  
Expected: PASS.

- [ ] **Step 7: Typecheck**

Run: `pnpm typecheck`  
Expected: PASS.

---

### Task 2: Render Turnstile for login, signup and resend

**Files:**
- Create: `src/features/auth/captcha.ts`
- Test: `tests/auth-captcha.test.ts`
- Modify: `src/features/auth/email-form.tsx`
- Modify: `src/features/auth/hooks/useEmailForm.ts`
- Modify: `src/routes/auth.check-email.tsx`
- Modify: `src/features/auth/hooks/useCheckEmail.ts`
- Modify: `src/features/auth/i18n.ts`

**Interfaces:**
- Produces: `type CaptchaMode = "disabled" | "required" | "unavailable"` and `captchaMode({ signup, siteKey, isProd }): CaptchaMode` from `src/features/auth/captcha.ts`.
- Consumes: `auth.signIn(email, mode, redirect, turnstileToken?)` already accepts the token.

- [ ] **Step 1: Write the failing mode test**

Create `tests/auth-captcha.test.ts`:

```ts
import assert from "node:assert/strict";
import test from "node:test";
import { captchaMode } from "../src/features/auth/captcha.ts";

test("signup without a site key is unavailable in every build", () => {
  assert.equal(captchaMode({ signup: true, siteKey: "", isProd: false }), "unavailable");
  assert.equal(captchaMode({ signup: true, siteKey: "", isProd: true }), "unavailable");
});

test("a configured site key requires the widget for login and signup", () => {
  assert.equal(captchaMode({ signup: false, siteKey: "key", isProd: false }), "required");
  assert.equal(captchaMode({ signup: true, siteKey: "key", isProd: true }), "required");
});

test("login and resend allow a development bypass but fail closed in production", () => {
  assert.equal(captchaMode({ signup: false, siteKey: "", isProd: false }), "disabled");
  assert.equal(captchaMode({ signup: false, siteKey: "", isProd: true }), "unavailable");
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test -- tests/auth-captcha.test.ts`  
Expected: FAIL because `src/features/auth/captcha.ts` does not exist.

- [ ] **Step 3: Implement `captchaMode`**

Create `src/features/auth/captcha.ts` with the exported type and function. Return `"required"` when `siteKey` is truthy, `"unavailable"` when `signup || isProd`, otherwise `"disabled"`.

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm test -- tests/auth-captcha.test.ts`  
Expected: PASS.

- [ ] **Step 5: Wire the widget into `EmailForm` and `useEmailForm`**

- Import `captchaMode` and compute it with `signup`, `import.meta.env.VITE_TURNSTILE_SITE_KEY` and `import.meta.env.PROD`.
- Render `<Turnstile>` for `mode === "required"` with `options={{ theme: "auto", size: "flexible", appearance: "interaction-only", action: signup ? "signup" : "login" }}`.
- For `mode === "unavailable"`, render the existing signup message for signup and a new "Sign-in is temporarily unavailable. Please try again later." message for login.
- Add a `captchaUnavailable` state set by the widget's `onError`, `onTimeout`, `onUnsupported` and `scriptOptions.onError`, with the copy "We couldn't verify your browser. Reload the page and try again.".
- Disable submit when `isSubmitting` or (`mode !== "disabled" && !token`).
- In the hook's `finally`, reset the token and widget for every mode, not only signup.
- Map `AuthError.code === "captcha_failed"` to "Verification expired. Please try again." before the 429/generic messages.
- Add every new string to both the English source and the Spanish catalog in `src/features/auth/i18n.ts`.

- [ ] **Step 6: Wire the widget into the resend flow**

- `useCheckEmail`: add the same `captchaMode` computation (with `signup: false`), token/widget state, error mapping and reset in `finally`; pass the token as the fourth `auth.signIn` argument.
- `src/routes/auth.check-email.tsx`: render the widget for `required`, the unavailable message for `unavailable`, and disable resend when the mode is not `disabled` and no token exists. The widget obtains its token automatically and resets after each attempt; the user only interacts when Cloudflare asks.
- Keep the 60-second cooldown intact.
- Wire `scriptOptions.onError`, `onTimeout` and `onUnsupported` to the same recovery state in both forms, so a blocked Turnstile script shows the reload message instead of an empty widget.

- [ ] **Step 7: Run the focused tests and typecheck**

Run: `pnpm test -- tests/auth-captcha.test.ts tests/auth-bff.test.ts`  
Run: `pnpm typecheck`  
Expected: PASS.

- [ ] **Step 8: Verify the browser auth paths**

Start an isolated Vite server with disposable values and no `VITE_TURNSTILE_SITE_KEY`, then run `node tests/auth-browser.mjs`.  
Expected: the signup "temporarily unavailable" assertion and the login flow still pass (the suite's onboarding tail fails on Spanish-locale hosts because of the i18n base commit; that is pre-existing).

Start a second Vite server with `VITE_TURNSTILE_SITE_KEY=1x00000000000000000000AA` and run `node tests/auth-captcha-browser.mjs` with Cloudflare blocked.  
Expected: the login page shows "We couldn't verify your browser. Reload the page and try again." and keeps submit disabled.

---

### Task 3: Publish noindex and an AI opt-out robots.txt

**Files:**
- Modify: `scripts/site-metadata.ts`
- Modify: `scripts/vite-plugin-seo.ts`
- Modify: `netlify.toml`
- Modify: `tests/site-metadata.test.ts`
- Modify: `tests/vite-plugin-seo.test.ts`
- Modify: `supabase/config.toml`

**Interfaces:**
- Produces: `NOINDEX_DIRECTIVES = "noindex, nofollow, noarchive, nosnippet, noimageindex"` and `AI_CRAWLERS: readonly string[]` from `scripts/site-metadata.ts`.
- `renderSeoBlock(route)` keeps title/description/OG/Twitter and adds the robots meta; it no longer emits canonical or JSON-LD.
- `renderRobotsTxt()` returns the general allow plus AI/archive disallows and no sitemap line.
- `renderSitemapXml` is removed.

- [ ] **Step 1: Write the failing metadata tests**

In `tests/site-metadata.test.ts`:
- Replace the canonical/JSON-LD assertions with:
  - `assert.match(block, new RegExp('<meta name="robots" content="' + NOINDEX_DIRECTIVES + '" />'))`
  - `assert.equal(block.includes('rel="canonical"'), false)`
  - `assert.equal(block.includes("application/ld+json"), false)`
- Rewrite the robots test to assert `User-agent: *`, `Allow: /`, each `AI_CRAWLERS` entry followed by `Disallow: /`, and no `Sitemap:` line.
- Delete the sitemap test and the authenticated-prefix test.
- Keep the origin, unique title/description, social-length and `routeUrl` tests.

In `tests/vite-plugin-seo.test.ts`:
- Assert noindex in the injected head.
- Assert each route still gets its own title and `og:url`.
- Assert no canonical and no JSON-LD.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm test -- tests/site-metadata.test.ts tests/vite-plugin-seo.test.ts`  
Expected: FAIL because the generator still emits canonical, JSON-LD and a sitemap.

- [ ] **Step 3: Update `scripts/site-metadata.ts`**

- Add `NOINDEX_DIRECTIVES` and the `AI_CRAWLERS` list from the spec.
- Remove `DISALLOWED_PREFIXES`, `renderSitemapXml`, and the now-unused `changefreq`/`priority` fields from `PublicRoute` and `PUBLIC_ROUTES`.
- In `renderSeoBlock`, add the robots meta after the description and remove the canonical link and the JSON-LD script; keep OG/Twitter.
- Rewrite `renderRobotsTxt` with the general allow, one `User-agent`/`Disallow: /` block per AI crawler, `ia_archiver`, and no `Sitemap:` line.
- Update the file header comments so they describe metadata/noindex instead of SEO/sitemap.

- [ ] **Step 4: Update `scripts/vite-plugin-seo.ts`**

Remove the `renderSitemapXml` import and the `sitemap.xml` write. Keep the per-route HTML prerender and `robots.txt` write. Update the comments and the error text only where they mention the sitemap.

- [ ] **Step 5: Add the response header**

In `netlify.toml`, add `X-Robots-Tag = "noindex, nofollow, noarchive, nosnippet, noimageindex"` to the existing `[[headers]] for = "/*"` block.

- [ ] **Step 6: Document the hosted CAPTCHA setting**

In `supabase/config.toml`, extend the commented `[auth.captcha]` block with a note that Staging and Production enable Turnstile in the Supabase dashboard and that local `supabase start` keeps it disabled.

- [ ] **Step 7: Run the focused tests**

Run: `pnpm test -- tests/site-metadata.test.ts tests/vite-plugin-seo.test.ts`  
Expected: PASS.

- [ ] **Step 8: Build and inspect the output**

Run: `pnpm build`  
Expected: PASS and `dist/robots.txt` contains the AI blocks, `dist/index.html` contains the noindex meta and no canonical/JSON-LD, `dist/auth/login/index.html` does the same, and `dist/sitemap.xml` does not exist.

---

### Task 4: Whole-branch verification and commit

**Files:** none expected; fix only failures caused by this branch.

- [ ] **Step 1: Run the full unit suite**

Run: `pnpm test`  
Expected: PASS, including the new auth and metadata tests.

- [ ] **Step 2: Run typechecking and formatting**

Run: `pnpm typecheck`  
Run: `pnpm exec biome check netlify/functions/auth-signin.ts src/features/auth scripts/site-metadata.ts scripts/vite-plugin-seo.ts tests/auth-bff.test.ts tests/auth-captcha.test.ts tests/auth-captcha-browser.mjs tests/site-metadata.test.ts tests/vite-plugin-seo.test.ts`  
Expected: PASS.

- [ ] **Step 3: Build**

Run: `pnpm build`  
Expected: PASS.

- [ ] **Step 4: Verify the Turnstile failure path in a browser**

Start Vite with `VITE_TURNSTILE_SITE_KEY=1x00000000000000000000AA`, run `node tests/auth-captcha-browser.mjs`, and confirm the recovery message.  
Expected: PASS.

- [ ] **Step 5: Inspect the served contract**

Run: `Get-Content dist/robots.txt` and `Select-String -Path dist/index.html -Pattern 'robots|canonical|ld\\+json'`.  
Expected: AI disallows, noindex present, canonical and JSON-LD absent.

- [ ] **Step 6: Review the branch**

Run: `git status --short` and `git diff --stat`. Confirm every changed file belongs to this task and no `.roadmap/`, `graphify-out/` or `.env` file is staged.

- [ ] **Step 7: Commit**

Stage only the task files, inspect the staged diff, and commit in English:

```bash
git commit -m "feat(auth): require Turnstile for all auth flows and de-index the site"
```

---

## Manual follow-up after merge (owner)

1. Enable Authentication → Bot and Abuse Protection → CAPTCHA → Turnstile in Staging (`gffdrrtatxdiucigtwdn`) and Production (`lmzbaxlojgsdwgcxkmzx`).
2. Confirm the Turnstile widget allows the production, `www`, Staging and localhost hostnames.
3. Deploy the client first, then enable CAPTCHA; verify login, signup, resend, magic link, refresh and MFA.
4. Verify that a direct anon-key `/auth/v1/otp` request without a token returns `captcha_failed`.
5. After the de-index deploy, request removal of `https://silverchat.online/` in Google Search Console and Bing Webmaster Tools; confirm a live URL reports `noindex` and re-check `site:` listings later.
