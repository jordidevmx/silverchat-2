# Group Invite Preview Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show the invited group's avatar, name, clamped description, helper text, and actions on the invite route.

**Architecture:** Add token-scoped preview and avatar-authorization RPCs, extend the existing signing edge function, isolate Supabase calls in a feature lib, and rebuild the invite card with a reusable avatar fallback and responsive line-clamp disclosure.

**Tech Stack:** PostgreSQL/Supabase RPC + Storage signing edge function, React + TanStack Query/Router, Tailwind utilities, Node test runner, Playwright browser suite.

**Spec:** `docs/superpowers/specs/2026-12-16-group-invite-preview-design.md`

## Global Constraints

- Work only in this worktree/branch (`feat/group-invite-preview-card`).
- Staging target is `gffdrrtatxdiucigtwdn`; run `node scripts/db-guard.mjs --expect gffdrrtatxdiucigtwdn` before every Staging write. Never touch Production.
- TDD for every production change: observe the focused test fail for the expected reason, implement minimally, rerun focused and project tests.
- No new dependencies. Theme-aware tokens only; no raw color literals. Translations for every new string in Spanish; run `pnpm i18n:extract`.
- Never stage `graphify-out/` or unrelated files.

## Review Focus

- A valid invite whose group description is whitespace-only: no empty description block or toggle.
- A group name or description containing a long unbroken word at 375 px: no horizontal overflow.
- Avatar signing failure, missing avatar, and image load failure: fallback icon remains, no broken image.
- Invite revoked between preview and join: join failure stays visible and translated when recognized.
- Storage RLS remains membership-only; preview/avatar RPCs reject anon and non-MFA callers.

## Task 1: Database preview and avatar authorization

**Files:**
- Create: `supabase/migrations/20261216120000_group_invite_preview.sql`
- Create: `supabase/tests/group_invite_preview.sql`
- Modify: `src/types/database.ts`

**Interfaces:**
- Produces `public.get_group_invite_preview(p_token text) returns jsonb`:
  `{ name: string, description: string | null, has_avatar: boolean }` or `null`.
- Produces `public.authorize_group_invite_avatar_read(p_token text) returns table(bucket text, path text)`.

- [ ] Write the rollback-safe SQL suite covering valid preview shape (exactly 3 keys, no avatar path), no description, no avatar, invalid/revoked token, MFA required, anon denied, and avatar authorization.
- [ ] Run `pnpm test:db --staging supabase/tests/group_invite_preview.sql` before the migration. Expected: FAIL because the functions do not exist.
- [ ] Add the migration with both functions, `STABLE SECURITY DEFINER SET search_path = ''`, auth + MFA checks, owner `postgres`, and grants only to `authenticated`.
- [ ] Link worktree to Staging, run db guard, apply the migration, rerun the SQL suite. Expected: PASS. Run `pnpm exec supabase db lint --remote=gffdrrtatxdiucigtwdn`.
- [ ] Update `src/types/database.ts` function entries.
- [ ] Commit (`feat: add token-scoped group invite preview RPCs`).

## Task 2: Signing edge function support

**Files:**
- Modify: `supabase/functions/sign-channel-media/logic.ts`
- Modify: `supabase/functions/sign-channel-media/index.ts`
- Modify: `tests/sign-channel-media-logic.test.ts`

**Interfaces:**
- Consumes `authorize_group_invite_avatar_read(p_token)`.
- Produces `isValidGroupInviteToken(value: unknown): value is string` and payload
  `{ kind: "group_invite_avatar", token }` returning `{ signedUrl, expiresIn: 900 }`.

- [ ] Add failing unit tests for token validation (empty, non-string, oversized, valid hex token). Run the focused test. Expected: FAIL because helper is missing.
- [ ] Add the helper in `logic.ts`; implement the `group_invite_avatar` branch in `index.ts` calling the authorization RPC under the user client and signing with the admin client at 900 s TTL.
- [ ] Rerun focused test and existing signing logic tests. Expected: PASS.
- [ ] Commit (`feat: sign group invite avatar with invite token`).

## Task 3: Group invite feature data boundary

**Files:**
- Create: `src/features/group-invite/lib/groupInvite.ts`
- Create: `tests/group-invite.test.ts`

**Interfaces:**
- Produces `GroupInvitePreview { name: string; description: string | null; hasAvatar: boolean }`.
- Produces `JoinGroupInviteOutcome = { type: "joined"; chatId: string } | { type: "pending_approval" } | { type: "processed" }`.
- Produces `parseGroupInvitePreview(value: unknown): GroupInvitePreview | null`,
  `parseJoinGroupInviteResult(result: unknown): JoinGroupInviteOutcome`,
  `fetchGroupInvitePreview(token)`, `fetchGroupInviteAvatarUrl(token)`, and
  `joinGroupViaInvite(token)`.

- [ ] Write failing unit tests for null/object/JSON-string previews, whitespace descriptions, malformed payloads, plain uuid join results, JSON-string results, and pending status. Run `node --experimental-strip-types --test tests/group-invite.test.ts`. Expected: FAIL because module is missing.
- [ ] Implement the lib using only this module for Supabase calls (`rpc` and `functions.invoke("sign-channel-media", ...)`).
- [ ] Rerun the focused test. Expected: PASS.
- [ ] Commit (`feat: add group invite preview data boundary`).

## Task 4: Invite card UI and browser verification

**Files:**
- Create: `src/features/group-invite/components/GroupInvitePage.tsx`
- Modify: `src/routes/_authenticated.chats.join.$token.tsx`
- Modify: `src/components/ui/avatar.tsx`
- Modify: `src/i18n/locales/es.ts`
- Create: `tests/group-invite-browser.mjs`

**Interfaces:**
- Consumes Task 3 functions.
- Route `JoinGroupInvitePage` continues to be the lazy-loaded named export.
- `Avatar` accepts optional `fallback?: ReactNode`.

- [ ] Write the browser suite first with mocked auth/PostgREST/edge boundaries: 375/768/1280 line counts, toggle without losing full DOM text, short/empty description, photo and fallback, invalid link, load failure + retry, join navigation, dark/accent themes, no overflow, keyboard focus.
- [ ] Start an isolated Vite server with disposable env values and run `node tests/group-invite-browser.mjs`. Expected: FAIL against the current generic card.
- [ ] Add the fallback prop to `Avatar`; build `GroupInvitePage` with centered avatar, eyebrow/name heading, evolving description disclosure, states, and preserved actions. Replace the route body with a re-export. Add Spanish copy in `es.ts` and run `pnpm i18n:extract`.
- [ ] Rerun browser suite. Expected: PASS.
- [ ] Run `pnpm test`, `pnpm typecheck`, focused `pnpm exec biome check` on changed JS/TS files, and `pnpm exec vite build`. Expected: PASS.
- [ ] Commit (`feat: present group details on invite card`).

## Final verification

- [ ] Whole-branch review; fix Critical/Important findings with RED→GREEN tests.
- [ ] Confirm git diff contains only task files and no graphify artifacts.
