# Auth CAPTCHA and search de-indexing design

## Intent

SilverChat is a private messaging app. The owner wants two outcomes without adding
infrastructure coupling:

1. Automated agents should not be able to create accounts or start a sign-in flow,
   and Cloudflare Turnstile should be part of login as well as signup.
2. The site must disappear from search engines (Google, Bing/DuckDuckGo, Brave and
   any other crawler that honours the standard signals), including the public
   landing and auth routes.

The owner explicitly rejected a site-wide challenge page in front of every visit:
it adds friction for humans, buys little for an app whose valuable data already
sits behind a session and RLS, and would require moving DNS to Cloudflare. The
project also wants to remain easy to migrate off Netlify, Supabase and React.

## Goals

- Turnstile is required for `signup`, `login` and `resend` (not for every visit).
- Supabase Auth validates the Turnstile token, so a direct call to
  `https://<project>.supabase.co/auth/v1/otp` cannot bypass the CAPTCHA.
- Magic-link verification, PKCE exchange, refresh and MFA keep working unchanged.
- Every response carries `noindex`; no sitemap, canonical URL or structured data is
  published; `robots.txt` opts AI crawlers out.
- The app still loads for humans, keeps per-route titles and social previews, and
  keeps working offline through the PWA.

## Non-goals

- A Cloudflare WAF challenge page or any site-wide "prove you are human" gate.
- Moving DNS away from Porkbun or proxying the site through Cloudflare.
- Blocking every non-browser client with an edge User-Agent filter. `robots.txt`
  is advisory; the hard account boundary is the CAPTCHA plus RLS.
- Removing Netlify, Supabase or the React stack.
- Changing existing database schema or RLS policies.

## Anti-goals

- Locking humans out because the CAPTCHA widget fails to render, without a clear
  recovery path.
- Breaking the PWA or the magic-link callback while hardening auth.
- Leaving `robots.txt`/`sitemap.xml`/JSON-LD behind so crawlers still discover the
  site.
- Hiding the whole site from search-engine crawlers before they can read the
  `noindex` signal.

## Current state

- `src/features/auth/email-form.tsx` renders Turnstile only when `signup` is true.
- `netlify/functions/auth-signin.ts` verifies the token itself only for
  `mode: "signup"` and ignores it for login/resend.
- `netlify/functions/_lib/turnstile.ts` calls Siteverify and checks the echoed
  `hostname` and `action === "signup"`.
- `netlify/functions/auth-turnstile-verify.ts` is a standalone endpoint that no
  client code calls.
- `src/routes/auth.check-email.tsx` / `useCheckEmail.ts` resend without a token.
- `scripts/site-metadata.ts` and `scripts/vite-plugin-seo.ts` deliberately publish
  an indexable site: `Allow: /`, a three-URL sitemap, canonical links and JSON-LD.
- Production is served by Netlify; DNS lives at Porkbun. No Cloudflare zone is in
  front of the site.

## Approaches considered

### A. Cloudflare proxy + WAF managed challenge (the screenshot)

Config-only and the strongest bot signal, but it requires moving nameservers,
breaks Netlify certificate provisioning while proxied, hides the real client IP
from Functions, and puts security policy in a vendor dashboard. Rejected because
the owner wants infrastructure independence and the friction is not justified.

### B. Site-wide Turnstile gate in a Netlify Edge Function

Possible with a portable core, but it challenges every visitor, needs a signed
gate cookie, breaks link previews unless bots are allowlisted, and still cannot
stop a headless browser that solves the challenge. Rejected as unnecessary.

### C. Auth-only Turnstile, validated by Supabase (chosen)

Turnstile appears on the three actions that can send email or create a session.
Supabase Auth enforces the token at the identity layer, which closes the public
`/auth/v1/otp` bypass. The rest of the site stays fast and frictionless.

## Decisions

### Client

- `EmailForm` renders Turnstile for login and signup. It stays invisible until
  Cloudflare needs interaction (`appearance: "interaction-only"`), keeps distinct
  `action` values (`signup`, `login`), and resets the widget after every attempt.
- `CheckEmailPage` gets an invisible widget for the resend action. It obtains a
  token automatically and resets after each attempt, so the user only interacts
  with a challenge when Cloudflare asks for one.
- If `VITE_TURNSTILE_SITE_KEY` is missing:
  - development builds allow submit so the existing browser suites keep working;
  - production builds fail closed with a clear "verification unavailable" message.
- The client sends `captcha_failed` from the BFF to a dedicated user-facing message
  and resets the widget so the user can retry.
- If the Turnstile script, iframe, timeout or unsupported-browser callback fires,
  the form shows the recovery message and keeps submit disabled instead of failing
  silently with an empty widget.

### BFF

- `auth-signin` forwards the token as `options.captchaToken` when present to
  `pkceClient(...).auth.signInWithOtp`. It deliberately does not pre-check that the
  token exists: Supabase is the verifier, a tokenless request must still work while
  CAPTCHA is disabled, and the client-first rollout must not lock out old PWA
  bundles before CAPTCHA is switched on.
- It maps Supabase's `captcha_failed` error to `400 { error: "captcha_failed" }`;
  all other email outcomes stay uniform (`{ ok: true }`) and the 429 throttle keeps
  its current response.
- Once CAPTCHA is enabled, Supabase rejects a missing or invalid token, so the
  public `/auth/v1/otp` endpoint is still closed to direct tokenless calls.
- The custom `verifyTurnstile` helper and the unused `auth-turnstile-verify`
  endpoint are removed. `TURNSTILE_SECRET_KEY` leaves the Netlify environment; the
  secret lives in the Supabase project configuration.
- The resend grant cookie stays as an additional, email-bound throttle.

### Supabase

- Enable Authentication -> Bot and Abuse Protection -> CAPTCHA -> Turnstile in the
  Staging and Production projects.
- The Turnstile widget must allow the production, `www`, Staging and localhost
  hostnames as applicable.
- Verified in the GoTrue source: CAPTCHA is enforced on `/signup`, `/recover`,
  `/resend`, `/magiclink`, `/otp` and the password grant. It is not enforced on
  `/verify`, `grant_type=pkce`, `grant_type=refresh_token` or `grant_type=id_token`,
  so the existing callback and session flows are safe.

### Search de-indexing

- Add `X-Robots-Tag: noindex, nofollow, noarchive, nosnippet, noimageindex` to all
  responses through `netlify.toml`.
- Add the equivalent `<meta name="robots">` to the generated head block.
- Remove the `<link rel="canonical">` and JSON-LD from the generated head block;
  keep title, description and Open Graph/Twitter cards for link previews.
- Stop generating `sitemap.xml` and stop advertising it in `robots.txt`.
- Rewrite `robots.txt`:
  - a general `User-agent: *` with no blanket `Disallow`, so Googlebot/Bingbot can
    fetch the page and read the `noindex` signal;
  - explicit `Disallow: /` for the main AI crawlers (GPTBot, OAI-SearchBot,
    ChatGPT-User, ClaudeBot, Claude-User, anthropic-ai, PerplexityBot,
    Perplexity-User, Google-Extended, CCBot, Bytespider, Amazonbot,
    Applebot-Extended, Meta-ExternalAgent, Meta-ExternalFetcher, cohere-ai,
    Diffbot, DeepseekBot, GrokBot, MistralAI-Crawler, Omgilibot, Timpibot,
    ImagesiftBot and ia_archiver).
- Keep the prerendered public HTML per route for titles and previews; it now carries
  `noindex` and no canonical/structured data.

### Rollout

1. Deploy the client and BFF that already send and forward tokens, with Supabase
   CAPTCHA still disabled. The BFF forwards the token only when present, so old PWA
   bundles keep working during this window. Verify login/signup/resend locally and
   on Staging.
2. Enable CAPTCHA on Staging, verify login, signup, resend, magic link, refresh and
   MFA, and verify that a direct anon-key call to `/auth/v1/otp` without a token is
   rejected with `captcha_failed`.
3. Enable CAPTCHA on Production after the client has been live long enough for PWA
   users to pick up the new bundle.
4. After the de-index deploy, request removal in Google Search Console and Bing
   Webmaster Tools; confirm `noindex` with a live URL test and re-check `site:`
   listings after a few weeks.

## Risks and mitigations

- **Lost action/hostname check**: Supabase's Siteverify call does not check the
  echoed action. Cloudflare's widget hostname allowlist remains the mitigation.
- **`remoteip` mismatch**: GoTrue sends Siteverify the IP of the requesting server
  (the Netlify Function), not the visitor. Turnstile documents `remoteip` as
  optional and lists no mismatch error code, but Staging verification is mandatory.
  If it rejects, fall back to verifying in the BFF (accepting the direct-call
  bypass) as a separate decision.
- **PWA users on an old bundle** cannot sign in after CAPTCHA is enabled until they
  update. Deploy the client first and use the existing update banner; for the
  owner's own devices a refresh is enough.
- **Fail-closed**: a Cloudflare or Supabase outage blocks sign-in. This is the cost
  of real enforcement; the UI must explain it instead of failing silently.
- **Deploy previews** that use Turnstile test keys cannot satisfy the real Staging
  secret. Auth on previews may stop working; that is acceptable for this task.
- **Stale search results** are not removed instantly. `noindex` needs a recrawl;
  the console removal requests cover the gap.

## Manual steps outside the repository

- Supabase Dashboard: enable Turnstile CAPTCHA for Staging (`gffdrrtatxdiucigtwdn`)
  and Production (`lmzbaxlojgsdwgcxkmzx`).
- Cloudflare Turnstile: confirm the widget hostnames and keep the secret available
  for both Supabase projects.
- Google Search Console: request removal of the `https://silverchat.online/`
  prefix and confirm the live URL reports `noindex`.
- Bing Webmaster Tools: remove/block the same prefix (covers DuckDuckGo).
- Re-check Brave/Yandex listings after a few weeks.

## Left to the builder

- Exact file changes, tests and verification commands are defined in the
  implementation plan.
- Any decision to add an edge User-Agent filter or a site-wide gate is a separate
  task; it is not part of this design.
