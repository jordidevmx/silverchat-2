# Supabase API key migration implementation plan

> **For the implementing agent:** follow TDD. Write the failing test, run it,
> then write the implementation. Steps use checkbox syntax for tracking.

**Goal:** Remove legacy Supabase `anon`/`service_role` env usage from the app,
Netlify Functions, and Edge Functions; move push fan-out to a dedicated webhook
secret; rename env vars; deploy.

**Design:** `docs/superpowers/specs/2026-12-01-supabase-api-key-migration-design.md`

---

## Task 1 — Edge Function key dictionary helper

**Files**

- Create `tests/edge-function-keys.test.ts`
- Create `supabase/functions/_shared/keys.ts`

**Step 1: failing test**

```ts
import assert from "node:assert/strict";
import test from "node:test";
import { defaultKey, requireDefaultKey } from "../supabase/functions/_shared/keys.ts";

test("defaultKey reads the default entry of a Supabase key dictionary", () => {
  assert.equal(defaultKey('{"default":"sb_publishable_a","other":"sb_publishable_b"}'), "sb_publishable_a");
  assert.equal(defaultKey('{"primary":"sb_secret_x"}'), "sb_secret_x");
  assert.equal(defaultKey(""), null);
  assert.equal(defaultKey(undefined), null);
  assert.equal(defaultKey("{not json"), null);
  assert.equal(defaultKey('{"default": 42}'), null);
});

test("requireDefaultKey throws a named configuration error", () => {
  assert.throws(() => requireDefaultKey(undefined, "SUPABASE_SECRET_KEYS"), /SUPABASE_SECRET_KEYS/);
  assert.equal(requireDefaultKey('{"default":"k"}', "SUPABASE_SECRET_KEYS"), "k");
});
```

Run: `node --experimental-strip-types --test tests/edge-function-keys.test.ts`
Expected: module not found.

**Step 2: implement**

`supabase/functions/_shared/keys.ts` exports:

```ts
export function defaultKey(raw: string | null | undefined): string | null
export function requireDefaultKey(raw: string | null | undefined, name: string): string
```

Trim values, accept only non-empty strings, tolerate malformed JSON.

**Step 3: verify** the test passes.

---

## Task 2 — `send-push` uses the webhook secret

**Files**

- Modify `supabase/functions/send-push/logic.ts`
- Modify `supabase/functions/send-push/index.ts`
- Modify `tests/send-push-logic.test.ts`

**Step 1: test**

Rename the constant-time helper test to `isAuthorizedWebhook` and add:

```ts
test("push runtime source no longer references legacy Supabase keys", () => {
  const source = readFileSync(resolve(root, "supabase/functions/send-push/index.ts"), "utf8");
  assert.equal(source.includes("SUPABASE_SERVICE_ROLE_KEY"), false);
  assert.equal(source.includes("PUSH_WEBHOOK_SECRET"), true);
  assert.equal(source.includes("SUPABASE_SECRET_KEYS"), true);
});
```

Run test — fails.

**Step 2: implement**

- Rename `isAuthorizedServiceRole` to `isAuthorizedWebhook`; keep constant-time
  compare and `Bearer ` parsing.
- In `index.ts`:
  - `const webhookSecret = Deno.env.get("PUSH_WEBHOOK_SECRET") ?? "";`
  - Reject with 503 `server_misconfigured` when missing.
  - Resolve the admin key with `requireDefaultKey(Deno.env.get("SUPABASE_SECRET_KEYS"), ...)`.
  - Update the header comment.

**Step 3: verify** send-push tests pass.

---

## Task 3 — `livekit-token` and `sign-channel-media` key dictionaries

**Files**

- Modify `supabase/functions/livekit-token/index.ts`
- Modify `supabase/functions/sign-channel-media/index.ts`

**Step 1: failing guard test** (added to `tests/edge-function-keys.test.ts`)

Scan both files and assert they do not contain `SUPABASE_ANON_KEY` or
`SUPABASE_SERVICE_ROLE_KEY`, and do contain `SUPABASE_PUBLISHABLE_KEYS` /
`SUPABASE_SECRET_KEYS`.

**Step 2: implement**

- Import `requireDefaultKey` from `../_shared/keys.ts`.
- User client: publishable key dictionary.
- Admin client: secret key dictionary.
- Resolve keys inside the existing `try` block so a missing key returns a 5xx
  JSON response instead of an unhandled crash.

**Step 3: verify.**

---

## Task 4 — Browser and Netlify Functions env rename

**Files**

- `src/lib/supabase.ts`
- `src/features/messages/lib/upload.ts`
- `src/vite-env.d.ts`
- `netlify/functions/_lib/supabase-admin.ts`
- `netlify/functions/_lib/resend.ts`
- `tests/auth-bff.test.ts`
- `tests/settings.test.ts`
- New `tests/legacy-env-keys.test.ts`

**Step 1: failing guard test**

```ts
const roots = ["src", "netlify/functions", "supabase/functions"];
for each file: assert no `VITE_SUPABASE_ANON_KEY`, `SUPABASE_ANON_KEY`,
`SUPABASE_SERVICE_ROLE_KEY`.
```

Also assert `.env.example` documents the three new names and does not use the
legacy names.

Run — fails.

**Step 2: implement**

- Browser client and XHR use `import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY`.
- `anonClient()`/`pkceClient()` use `required("SUPABASE_PUBLISHABLE_KEY")`.
- `adminClient()` uses `required("SUPABASE_SECRET_KEY")`.
- `resend.ts` HMAC uses `required("SUPABASE_SECRET_KEY")`.
- Test setup assigns `process.env.SUPABASE_PUBLISHABLE_KEY` and
  `process.env.SUPABASE_SECRET_KEY`.
- Update the `vite-env.d.ts` comment and field.

**Step 3: verify** unit tests pass and the guard test is green.

---

## Task 5 — Push trigger migration

**Files**

- Create `supabase/migrations/20261201120000_push_webhook_secret.sql`
- Modify `supabase/tests/push_notifications.sql`
- Extend `tests/send-push-logic.test.ts` migration assertions

**Step 1: failing SQL/source assertions**

- Migration source contains `push_webhook_secret` and does not contain
  `push_service_role_key` / `service_role_key` in the trigger headers.
- `supabase/tests/push_notifications.sql` asserts
  `pg_get_function_result('private.get_push_config()'::regprocedure)` contains
  `webhook_secret`, and both trigger function definitions contain
  `v_config.webhook_secret`.

**Step 2: implement migration**

```sql
DROP FUNCTION IF EXISTS private.get_push_config();

CREATE FUNCTION private.get_push_config()
RETURNS TABLE(supabase_url text, webhook_secret text)
...
  WHERE ds.name = 'push_webhook_secret'
...
REVOKE ALL ON FUNCTION private.get_push_config()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.notify_new_message() ... -- same body, webhook_secret
CREATE OR REPLACE FUNCTION public.notify_new_call() ...    -- same body, webhook_secret
```

Keep the existing header format (`Authorization: Bearer <secret>`) and the
`BEGIN/EXCEPTION` guards. Do not touch applied migration files.

**Step 3: verify** SQL text with the local unit tests; Staging SQL suite runs in
Task 9.

---

## Task 6 — Test helper and documentation

**Files**

- `tests/lib/staging-live.mjs`
- `tests/shared-roles-concurrency.mjs`
- `tests/sign-channel-media-live.mjs`
- `.env.example`
- `supabase/config.toml` (`[functions.send-push] verify_jwt = false`)
- `docs/authentication.md`
- `docs/profile-settings.md`
- `docs/chats-list.md`, `docs/chat-settings.md`, `docs/message-actions.md`,
  `docs/messages.md`, `docs/ui-foundation.md`, `docs/ui-migration-closeout.md`
- `docs/security-definer-views/README.md`
- `AGENTS.md` (browser suite env example)

**Step 1:** update `resolveAuthorizedStagingConfig` to select `type ===
"publishable"` / `type === "secret"` and return `publishableKey`/`secretKey`;
update the two consumers.

**Step 2:** update `.env.example`:

```dotenv
VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
...
SUPABASE_PUBLISHABLE_KEY=your-publishable-key
SUPABASE_SECRET_KEY=your-secret-key
VITE_VAPID_PUBLIC_KEY=your-vapid-public-key
```

Add an Edge Function secrets note for `VAPID_*` and `PUSH_WEBHOOK_SECRET`.

**Step 3:** rename env names in the listed current docs and in the AGENTS.md
browser-suite command. Do not rewrite historical plans/specs/roadmap.

---

## Task 7 — Local verification

```bash
pnpm typecheck
pnpm test
pnpm exec biome check src netlify supabase/functions tests docs/superpowers
pnpm build
```

All must pass. `pnpm test` baseline before changes was 345 passing.

---

## Task 8 — Staging rollout (pre-authorized)

1. `pnpm exec supabase link --project-ref gffdrrtatxdiucigtwdn`
2. Generate `PUSH_WEBHOOK_SECRET` into a mode-600 temp file outside the repo;
   never print it.
3. `node scripts/db-guard.mjs --expect gffdrrtatxdiucigtwdn`
4. Apply the new migration (via `db push`, or `db query -f` + `migration repair`
   when a foreign migration blocks the push).
5. Write `push_webhook_secret` to Vault; delete `push_service_role_key`.
6. Rotate Staging VAPID; `supabase secrets set` the VAPID pair and
   `PUSH_WEBHOOK_SECRET`.
7. Deploy `send-push` (no verify JWT), `livekit-token`, `sign-channel-media`.
8. `pnpm test:db --staging supabase/tests/push_notifications.sql`
9. `pnpm exec supabase db lint --remote=gffdrrtatxdiucigtwdn`
10. Zero-fixture smoke: OPTIONS 200, bad auth 401, valid webhook 200.
11. Delete the temp secret file.

---

## Task 9 — Netlify

Set these production environment variables (build + functions scopes as needed):

```
VITE_SUPABASE_URL
VITE_SUPABASE_PUBLISHABLE_KEY
VITE_TURNSTILE_SITE_KEY
VITE_VAPID_PUBLIC_KEY
SUPABASE_URL
SUPABASE_PUBLISHABLE_KEY
SUPABASE_SECRET_KEY
TURNSTILE_SECRET_KEY
SITE_URL=https://silverchat-mx.netlify.app
ALLOWED_ORIGINS=https://silverchat-mx.netlify.app
NODE_VERSION=24
PNPM_VERSION=11.7.0
```

Deploy the task branch to a draft deploy first; verify auth, storage upload,
Realtime, media signing, calls, and push. Production deploy requires the owner's
approval.

---

## Task 10 — Production key shutdown (explicit approval required)

1. Apply the migration, Vault secret, Edge secrets, VAPID rotation, and function
   deploys to `lmzbaxlojgsdwgcxkmzx` with the `--allow-production` guard.
2. Relink to Staging immediately.
3. Disable the legacy `anon` and `service_role` API keys in the Supabase
   Dashboard.
4. Wait for the access-token TTL, then rotate/revoke the legacy JWT secret.
5. Verify no legacy key usage remains (grep + live smoke).
