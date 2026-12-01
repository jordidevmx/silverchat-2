# Supabase API key migration design

## Goal

Remove every runtime dependency on the legacy Supabase `anon` and
`service_role` JWT keys, rename application environment variables to the
publishable/secret naming, and finish the Netlify deployment of SilverChat
without leaving hidden legacy consumers.

## Non-goals

- Rewriting historical planning records (`.roadmap/`, `.pif/`,
  `docs/superpowers/plans`, `docs/superpowers/specs`).
- Changing database roles, RLS policies, or table privileges.
- Keeping old sessions, push subscriptions, or deploy previews working.

## Naming

| Old | New | Scope |
| --- | --- | --- |
| `VITE_SUPABASE_ANON_KEY` | `VITE_SUPABASE_PUBLISHABLE_KEY` | Browser/build |
| `SUPABASE_ANON_KEY` | `SUPABASE_PUBLISHABLE_KEY` | Netlify Functions |
| `SUPABASE_SERVICE_ROLE_KEY` | `SUPABASE_SECRET_KEY` | Netlify Functions |

Edge Functions do not read either old variable. Supabase injects
`SUPABASE_PUBLISHABLE_KEYS` and `SUPABASE_SECRET_KEYS` as JSON dictionaries;
functions read the `default` entry through one shared helper.

New-format keys (`sb_publishable_…`, `sb_secret_…`) are not JWTs. They travel
in the `apikey` header. `@supabase/supabase-js` 2.118 already avoids using new
keys as the Bearer token for functions and treats them correctly for REST,
Auth, Storage, and Realtime once configured.

## Push fan-out authentication

The `send-push` Edge Function was authenticated by comparing the request
`Authorization: Bearer` value with the legacy `service_role` key. That key is
being disabled, so push fan-out moves to a dedicated high-entropy webhook
secret:

- Edge Function secret: `PUSH_WEBHOOK_SECRET` (custom name, not reserved).
- Vault secret: `push_webhook_secret` (read by `private.get_push_config()`).
- The `pg_net` triggers send `Authorization: Bearer <push_webhook_secret>`.
- The function still runs with `verify_jwt = false` and performs the
  constant-time comparison itself.

Using a dedicated secret keeps the Supabase secret key out of the database and
out of trigger configuration. The old Vault entry `push_service_role_key` is
deleted after the migration is verified.

## Edge Function key access

`supabase/functions/_shared/keys.ts` parses the JSON dictionary and returns its
`default` value (or the first string value as a fallback). Functions fail with
`server_misconfigured` instead of silently using a legacy variable.

## Deployment sequence

1. Land the code and migration on the task branch.
2. Staging: apply the migration, add the Vault webhook secret, set the Edge
   Function secret, rotate VAPID, redeploy the three functions, and verify.
3. Netlify: set the renamed build/function environment variables and deploy.
4. Production (after explicit approval): apply the migration, add the Vault
   and Edge secrets, rotate VAPID, redeploy functions, and deploy Netlify.
5. Disable the legacy API keys, then revoke the legacy JWT secret after token
   TTLs have elapsed.

## Security constraints

- No secret values in chat, logs, artifacts, or commits.
- Every Staging write passes `node scripts/db-guard.mjs --expect
  gffdrrtatxdiucigtwdn`.
- Every Production write requires explicit authorization, passes
  `node scripts/db-guard.mjs --expect lmzbaxlojgsdwgcxkmzx --allow-production`,
  and is followed by relinking the worktree to Staging.
