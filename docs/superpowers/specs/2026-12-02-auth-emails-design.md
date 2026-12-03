# Authentication Emails & Provider-Agnostic Delivery Design

**Date:** 2026-12-02  
**Status:** Draft (Pending Approval)  
**Branch / Worktree:** `feat/auth-email-templates` (`.worktrees/auth-email-templates`)

---

## 1. Intent & Architectural Alignment

SilverChat currently relies on Supabase Auth's default email templates and built-in mail delivery. Only one generic English email is sent for magic links, email-change confirmations are unbranded, security notifications are unconfigured, and `netlify/functions/_lib/resend.ts` only signs the resend-grant cookie (it does not send email).

This design establishes a **versioned, bilingual (`en`/`es`), brand-aligned authentication email system** that is **runtime-, auth-, and email-provider-agnostic**, aligned with [docs/provider-agnostic-architecture.md](../../provider-agnostic-architecture.md):

1. **Templates and rendering live in pure TypeScript (`server/email/`)** with zero dependencies on Netlify, Deno, Supabase, or Resend.
2. **Delivery sits behind an `EmailProvider` port** so switching from Resend to Postmark, AWS SES, SMTP, or a local dev outbox requires changing one adapter and an environment variable.
3. **Auth trigger integration is a thin adapter (`server/email/supabase-hook.ts`)** invoked by a thin endpoint wrapper (`netlify/functions/auth-send-email.ts`), so moving to Phase 2's standalone Node server or Phase 3's app-owned auth service reuses the exact same template and provider layers unchanged.

---

## 2. Scope

### Goals
- **Complete auth email catalog** in English (`en`) and Spanish (`es`), returning both HTML and plain-text (`text`) bodies plus `subject`:
  1. `magic_link` — Sign-in magic link (`email_action_type: "magiclink"`).
  2. `signup_link` — New account confirmation / first magic link (`email_action_type: "signup"`).
  3. `email_change_current` — Confirmation sent to the **current** email when `double_confirm_changes = true`, warning of the pending change to `newEmail`.
  4. `email_change_new` — Confirmation sent to the **new** email address.
  5. `reauthentication` — 6-digit OTP verification email (`email_action_type: "reauthentication"`).
  6. `security_email_changed` — Security alert after email change completes (`email_changed_notification`).
  7. `security_mfa_enrolled` — Security alert when 2FA authenticator app is enabled (`mfa_factor_enrolled_notification`).
  8. `security_mfa_unenrolled` — Security alert when 2FA authenticator app is removed (`mfa_factor_unenrolled_notification`).
  9. `security_notice` — Generic bilingual fallback for any other notification or unrecognized future `email_action_type` so webhook delivery never crashes on unexpected GoTrue event types.
- **Provider-agnostic `EmailProvider` port** with zero-dependency v1 adapters:
  - `resend` (direct `fetch` to `https://api.resend.com/emails` with `RESEND_API_KEY` and bounded timeout).
  - `console` (structured console log in local dev/test without external network calls).
  - `file` (writes `.html` + `.json` outbox files to `EMAIL_OUTBOX_DIR` for local E2E inspection).
- **Supabase Send Email Hook integration:**
  - Verifies Standard Webhooks HMAC-SHA256 signatures (`v1,whsec_...`) with pure `node:crypto` (replay window protection + timing-safe comparison).
  - Correctly handles Supabase's inverted `email_change` token mapping (`token_hash_new` -> `user.email`, `token_hash` -> `user.new_email`).
  - Builds callback links directly on SilverChat's domain (`${SITE_URL}/api/auth/callback?token_hash=...&type=...`) instead of `*.supabase.co/auth/v1/verify`.
- **Server-side locale resolution (`en` | `es`)** honoring `user_settings.language`, signup UI language metadata, and fallback to `'en'`.
- **Developer experience:** `pnpm emails:preview` script generating a local self-contained HTML gallery (`en`/`es`, desktop/mobile, plain text) and fast unit tests under `pnpm test`.

### Non-Goals
- Product or marketing emails (welcome sequences, chat digests, community invites).
- Replacing Supabase GoTrue token issuance in this task (scheduled for Phase 3 of `docs/provider-agnostic-architecture.md`).
- Editing `supabase/migrations/0001_initial_schema.sql` directly (already applied to Staging/Production; the `handle_new_user()` language fix uses a separate forward migration).
- Altering Turnstile or auth rate-limit policy.

### Anti-Goals
- Importing `@supabase/*`, `@netlify/functions`, or provider SDKs inside `server/email/templates/`, `server/email/providers/`, or `server/email/types.ts`.
- Exposing `RESEND_API_KEY` or `SEND_EMAIL_HOOK_SECRET` to Vite (`VITE_*`) or leaking email delivery errors/account existence from `POST /api/auth/signin`.
- Using inline `<svg>`, external font requests that block rendering, or mandatory remote images for the brand header (which Gmail/Outlook strip or block by default).

---

## 3. Architecture & File Layout

```text
server/
  email/
    types.ts                  # EmailProvider, EmailMessage, EmailSendResult, Locale ("en" | "es"), AuthEmailPayload
    escape.ts                 # HTML attribute/text escaping & safe URL sanitization (https/http only)
    brand.ts                  # SilverChat visual tokens (silver + neon blue), table-based layout shell, CTA button, code block, footer
    i18n.ts                   # Typed EN/ES copy dictionaries for all 9 auth email templates + shared chrome
    templates/
      index.ts                # renderAuthEmail(payload) -> { subject, html, text }
      action-link.ts          # Shared renderer for magic_link, signup_link, email_change_current, email_change_new
      reauthentication.ts     # 6-digit OTP code template
      security-notice.ts      # Security alerts (email changed, MFA enrolled/unenrolled, generic notice)
    providers/
      index.ts                # createEmailProvider(env) factory selecting resend | file | console
      resend.ts               # Resend REST fetch adapter
      console.ts              # Local stdout logger adapter
      file.ts                 # Local disk outbox adapter (.html + .json)
    supabase-hook.ts          # Standard Webhooks HMAC verifier + GoTrue payload mapper + locale/link resolver + dispatch

netlify/
  functions/
    auth-send-email.ts        # Thin HTTP wrapper: reads env, resolves user_settings.language via adminClient, calls handleSupabaseSendEmailHook
    auth-signin.ts            # Updated to accept optional `language` ("en" | "es") and pass in signInWithOtp options.data
    auth-refresh.ts           # Updated change_email flow to persist REDIRECT_COOKIE context where available
    auth-callback.ts          # Honors safe `next` fallback + handles partial double-confirm email_change (`!error && !session`)

src/
  routes/
    auth.email-change-pending.tsx  # Brief public page shown after the first of two double-confirmed email_change links succeeds
  app/
    router.tsx                     # Registers lazy `/auth/email-change-pending` route
  features/
    auth/
      i18n.ts                      # Adds bilingual copy for `/auth/email-change-pending`
      hooks/useEmailForm.ts        # Forwards active UI language on login/signup
      hooks/useCheckEmail.ts       # Forwards active UI language on resend
  lib/
    auth.ts                        # Extends `signIn()` to send optional `language`

supabase/
  migrations/
    20261202120000_handle_new_user_language.sql  # Forward migration seeding user_settings.language from raw_user_meta_data
  tests/
    handle_new_user_language.sql   # Rollback-safe SQL test verifying EN/ES/invalid metadata seeding

scripts/
  preview-emails.ts           # `pnpm emails:preview` generator writing static HTML gallery to .tmp/email-preview/index.html

tests/
  email-templates.test.ts     # Template rendering, escaping, EN/ES completeness, text fallback, provider adapters
  auth-send-email.test.ts     # Webhook signature verification, replay rejection, email_change token inversion, locale precedence
```

### Runtime & TypeScript Compatibility
- `server/email/**` uses standard ES modules + Node 24 built-ins (`node:crypto`, `node:fs/promises`, `node:path`) and `zod` (already in `dependencies`), adhering to `tsconfig.functions.json` (`module: "nodenext"`, `allowImportingTsExtensions: true`, `verbatimModuleSyntax: true`, `strict: true`, `noUncheckedIndexedAccess: true`) and Node's `--experimental-strip-types` constraints (`erasableSyntaxOnly`).
- `tsconfig.functions.json` adds `"server/**/*.ts"` and `"scripts/preview-emails.ts"` to `include` (or `server/**/*.ts` is typechecked via `pnpm typecheck`). `tsconfig.app.json` remains scoped to `src/`, keeping server code out of the browser bundle.

---

## 4. Visual Design, Responsiveness & Copy System

### Visual Identity (Modern, Futuristic & Sleek SilverChat Aesthetic)
- **Aesthetic Direction:** High-precision, futuristic metallic-silver & obsidian aesthetic aligned with SilverChat's public auth surfaces (`.public-surface`, `.auth-card-v2`, `--neon`, `--neon-end`, `--gradient-silver`).
  - **Light Mode:** Cool alabaster-silver canvas (`#EEF2F7`), crisp white elevated card (`#FFFFFF`), metallic border (`1px solid #D5DEE9`), top luminous cyan-blue accent bar (`linear-gradient(90deg, #0084FF 0%, #38BDF8 50%, #0084FF 100%)`), deep slate ink (`#0F172A`), muted steel secondary text (`#475569`).
  - **Dark Mode (`@media (prefers-color-scheme: dark)` + `[data-ogsc]`/`[data-ogsb]` progressive hooks):** Deep space obsidian canvas (`#070B12`), elevated dark-slate card (`#0F1623`), subtle cool-slate border (`1px solid #1E293B`), ice-white primary text (`#F8FAFC`), silver-slate secondary text (`#94A3B8`), luminous electric-cyan accent (`#38BDF8`).
- **Brand Header:** Pure HTML/CSS `"S"` emblem inside a rounded luminous electric-blue gradient badge (`background-color: #0084FF; background-image: linear-gradient(135deg, #38BDF8 0%, #0084FF 100%)`) paired with the `SilverChat` wordmark (`Silver` + `#0084FF`/`#38BDF8` `Chat`) and a compact category pill (`SIGN IN` / `NEW ACCOUNT` / `EMAIL VERIFICATION` / `SECURITY ALERT`). Zero `<svg>` or external `<img>` dependencies so Gmail/Outlook never strip or block the header.
- **Primary CTA:** Electric neon-blue pill/rounded button (`#0084FF` solid fallback + `linear-gradient(135deg, #0084FF 0%, #38BDF8 100%)`, `#FFFFFF` bold text, `min-height: 44px` touch target, `border-radius: 12px`), paired with a compact secondary fallback panel below: a 2px brand-gradient accent line, a pale blue tinted surface, a small diamond mark, and a short inline link (e.g. “este enlace de confirmación”) instead of a raw `token_hash` URL, so non-technical recipients can continue without reading a long URL.
- **Security / Warning Callout:** Never rely on color alone (WCAG 1.4.1)—pair semantic border/tint surfaces with explicit badge text and iconography (`!` / shield glyph) for sensitive actions (`email_change_current`, `security_mfa_unenrolled`).

### Modern Web Guidance & Full Cross-Device Responsiveness
Guided by `.agents/skills/modern-web-guidance` (`dark-mode`, `color`, `responsive-design`, `form-factor-adaptation`, `accessibility`, `typography`):
- **Email HTML (progressive enhancement + mail-client compatibility):**
  - `<html lang="en|es">`, `<meta name="viewport" content="width=device-width, initial-scale=1">`, and `<meta name="color-scheme" content="light dark">` + `:root { color-scheme: light dark; }` so mail webviews adapt native scrollbars and canvas without white flashes.
  - Fluid table-based wrapper (`width: 100%; max-width: 560px`) with `@media only screen and (max-width: 480px)` adapting outer padding, card radius, fluid full-width CTA button (`min-height: 44px`), and zero horizontal overflow down to `320px` viewports (WCAG 1.4.10 Reflow).
  - Unitless `line-height: 1.55`, `clamp()` progressive heading sizing with `px`/`rem` base fallbacks, `text-wrap: balance` on headings, `text-wrap: pretty` on body copy, `overflow-wrap: break-word` on body text, and `overflow-wrap: anywhere` on OTP blocks and security meta values.
  - Contrast >= 4.5:1 for normal text and >= 3:1 for borders/controls in both light and dark modes; explicit `1px solid` borders + `@media (forced-colors: active)` system-color fallbacks (`Canvas`, `CanvasText`, `ButtonText`, `Highlight`) so card boundaries and CTAs survive Windows High Contrast Mode.
- **Interactive Preview Gallery (`scripts/preview-emails.ts`):**
  - Semantic landmarks (`<header>`, `<nav>`, `<main>`), single `<h1>`, `color-scheme: light dark` with `light-dark()` tokens (and `@media (prefers-color-scheme: dark)` fallback), `clamp()` typography, `dvh` sizing, `44px` touch targets under `@media (pointer: coarse)`, `title`-labeled `<iframe>` previews without disabled scrolling, and explicit theme propagation (`?theme=light|dark` / `postMessage` or srcdoc rewrite) into previewed frames so light/dark inspection works reliably in Safari as well as Chromium/Firefox.

### Copy & Localization (`en` / `es`)
Every template provides:
- `subject` (concise, identifiable in inbox, no spam-trigger phrasing)
- `preheader` (hidden inbox preview summary)
- `heading`, `body` paragraphs, `ctaLabel` (when actionable), `expiryNote` (explicit `10 minutes` / `10 minutos` for links/OTPs), `fallbackText` + `fallbackLinkText` (short inline fallback link; the plain-text part keeps the direct URL), `safetyNote` ("If you didn't request this, you can safely ignore this email" or security-warning variant), and `footer` ("SilverChat · Privacy-first messaging" / "SilverChat · Mensajería con privacidad primero").
- Plain-text `text` version automatically rendered with heading, body, direct URL/code, expiry, and safety note.

---

## 5. Auth Hook Flow, Token Mapping & Locale Resolution

### Supabase Send Email Hook Verification (`server/email/supabase-hook.ts`)
1. Reads `SEND_EMAIL_HOOK_SECRET` (supports Supabase's `v1,whsec_<base64>` prefix; strips `v1,whsec_` before base64-decoding the HMAC key).
2. Validates `webhook-id`, `webhook-timestamp`, and `webhook-signature` headers:
   - Rejects missing headers or timestamps outside a ±300 second window (`401`).
   - Computes HMAC-SHA256 over `${webhookId}.${webhookTimestamp}.${rawBody}` and compares against every `v1,<sig>` entry in `webhook-signature` using `crypto.timingSafeEqual`.
3. Validates JSON payload with Zod (`user.id`, `user.email`, `user.new_email?`, `user.user_metadata?`, `email_data.email_action_type`, `token`, `token_hash`, `token_new?`, `token_hash_new?`, `redirect_to?`).

### Event & Token Mapping (Handling Supabase's Inverted `email_change` Tokens)
| `email_action_type` | Recipient(s) | Template(s) | Callback `token_hash` & `type` |
| :--- | :--- | :--- | :--- |
| `magiclink` | `user.email` | `magic_link` | `token_hash`, `type=magiclink` |
| `signup` | `user.email` | `signup_link` | `token_hash`, `type=signup` |
| `email_change` (double confirm: `user.new_email` and `token_hash_new` present) | 1. `user.email` (current)<br>2. `user.new_email` (new) | 1. `email_change_current`<br>2. `email_change_new` | 1. `token_hash_new`, `type=email_change`<br>2. `token_hash`, `type=email_change` |
| `email_change` (single confirm: only `token_hash`) | `user.new_email ?? user.email` | `email_change_new` | `token_hash`, `type=email_change` |
| `reauthentication` | `user.email` | `reauthentication` | Displays 6-digit `token` (no link) |
| `email_changed_notification` | `user.email` | `security_email_changed` | Informational (links to `${SITE_URL}/settings/account`) |
| `mfa_factor_enrolled_notification` | `user.email` | `security_mfa_enrolled` | Informational (links to `${SITE_URL}/settings/security`) |
| `mfa_factor_unenrolled_notification` | `user.email` | `security_mfa_unenrolled` | Informational (links to `${SITE_URL}/settings/security`) |
| Any other `email_action_type` | `user.email` | `security_notice` | Generic informational fallback |

### Callback URL Construction, Double-Confirmed Email Change & Cross-Browser Support
- Action links point to `${SITE_URL}/api/auth/callback?token_hash=${encodeURIComponent(hash)}&type=${encodeURIComponent(verifyType)}`.
- Because `auth-callback.ts` verifies `token_hash` via `anonClient().auth.verifyOtp(...)`, links work even when opened in a different browser or mobile mail app.
- **Double-confirmed `email_change` (`double_confirm_changes = true` on Staging/Prod):**
  - Clicking the **first** of the two confirmation links (`email_change_current` or `email_change_new`) succeeds in GoTrue (`result.error === null`) with `result.data.session === null`.
  - `auth-callback.ts` handles `type === "email_change" && !result.error && !result.data.session` by redirecting to `/auth/email-change-pending` instead of `/auth/error?code=invalid_token`.
  - `src/routes/auth.email-change-pending.tsx` (registered in `src/app/router.tsx` and translated via `src/features/auth/i18n.ts`) renders a public `<AuthFrame>` confirmation screen telling the user the first address is verified and to click the link sent to the other email address to finish updating their account (works with or without an active session cookie).
  - Clicking the **second** confirmation link completes the change in GoTrue and returns a session; `auth-callback.ts` issues the refresh cookie and redirects via `/auth/post-login` to `/settings/account` (using a safe `next=/settings/account` query parameter on `email_change` links when `REDIRECT_COOKIE` is absent).

### Locale Resolution (`en` | `es`)
1. **Frontend -> `/api/auth/signin`:** `src/lib/auth.ts` (`signIn`) and `useEmailForm` / `useCheckEmail` send the active UI `language` (`'en' | 'es'`) in the JSON body of `POST /api/auth/signin`. `auth-signin.ts` validates it with Zod (`z.enum(["en", "es"]).optional()`) and forwards `options.data = { language }` on `signInWithOtp`.
2. **Forward migration (`supabase/migrations/20261202120000_handle_new_user_language.sql`):** Updates `public.handle_new_user()` (`CREATE OR REPLACE FUNCTION`, preserving `OWNER TO postgres`, `SECURITY DEFINER`, `SET search_path = public`, and existing `REVOKE ALL` grants) to seed `user_settings.language` using a safe `CASE` (`'es'` when `NEW.raw_user_meta_data->>'language' = 'es'`, otherwise `'en'`). Because Staging/Production have `enable_confirmations = true`, new signups emit `email_action_type: "signup"` with `user_settings.language` already initialized accurately.
3. **Hook resolution (`auth-send-email.ts`):**
   - Queries `user_settings.language` by `user.id` via `adminClient()`.
   - When `email_action_type === "signup"`, still prefers `user.user_metadata?.language` if present (defensive guard before/during migration rollout), then `user_settings.language`, then `'en'`.
   - For all other actions (`magiclink`, `email_change`, security notifications), uses `user_settings.language`, falling back to `user.user_metadata?.language`, then `'en'`.

---

## 6. Environment Configuration & Provider Switching

New server-only environment variables (documented in `.env.example` and `docs/authentication.md`, never prefixed with `VITE_`):

| Variable | Required | Default | Purpose |
| :--- | :--- | :--- | :--- |
| `EMAIL_PROVIDER` | No | `console` (when unset in dev/test; set `resend` in Staging/Prod) | Selects active `EmailProvider` adapter: `resend` \| `console` \| `file` |
| `EMAIL_FROM` | When sending real mail | `SilverChat <no-reply@silverchat.online>` | Sender header (`Name <address>`) |
| `EMAIL_REPLY_TO` | No | unset | Optional `Reply-To` header |
| `RESEND_API_KEY` | When `EMAIL_PROVIDER=resend` | unset | Resend REST API bearer key |
| `SEND_EMAIL_HOOK_SECRET` | Yes for hook endpoint | unset | Standard Webhooks secret from Supabase Auth Hooks (`v1,whsec_...`) |
| `EMAIL_OUTBOX_DIR` | When `EMAIL_PROVIDER=file` | `.tmp/email-outbox` | Directory for local file outbox output |

To switch email providers later (e.g., Resend -> Postmark, AWS SES, or SMTP):
1. Add one adapter file under `server/email/providers/<provider>.ts` implementing `EmailProvider`.
2. Register its key in `server/email/providers/index.ts`.
3. Update `EMAIL_PROVIDER` and its secret in the host environment. Zero changes to templates, hook logic, or frontend auth code.

To leave Netlify Functions or Supabase Auth later:
- Move `auth-send-email.ts` handler call into the portable Node/TS backend (`server/`) reusing `server/email/supabase-hook.ts`.
- When replacing Supabase GoTrue (Phase 3), call `renderAuthEmail(...)` + `provider.send(...)` directly from the app's own auth service, removing `supabase-hook.ts` without touching any template or provider adapter.

---

## 7. Error Handling & Security

- **Webhook failure semantics:** Invalid signature or malformed payload returns `401` / `400` without invoking `EmailProvider`. Provider failures return `500` so Supabase surfaces delivery failure cleanly instead of silently succeeding; `POST /api/auth/signin` continues returning `{ ok: true }` to preserve account-enumeration protection.
- **No secret or token logging:** `console` adapter logs recipient mask/action/subject/preview path only in dev and never logs webhook secrets, API keys, or raw tokens in production (`EMAIL_PROVIDER=resend` logs only non-sensitive metadata on failure).
- **XSS & URL safety:** All interpolated fields (`email`, `newEmail`, `code`, `actionUrl`) pass through strict HTML entity escaping (`&`, `<`, `>`, `"`, `'`), and action URLs are validated as `http:`/`https:` before rendering.
- **Provider timeouts:** `ResendAdapter` enforces a `10_000 ms` `AbortSignal.timeout` so stalled upstream calls fail fast within serverless limits.

---

## 8. Verification Strategy

1. **Automated Unit Tests (`pnpm test`):**
   - `tests/email-templates.test.ts`: renders all 9 template types across `en` and `es`; asserts XSS escaping, non-empty HTML + plain-text outputs, `10 minutes` / `10 minutos` expiry presence, valid `https://` action links, and `console` / `file` / mocked `resend` provider adapters.
   - `tests/auth-send-email.test.ts`: verifies Standard Webhooks HMAC-SHA256 signatures (valid, tampered body, expired timestamp, multiple rotated signatures), `email_change` inverted token mapping (`token_hash_new` -> current email, `token_hash` -> new email), locale precedence (`signup` vs `magiclink` vs `security_*`), and error status codes.
   - Existing `tests/auth-bff.test.ts` updated/extended for optional `language` in `auth-signin.ts`, `next` param fallback, and partial `email_change` (`!error && !session`) redirect to `/auth/email-change-pending`.
2. **Database Verification (Staging):**
   - `node scripts/db-guard.mjs --expect gffdrrtatxdiucigtwdn`, apply `supabase/migrations/20261202120000_handle_new_user_language.sql` to Staging, run `pnpm exec supabase db lint --remote=gffdrrtatxdiucigtwdn`, and execute `pnpm test:db --staging supabase/tests/handle_new_user_language.sql`.
3. **Visual Inspection (`pnpm emails:preview`):**
   - Generates a single interactive HTML preview gallery in `.tmp/email-preview/index.html` containing every template in `en` and `es`, desktop/mobile toggle, and plain-text view, plus Playwright browser verification on desktop/mobile viewports (covering `/auth/email-change-pending` and the preview gallery).
4. **Static Checks:** `pnpm typecheck`, `pnpm lint`, `pnpm build`.
5. **Manual / Staging Configuration (documented clearly in handoff):**
   - Configure `RESEND_API_KEY`, `EMAIL_PROVIDER=resend`, `EMAIL_FROM`, `SEND_EMAIL_HOOK_SECRET`, and Supabase Staging Auth Hook URI pointing to the deployed Staging function URL (or tunnel during local `netlify dev`), then verify real inbox delivery in Gmail/Apple Mail.

---

## 9. Decisions Made on Your Behalf (Review Checklist)

1. **No new npm dependencies:** Pure HTML/CSS table builder + `node:crypto` Standard Webhooks verification + `fetch` to Resend REST API, rather than adding `standardwebhooks` or `resend` SDK packages.
2. **Email brand header without external images/SVG:** Styled HTML/CSS `"S"` emblem + `SilverChat` wordmark instead of `<svg>` or `<img>` URLs, so Gmail/Outlook never strip or block the header.
3. **Module location `server/email/`:** Placed outside `src/` and `netlify/functions/` to align with Phase 2's portable backend layout in `docs/provider-agnostic-architecture.md`.
4. **Signup locale propagation:** Extending `POST /api/auth/signin` with optional `language` (`en` | `es`) and seeding `user_settings.language` in `20261202120000_handle_new_user_language.sql` so brand-new Spanish signups receive their first email in Spanish and keep the preference in Settings.
5. **`auth-callback.ts` safe `next` fallback + partial `email_change` screen:** Supporting a validated `next` query parameter when `REDIRECT_COOKIE` is absent so `email_change` links opened cross-device land on `/settings/account`, and adding `/auth/email-change-pending` for the first confirmation click when GoTrue returns `!error && !session`.
