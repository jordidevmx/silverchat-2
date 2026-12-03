# Authentication Emails & Provider-Agnostic Delivery Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Note: per `AGENTS.md`, follow TDD per task and commit at the end of the completed, verified work turn rather than creating microcommits per step.

**Goal:** Build a versioned, bilingual (`en`/`es`), futuristic/responsive authentication email system behind a provider-agnostic `EmailProvider` port and Supabase Send Email Hook, plus full double-confirmed email change and signup-locale support.

**Architecture:** Pure runtime-agnostic TypeScript in `server/email/` owns HTML/text rendering, localization, provider adapters (`resend`, `console`, `file`), and Standard Webhooks verification. Thin Netlify Functions (`auth-send-email.ts`, updated `auth-signin.ts`, `auth-callback.ts`) wire Supabase Auth and `user_settings.language` to the pure core, backed by a forward SQL migration for `handle_new_user()`, a static preview gallery (`pnpm emails:preview`), and a public `/auth/email-change-pending` route.

**Tech Stack:** TypeScript (`nodenext`, `erasableSyntaxOnly`), Node 24 (`node:test`, `node:crypto`, `--experimental-strip-types`), Zod, React 19 + TanStack Router (for `/auth/email-change-pending`), Supabase Postgres + Netlify Functions, Biome.

**Spec:** [2026-12-02-auth-emails-design.md](../specs/2026-12-02-auth-emails-design.md)

## Global Constraints

- Zero new npm dependencies (`package.json` dependencies unchanged).
- No imports of `@supabase/*`, `@netlify/functions`, or provider SDKs inside `server/email/types.ts`, `server/email/escape.ts`, `server/email/brand.ts`, `server/email/i18n.ts`, `server/email/templates/**`, or `server/email/providers/**`.
- Pure HTML/CSS `"S"` emblem + `SilverChat` wordmark in email header (no `<svg>` or external `<img>`).
- Strict HTML entity escaping on all dynamic inputs and `http:`/`https:`-only URL validation.
- Explicit `<html lang="en|es">`, `<meta name="color-scheme" content="light dark">`, `@media (prefers-color-scheme: dark)`, `@media (forced-colors: active)`, `1px solid` borders, `>= 44px` CTA touch targets, `320px` reflow (`overflow-wrap: anywhere` on long URLs/OTPs).
- `POST /api/auth/signin` must always return `{ ok: true }` on provider/account outcomes (anti-enumeration).
- Never expose `RESEND_API_KEY` or `SEND_EMAIL_HOOK_SECRET` in `VITE_*` variables, logs, or responses.

## Review Focus

- **Malformed or unsafe URLs (`javascript:`, `data:`, control chars) passed into `actionUrl`:** `escape.ts` `sanitizeUrl` must reject non-`http:`/`https:` URLs cleanly (throwing or falling back safely) so untrusted strings never enter `href`.
- **Supabase `email_change` inverted tokens (`token_hash_new` vs `token_hash`):** `supabase-hook.ts` must pair `token_hash_new` with `user.email` (`email_change_current`) and `token_hash` with `user.new_email` (`email_change_new`) when `user.new_email` is present.
- **Standard Webhooks rotated/multiple signatures and clock-skew replay:** `supabase-hook.ts` must split space-separated `webhook-signature` entries (`v1,<sig>`), match any valid signature in constant time, and reject missing/expired (`> 300s`) timestamps with `401`.
- **Cross-device first click on double-confirmed `email_change` (`!error && !session`):** `auth-callback.ts` must redirect `type === "email_change"` with `session === null` to `/auth/email-change-pending` instead of `/auth/error?code=invalid_token`, and second click without `REDIRECT_COOKIE` must honor safe `next=/settings/account`.
- **Invalid or missing `language` in `auth.users.raw_user_meta_data`:** `20261202120000_handle_new_user_language.sql` must use a safe `CASE` so arbitrary metadata strings (`"fr"`, `""`, `null`) default to `'en'` without raising an enum cast error.

---

### Task 1: Email Core Types, Escaping, Brand Layout Shell & i18n

**Files:**
- Modify: `tsconfig.functions.json`
- Modify: `.gitignore`
- Create: `server/email/types.ts`
- Create: `server/email/escape.ts`
- Create: `server/email/brand.ts`
- Create: `server/email/i18n.ts`
- Test: `tests/email-templates.test.ts`

**Interfaces:**
- Produces:
  - `Locale = "en" | "es"`
  - `AuthEmailTemplateId = "magic_link" | "signup_link" | "email_change_current" | "email_change_new" | "reauthentication" | "security_email_changed" | "security_mfa_enrolled" | "security_mfa_unenrolled" | "security_notice"`
  - `AuthEmailInput`, `RenderedEmail { subject: string; html: string; text: string }`, `EmailMessage`, `EmailSendResult`, `EmailProvider`
  - `escapeHtml(value: string): string`, `sanitizeHttpUrl(rawUrl: string): string`
  - `renderEmailLayout(options: LayoutOptions): string`
  - `EMAIL_COPY: Record<Locale, EmailLocaleCopy>`

- [ ] **Step 1: Add `"server/**/*.ts"` and `"scripts/**/*.ts"` to `tsconfig.functions.json`, add `.tmp/` to `.gitignore`**

- [ ] **Step 2: Write failing tests in `tests/email-templates.test.ts` for `escapeHtml`, `sanitizeHttpUrl`, and `renderEmailLayout`**
  - Assert `escapeHtml('<script>"x\'&</script>')` escapes `& < > " '`.
  - Assert `sanitizeHttpUrl("javascript:alert(1)")` throws and `sanitizeHttpUrl("https://silverchat.online/api/auth/callback?token_hash=abc")` returns normalized URL.
  - Assert `renderEmailLayout` includes `lang="es"`, `<meta name="color-scheme" content="light dark">`, `@media (prefers-color-scheme: dark)`, `@media (forced-colors: active)`, `overflow-wrap: anywhere`, `min-height: 44px` on CTA, no `<svg`, and `SilverChat` HTML lockup.

- [ ] **Step 3: Run `pnpm test` to verify failing test**
  - Run: `node --experimental-strip-types --test tests/email-templates.test.ts`
  - Expected: FAIL with module not found.

- [ ] **Step 4: Implement `server/email/types.ts`, `server/email/escape.ts`, `server/email/brand.ts`, and `server/email/i18n.ts`**
  - `brand.ts`: futuristic metallic-silver light mode (`#EEF2F7` / `#FFFFFF` / `#D5DEE9` / `#0084FF` -> `#38BDF8`) and obsidian dark mode (`#070B12` / `#0F1623` / `#1E293B` / `#38BDF8`), Outlook dark-mode `[data-ogsc]`/`[data-ogsb]` hooks, `clamp()` responsive headline sizing with `px` fallback, `text-wrap: balance` / `pretty`, `@media only screen and (max-width: 480px)` responsive rules down to `320px`, forced-colors borders/button rules.
  - `i18n.ts`: complete `en` and `es` copy for all 9 templates (`subject`, `preheader`, `badge`, `heading`, `intro`, `detail`, `ctaLabel`, `fallbackLabel`, `expiryNote`, `safetyNote`, `footer`, `tone`), including `"10 minutes"` / `"10 minutos"`.

- [ ] **Step 5: Run `tests/email-templates.test.ts` to verify pass**
  - Run: `node --experimental-strip-types --test tests/email-templates.test.ts`
  - Expected: PASS.

---

### Task 2: All 9 Bilingual Auth Email Templates

**Files:**
- Create: `server/email/templates/action-link.ts`
- Create: `server/email/templates/reauthentication.ts`
- Create: `server/email/templates/security-notice.ts`
- Create: `server/email/templates/index.ts`
- Modify: `tests/email-templates.test.ts`

**Interfaces:**
- Consumes: `server/email/types.ts`, `server/email/escape.ts`, `server/email/brand.ts`, `server/email/i18n.ts`
- Produces: `renderAuthEmail(input: AuthEmailInput): RenderedEmail`

- [ ] **Step 1: Add failing tests to `tests/email-templates.test.ts` covering all 9 templates in `en` and `es`**
  - Iterate over all 9 `AuthEmailTemplateId` variants in both `"en"` and `"es"`.
  - Verify `subject`, `html`, and `text` are non-empty, `html` has `<html lang="${locale}">`, action templates contain sanitized `actionUrl`, `reauthentication` contains the 6-digit OTP code, `email_change_current` & `email_change_new` render escaped `newEmail` / `currentEmail`, and XSS payloads in `email` or `newEmail` are escaped in HTML.

- [ ] **Step 2: Run test to verify failure**
  - Run: `node --experimental-strip-types --test tests/email-templates.test.ts`
  - Expected: FAIL (`templates/index.ts` not found).

- [ ] **Step 3: Implement `action-link.ts`, `reauthentication.ts`, `security-notice.ts`, and `templates/index.ts`**
  - Keep plain-text generation shared/consistent so `text` always includes heading, summary, URL or OTP code, expiry, and safety note.

- [ ] **Step 4: Run test to verify pass**
  - Run: `node --experimental-strip-types --test tests/email-templates.test.ts`
  - Expected: PASS.

---

### Task 3: `EmailProvider` Port & Adapters (`resend`, `console`, `file`)

**Files:**
- Create: `server/email/providers/console.ts`
- Create: `server/email/providers/file.ts`
- Create: `server/email/providers/resend.ts`
- Create: `server/email/providers/index.ts`
- Modify: `tests/email-templates.test.ts`

**Interfaces:**
- Consumes: `server/email/types.ts` (`EmailProvider`, `EmailMessage`, `EmailSendResult`)
- Produces:
  - `createConsoleEmailProvider(): EmailProvider`
  - `createFileEmailProvider(outboxDir: string): EmailProvider`
  - `createResendEmailProvider(config: { apiKey: string; from: string; replyTo?: string }): EmailProvider`
  - `createEmailProvider(env?: Record<string, string | undefined>): EmailProvider`

- [ ] **Step 1: Add failing tests in `tests/email-templates.test.ts` for `console`, `file`, `resend` (mocked `fetch`), and `createEmailProvider`**
  - `file` writes `<timestamp>-<id>.html` and `.json` inside a temp directory.
  - `resend` sends `Authorization: Bearer ...` POST to `https://api.resend.com/emails` with `from`, `to`, `subject`, `html`, `text`, optional `reply_to`, `tags`, and throws on non-2xx HTTP response.
  - `createEmailProvider({ EMAIL_PROVIDER: "resend" })` without `RESEND_API_KEY` throws explicit config error; defaults to `console` when `EMAIL_PROVIDER` is unset.

- [ ] **Step 2: Run test to verify failure**

- [ ] **Step 3: Implement `console.ts`, `file.ts`, `resend.ts`, and `providers/index.ts`**
  - `resend.ts` uses `AbortSignal.timeout(10_000)` and avoids logging secrets or tokens.

- [ ] **Step 4: Run `tests/email-templates.test.ts` to verify pass**

---

### Task 4: Supabase Send Email Hook & Netlify Endpoint

**Files:**
- Create: `server/email/supabase-hook.ts`
- Create: `netlify/functions/auth-send-email.ts`
- Create: `tests/auth-send-email.test.ts`

**Interfaces:**
- Consumes: `renderAuthEmail` (`server/email/templates/index.ts`), `EmailProvider` (`server/email/types.ts`), `createEmailProvider` (`server/email/providers/index.ts`), `adminClient`/`required` (`netlify/functions/_lib/supabase-admin.ts`)
- Produces:
  - `verifyStandardWebhook(rawBody: string, headers: Headers, secret: string, nowSeconds?: number): boolean`
  - `handleSupabaseSendEmailHook(req: Request, deps: HookDependencies): Promise<Response>`
  - Default Netlify Function handler in `netlify/functions/auth-send-email.ts`

- [ ] **Step 1: Write failing tests in `tests/auth-send-email.test.ts`**
  - Signature checks: valid `v1,whsec_` signature, rotated space-separated multiple signatures (`v1,bad v1,good`), tampered body -> `401`, missing headers -> `401`, timestamp outside ±300s -> `401`, non-POST -> `405`.
  - Token & link mapping:
    - `magiclink` -> 1 email to `user.email` with `/api/auth/callback?token_hash=...&type=magiclink`.
    - `signup` -> 1 email to `user.email` with `/api/auth/callback?token_hash=...&type=signup`.
    - Double-confirm `email_change` -> 2 emails: `email_change_current` to `user.email` using **`token_hash_new`** (`next=/settings/account`), `email_change_new` to `user.new_email` using **`token_hash`** (`next=/settings/account`).
    - Single-confirm `email_change` -> 1 email to `user.new_email ?? user.email` using `token_hash`.
    - `reauthentication`, `email_changed_notification`, `mfa_factor_enrolled_notification`, `mfa_factor_unenrolled_notification`, and unknown action type -> `security_notice` fallback.
  - Locale precedence: `signup` prefers `user_metadata.language` over `user_settings.language`; `magiclink` / `email_change` / notifications prefer `user_settings.language` over `user_metadata.language`; defaults to `"en"`.
  - Provider error -> `500`.

- [ ] **Step 2: Run `node --experimental-strip-types --test tests/auth-send-email.test.ts` to verify failure**

- [ ] **Step 3: Implement `server/email/supabase-hook.ts` and `netlify/functions/auth-send-email.ts`**

- [ ] **Step 4: Run `tests/auth-send-email.test.ts` to verify pass**

---

### Task 5: Signup Language Propagation, Callback Partial Email Change & `/auth/email-change-pending`

**Files:**
- Modify: `src/lib/auth-provider.tsx`
- Modify: `netlify/functions/auth-signin.ts`
- Modify: `netlify/functions/auth-callback.ts`
- Create: `src/routes/auth.email-change-pending.tsx`
- Modify: `src/app/router.tsx`
- Modify: `src/features/auth/i18n.ts`
- Modify: `tests/auth-bff.test.ts`

**Interfaces:**
- Consumes: `readStoredLanguage`, `detectDeviceLanguage` (`src/lib/language.ts`), `AuthFrame` (`src/features/auth/components.tsx`), `useAuthText` (`src/features/auth/i18n.ts`), `safeRedirect` (`netlify/functions/_lib/cors.ts`)
- Produces:
  - `POST /api/auth/signin` optional `language: "en" | "es"` propagated to `signInWithOtp` `options.data`
  - `GET /api/auth/callback` handling `type === "email_change" && !result.error && !result.data.session` -> `/auth/email-change-pending` and safe `next` param fallback
  - Public route `/auth/email-change-pending` (`EmailChangePendingPage`)

- [ ] **Step 1: Add failing tests in `tests/auth-bff.test.ts`**
  - `auth-signin`: accepts `language: "es"` and passes `data: { language: "es" }` to GoTrue `/otp`; rejects invalid language (`"fr"`) with `400`.
  - `auth-callback`: when `type=email_change` and GoTrue `/verify` returns `{ user, session: null }` (first click of double confirm), redirects `303` to `/auth/email-change-pending`; when `type=email_change` returns a session and no `REDIRECT_COOKIE` is present but `?next=/settings/account` is passed, redirects via `/auth/post-login?at=...&redirect=%2Fsettings%2Faccount` (while still sanitizing unsafe `?next=//evil.com` to `/chats`).

- [ ] **Step 2: Run `pnpm test:auth` to verify failure**

- [ ] **Step 3: Implement updates in `auth-signin.ts`, `auth-callback.ts`, `src/lib/auth-provider.tsx`, `src/routes/auth.email-change-pending.tsx`, `src/app/router.tsx`, and `src/features/auth/i18n.ts`**

- [ ] **Step 4: Run `pnpm test:auth` to verify pass**

---

### Task 6: Forward SQL Migration (`handle_new_user`) & Staging DB Verification

**Files:**
- Create: `supabase/migrations/20261202120000_handle_new_user_language.sql`
- Create: `supabase/tests/handle_new_user_language.sql`

- [ ] **Step 1: Write rollback-safe SQL test `supabase/tests/handle_new_user_language.sql`**
  - Inserts test users into `auth.users` inside `BEGIN; ... ROLLBACK;` with `raw_user_meta_data` containing `'{"language":"es"}'`, `'{"language":"en"}'`, `'{}'`, and `'{"language":"invalid"}'`, asserting `public.user_settings.language` is `'es'`, `'en'`, `'en'`, and `'en'` respectively.

- [ ] **Step 2: Create `supabase/migrations/20261202120000_handle_new_user_language.sql`**
  - `CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public` with safe `CASE` seeding `user_settings.language`, preserving `OWNER TO postgres` and `REVOKE ALL` privileges.

- [ ] **Step 3: Apply & verify on Staging (`gffdrrtatxdiucigtwdn`)**
  - Ensure worktree is linked to Staging (`powershell -File scripts/setup-supabase.ps1 -Staging` if `.temp/project-ref` absent).
  - Run `node scripts/db-guard.mjs --expect gffdrrtatxdiucigtwdn`.
  - Push/apply migration to Staging, run `pnpm exec supabase db lint --remote=gffdrrtatxdiucigtwdn`, and run `pnpm test:db --staging supabase/tests/handle_new_user_language.sql`.

---

### Task 7: Preview Gallery (`pnpm emails:preview`), Documentation & Full Verification

**Files:**
- Create: `scripts/preview-emails.ts`
- Modify: `package.json`
- Modify: `.env.example`
- Modify: `docs/authentication.md`

- [ ] **Step 1: Implement `scripts/preview-emails.ts` and add `"emails:preview": "node --experimental-strip-types scripts/preview-emails.ts"` to `package.json`**
  - Renders all 9 templates × 2 locales (`en`, `es`) into `.tmp/email-preview/index.html` with semantic landmarks (`<header>`, `<nav>`, `<main>`), `<h1>`, `color-scheme: light dark`, `light-dark()` + `@media (prefers-color-scheme: dark)` fallback, desktop/mobile viewport toggle (`320px` / `600px`), light/dark frame switcher (propagating theme explicitly into `iframe` `srcdoc` so Safari and Chromium both render accurately), plain-text tab, and `44px` coarse-pointer targets.

- [ ] **Step 2: Update `.env.example` and `docs/authentication.md`**
  - Document `EMAIL_PROVIDER`, `EMAIL_FROM`, `EMAIL_REPLY_TO`, `RESEND_API_KEY`, `SEND_EMAIL_HOOK_SECRET`, `EMAIL_OUTBOX_DIR`, `pnpm emails:preview`, and Supabase Auth Hook setup.

- [ ] **Step 3: Run full verification suite**
  - `pnpm emails:preview`
  - `pnpm test`
  - `pnpm typecheck`
  - `pnpm lint`
  - `pnpm build`
  - Browser verification (Playwright) against `.tmp/email-preview/index.html` and `/auth/email-change-pending` on desktop (`1280x800`) and mobile (`320x640` / `390x844`) viewports checking zero horizontal overflow and zero console/page errors.

- [ ] **Step 4: Commit task changes on `feat/auth-email-templates`**
  - Verify `git status`, `git log --oneline main..HEAD`, and `git diff --stat main..HEAD`; stage only task files and commit. (Ask before pushing or creating PR if not already authorized; note user already asked to keep branch updated on remote—confirm/check before pushing final commit or report cleanly.)
