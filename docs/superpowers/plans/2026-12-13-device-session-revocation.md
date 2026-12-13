# Device Session Revocation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make "Sign out all other devices" actually end those sessions, keep the Devices page limited to live sessions, and add a per-device sign-out action.

**Architecture:** Bind each `public.devices` row to the GoTrue session that registered it through a `session_id` claim, and enforce revocation in the refresh BFF (GoTrue exposes no per-session revoke API). Per-device revocation writes a tombstone (`revoked_at`) that blocks the next refresh; `local`, `global` and `others` logouts delete rows after GoTrue revokes the sessions. A 90-second presence heartbeat turns a tombstone into a full client sign-out within ~90 seconds.

**Tech Stack:** React 19 + TanStack Query/Router, Netlify Functions (TypeScript), Supabase Auth/PostgREST/Postgres, Node test runner, Playwright-core browser suite.

**Spec:** This plan is the design record for issue scope approved in the 2026-12-13 session; the conversation checkpoint is the source of the agreed requirements (no separate spec file exists).

## Global Constraints

- All repository artifacts are English; the interactive chat may be Spanish.
- No new dependencies. No production deployment or push without explicit approval.
- UI copy goes through `t()` with Spanish in `src/i18n/locales/es.ts`; run `pnpm i18n:extract`.
- Theme tokens only (`var(--neon)`, `color-mix(in oklab, …)`, `var(--duration-*)`); responsive at 375/768/1280; reduced-motion-safe.
- Before any UI edit, run the project `modern-web-guidance` skill (`search` → `retrieve` → verify) and close the task with its disclosure.
- Database changes follow `supabase-postgres-best-practices`: least-privilege grants, partial indexes for the live-row queries, atomic `ON CONFLICT` upsert, short transactions.
- Staging writes require `node scripts/db-guard.mjs --expect gffdrrtatxdiucigtwdn` to exit `0` first; never link Production.
- `authenticated` must not be able to write `session_id`/`revoked_at` or delete `devices` rows (a revoked device must not be able to erase its tombstone).
- The per-device revoke target is `device_id` (row id). The session id never crosses the wire.
- A revoked session's refresh response must clear the refresh cookie; the rotated cookie set earlier in the handler must not survive.

## Review Focus

1. A revoked device still holds a valid JWT for up to ~1 h: it must not erase its tombstone (DELETE revoked) and must not refresh successfully (401 + cleared cookie).
2. The 401 `session_revoked` path must not return the rotated refresh cookie, or the revoked session keeps living.
3. Re-login on the same fingerprint must clear `revoked_at`; otherwise a visible device stays locked out.
4. The heartbeat must sign out only when the row exists and is revoked; a missing or legacy row must never force sign-out.
5. The current device must never expose a revoke button nor be revocable by `device_id` (409), and legacy rows must stay hidden.

---

## Task 1: Device session binding migration, types and SQL contract

**Files:**
- Create: `supabase/migrations/20261213120000_device_session_binding.sql`
- Create: `supabase/tests/device_sessions.sql`
- Modify: `src/types/database.ts:879-923`

**Interfaces:**
- Produces: `public.devices.session_id uuid`, `public.devices.revoked_at timestamptz`; `authenticated` loses `DELETE` on `public.devices`; policy `devices_delete_own` is dropped.
- Produces: `src/types/database.ts` `devices.Row.session_id: string | null`, `.revoked_at: string | null`, optional in Insert/Update.

- [ ] **Step 1: Write the failing SQL suite**

Follow `supabase/tests/profile_settings.sql`. Fixtures: one legacy row (`session_id` null), one live row, one tombstone, one row owned by a second user. Assert:
- `has_table_privilege('authenticated','public.devices','DELETE') = false`
- `has_column_privilege('authenticated','public.devices','session_id','UPDATE') = false`
- `has_column_privilege('authenticated','public.devices','revoked_at','UPDATE') = false`
- as `authenticated` with `request.jwt.claims`: own rows visible, foreign row hidden
- update `last_active_at` and `push_subscription` succeeds; update `session_id` / `revoked_at` fails with `permission denied`; delete fails with `permission denied`
- the live predicate (`session_id is not null and revoked_at is null`) returns only the live row

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm test:db --staging supabase/tests/device_sessions.sql`
Expected: FAIL — column `session_id` does not exist / `devices_delete_own` still grants delete.

- [ ] **Step 3: Write the migration**

```sql
ALTER TABLE public.devices
  ADD COLUMN IF NOT EXISTS session_id uuid,
  ADD COLUMN IF NOT EXISTS revoked_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_devices_live
  ON public.devices(user_id, last_active_at DESC)
  WHERE revoked_at IS NULL AND session_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_devices_session
  ON public.devices(user_id, session_id)
  WHERE session_id IS NOT NULL;

REVOKE DELETE ON public.devices FROM authenticated;
DROP POLICY IF EXISTS "devices_delete_own" ON public.devices;
```

No column grants for `session_id`/`revoked_at`: the service role is the only writer.

- [ ] **Step 4: Apply only this migration to Staging**

Run: `node scripts/db-guard.mjs --expect gffdrrtatxdiucigtwdn`
Run: `pnpm exec supabase db push --dry-run --remote=gffdrrtatxdiucigtwdn`
If another branch's unmerged migration blocks `db push`, apply `pnpm exec supabase db query --remote=gffdrrtatxdiucigtwdn --yes -f supabase/migrations/20261213120000_device_session_binding.sql` and repair only `20261213120000`.

- [ ] **Step 5: Re-run the SQL suite until green**

Run: `pnpm test:db --staging supabase/tests/device_sessions.sql`
Expected: PASS (suite ends with `ROLLBACK`).

- [ ] **Step 6: Update generated types by hand**

Add `revoked_at` and `session_id` alphabetically to the `devices` `Row`, `Insert` and `Update` blocks in `src/types/database.ts`. Do not run `pnpm db:types` (it would pull unrelated Staging drift).

- [ ] **Step 7: Verify and commit**

Run: `pnpm exec supabase db lint --remote=gffdrrtatxdiucigtwdn`
Expected: no errors for `public.devices`.
Commit: `feat(db): bind devices to auth sessions`

## Task 2: Refresh enforcement for revoked sessions

**Files:**
- Modify: `netlify/functions/_lib/supabase-admin.ts:55-62`
- Modify: `netlify/functions/auth-refresh.ts:82-120`
- Test: `tests/auth-bff.test.ts`

**Interfaces:**
- Consumes: `session_id` and `revoked_at` from Task 1.
- Produces: `export function claim(token: string, name: string): unknown` in `_lib/supabase-admin.ts`; `assurance` delegates to it.
- Produces: `POST /api/auth/refresh` → `401 { error: "session_revoked" }` with the refresh cookie cleared when the session's device row is tombstoned.

- [ ] **Step 1: Extend the test token helper**

`token(aal: string, sessionId?: string)` adds `session_id` to the JWT payload when provided; `session(aal, refresh, sessionId?)` forwards it. Omitting it keeps current tests unchanged.

- [ ] **Step 2: Write the failing tests**

1. Refresh with a tombstoned row (`revoked_at` non-null): 401 `session_revoked`; response `set-cookie` contains the refresh-cookie clear; an admin logout request with `scope=local`; a `DELETE` on `/rest/v1/devices` filtered by the row id; no device upsert.
2. Normal refresh: the upsert body includes `session_id` and `revoked_at: null`.
3. A token without a `session_id` claim performs no revocation lookup.

Run: `pnpm test:auth`
Expected: FAIL — no revocation lookup, no `session_revoked`.

- [ ] **Step 3: Implement**

Add `claim()` and refactor `assurance` to `claim(token, "aal") ?? null`. In `auth-refresh.ts`, after `session.user = fresh.user` and before the MFA gate/upsert:
- `const sid = claim(session.access_token, "session_id")`; if it is a non-empty string, select `id, revoked_at` from `devices` by `user_id` and `session_id` with the admin client.
- If the row is tombstoned: `await adminClient().auth.admin.signOut(session.access_token, "local")` (log failure, continue), delete the row by `id`, and return `json({ error: "session_revoked" }, 401, headers)` with `headers.set("Set-Cookie", clearCookie(REFRESH_COOKIE))`.
- Include `session_id: sid ?? undefined` and `revoked_at: null` in the upsert payload.

- [ ] **Step 4: Verify and commit**

Run: `pnpm test:auth`
Expected: PASS, including the existing fingerprint and MFA tests.
Commit: `feat(auth): block refresh for revoked device sessions`

## Task 3: Delete device rows on logout scopes

**Files:**
- Modify: `netlify/functions/auth-logout.ts:20-28`
- Test: `tests/auth-bff.test.ts`

**Interfaces:**
- Consumes: `claim()` from Task 2.
- Produces: after a successful `admin.signOut`, `local` deletes the current session's row, `others` deletes every other row, `global` deletes all rows for the user.

- [ ] **Step 1: Write the failing tests**

Mock GoTrue logout and PostgREST deletes. Assert:
- `local` → DELETE filtered by `user_id` and `session_id`
- `others` → DELETE filtered by `user_id` and `or=(session_id.is.null,session_id.neq.<sid>)`
- `global` → DELETE filtered only by `user_id`
- a failed delete still returns `{ ok: true }`

Run: `pnpm test:auth`
Expected: FAIL — no DELETE requests.

- [ ] **Step 2: Implement**

Resolve `sid = claim(auth.token, "session_id")`. After `admin.signOut` succeeds, delete as above with the admin client. Log delete errors; do not fail the response.

- [ ] **Step 3: Verify and commit**

Run: `pnpm test:auth`
Expected: PASS.
Commit: `feat(auth): delete device rows when sessions end`

## Task 4: Per-device revocation endpoint

**Files:**
- Create: `netlify/functions/auth-revoke-device.ts`
- Modify: `src/lib/auth.ts`
- Test: `tests/auth-bff.test.ts`

**Interfaces:**
- Produces: `POST /api/auth/revoke-device` body `{ device_id: uuid }` →
  `200 { ok: true }` | `400 invalid_request` | `401 no_session` | `403 mfa_required` | `404 device_not_found` | `409 current_device` | `503 revoke_unavailable`.
- Produces: `export function revokeDevice(deviceId: string): Promise<{ ok: boolean }>` in `src/lib/auth.ts`.

- [ ] **Step 1: Write the failing tests**

1. Non-uuid body → 400.
2. AAL1 with a verified factor → 403 `mfa_required`.
3. Foreign, missing, or legacy (`session_id` null) row → 404.
4. Row bound to the caller's session → 409 `current_device`.
5. Success → update payload `{ revoked_at: <ISO>, push_subscription: null }` and `{ ok: true }`.
6. Already revoked → `{ ok: true }` without a second visible change.

Run: `pnpm test:auth`
Expected: FAIL — 404 (function missing).

- [ ] **Step 2: Implement the handler**

`guard(req)` → `authenticated(req)` → zod `{ device_id: z.uuid() }` → AAL2 gate parity with `scope=others` → admin select `id, session_id, revoked_at` by `device_id` and `user_id` → reject current session and legacy rows → update `revoked_at` and `push_subscription: null` → `{ ok: true }`.

- [ ] **Step 3: Add the client function**

```ts
export function revokeDevice(deviceId: string) {
  return authApi<{ ok: boolean }>("revoke-device", { device_id: deviceId });
}
```

- [ ] **Step 4: Verify and commit**

Run: `pnpm test:auth`
Expected: PASS.
Commit: `feat(auth): add per-device session revocation`

## Task 5: Live-only device queries and heartbeat enforcement

**Files:**
- Modify: `src/features/settings/hooks.ts:55-69`
- Modify: `src/features/settings/hooks/useSecuritySummary.ts:14,50-55`
- Modify: `src/app/security-banners.tsx:67-72`
- Modify: `src/lib/auth-provider.tsx:183-206`
- Modify: `src/lib/devices.ts`
- Test: `tests/device-presence.test.ts` (new)

**Interfaces:**
- Produces: `export function isPresenceRevoked(row: { revoked_at: string | null } | null | undefined): boolean` in `src/lib/devices.ts`.
- Produces: list, summary and banner queries filter `revoked_at is null AND session_id is not null`.

- [ ] **Step 1: Write the failing unit test**

`tests/device-presence.test.ts`: `null → false`, `{ revoked_at: null } → false`, `{ revoked_at: "2026-12-13T00:00:00Z" } → true`.

Run: `node --experimental-strip-types --test tests/device-presence.test.ts`
Expected: FAIL — export missing.

- [ ] **Step 2: Implement the predicate and filters**

Add `isPresenceRevoked`, then add the two filters to `useDeviceList`, `useSecuritySummary` (removing `THIRTY_DAYS_MS`) and the security banner query.

- [ ] **Step 3: Implement the heartbeat**

Move `signOut` above the presence effect. The devices update chains `.is("revoked_at", null).select("id")`. If it returns zero rows without error, confirm with `select("id, revoked_at")` by user and fingerprint; only `isPresenceRevoked(row)` triggers `void signOut(false).catch(() => undefined)`, guarded so it runs once.

- [ ] **Step 4: Verify and commit**

Run: `node --experimental-strip-types --test tests/device-presence.test.ts tests/settings.test.ts tests/security-banners.test.ts`
Expected: PASS.
Commit: `feat(settings): enforce revoked devices client-side`

## Task 6: Per-device sign-out UI, copy and browser coverage

**Files:**
- Modify: `src/routes/settings.devices.tsx`
- Modify: `src/features/settings/hooks/useSettingsDialogActions.ts`
- Modify: `src/i18n/locales/es.ts`
- Modify: `src/styles/settings.css`
- Modify: `tests/settings-browser.mjs`

**Interfaces:**
- Consumes: `revokeDevice()` from Task 4 and the live-row filters from Task 5.
- Produces: `useDeviceRevoke(deviceId: string, onClose: () => void)` returning `{ ...useAction(), confirm() }`; invalidates `["devices"]` and `["security-summary"]`.

- [ ] **Step 1: Run the mandatory modern-web-guidance pass**

Search for the confirmation dialog, accessible button naming, and narrow-row wrapping capabilities; read the matching guides; apply them.

- [ ] **Step 2: Add the row action**

Extract `DeviceRow` inside `settings.devices.tsx` with its own confirm state and `useDeviceRevoke`. Render a `Button variant="ghost" size="sm"` with visible `t("Sign out")` and `aria-label={t("Sign out {device}", { device: t(device.device_name) })}`. Hide it when the fingerprint is missing or matches. Confirm with `SettingsDialog` (`canClose={!busy}`), body `t("That device will need to sign in again.")`.

- [ ] **Step 3: Fix invalidation**

`useDeviceRevoke` invalidates `["devices"]` and `["security-summary"]`. `useOtherDevicesConfirmation` must also invalidate `["devices"]`.

- [ ] **Step 4: Copy and styles**

Add to `src/i18n/locales/es.ts`: `"Sign out {device}"`, `"Sign out {device}?"`, `"That device will need to sign in again."`, `"Device signed out"`. Run `pnpm i18n:extract`. Add a `.device-row-actions` rule with `flex-wrap`, `min-width: 0`, and no horizontal overflow at 375 px; tokens only.

- [ ] **Step 5: Extend the browser suite**

Make the `/rest/v1/devices` mock stateful (GET filtered by `revoked_at`/`session_id`, PATCH updates, HEAD count) and mock `/api/auth/revoke-device`. Assert: the current row has no sign-out button; revoking the other row removes it without reload; `others` removes other rows without reload; no overflow at 375/768/1280.

Run: `node tests/settings-browser.mjs` against an isolated Vite server.
Expected: PASS including the new assertions.

- [ ] **Step 6: Commit**

Commit: `feat(settings): add per-device sign out action`

## Task 7: End-to-end verification

- [ ] `pnpm exec biome check` on touched files (report only pre-existing CRLF noise; do not reformat untouched lines).
- [ ] `pnpm test` and `pnpm typecheck`.
- [ ] `pnpm test:db --staging supabase/tests/device_sessions.sql` and `pnpm exec supabase db lint --remote=gffdrrtatxdiucigtwdn`.
- [ ] Manual Staging check with two browsers via `pnpm review`: per-device revoke kicks within ~90 s, row disappears; `others` updates without reload; re-login on the same fingerprint restores the row.
- [ ] Commit any fix; request push/PR approval.
