# Chat realtime publication fix

## Context

Production receivers never see new messages in an open conversation. The chat
list stays live, the open timeline only updates after the receiver sends,
reloads or re-enters the chat.

Root cause, reproduced on Staging: the in-chat channel binds 19 tables and two
of them are not in the `supabase_realtime` publication:

- `group_join_requests`
- `chat_invite_links`

Supabase Realtime accepts the join (`SUBSCRIBED`, no error) and then delivers
**zero** events for every table in that channel. The chat list channel only
binds published tables, which is why the sidebar kept updating. The bindings
were added by `84ac182` (2026-11-20) without a publication migration.

Measured on Staging with two real users and real RLS:

| Channel bindings | Result |
| --- | --- |
| published tables only | message event delivered |
| the real 9-filter chat set | `SUBSCRIBED`, no events |
| `messages` + `group_join_requests` | no events |
| `messages` + `chat_invite_links` | no events |
| `messages` only | event delivered |
| real 9-filter set after adding both tables to the publication | event delivered |

The fix is to publish both tables and to prevent this failure class from
regressing silently. The same hook is also migrated to the supervised
`useRealtimeChannel` so a dropped channel self-heals, and it catches up once
after a background-tab resume.

## Global constraints

- Work only in this worktree/branch (`fix/chat-realtime-publication`).
- Staging target is `gffdrrtatxdiucigtwdn`; run
  `node scripts/db-guard.mjs --expect gffdrrtatxdiucigtwdn` before every
  Staging write. No Production writes without explicit owner approval.
- TDD for every production change: write the failing test, watch it fail,
  implement, run the focused test and then the project suite.
- Database change follows `supabase-postgres-best-practices`; publishing a
  table does not widen RLS, and the existing policies stay authoritative.
- No user-facing copy changes, so `pnpm i18n:extract` is not needed.
- Keep the diff minimal: no unrelated formatting, no broad staging commands.

## Task 1: Publication fix and anti-regression guards

Steps in RED → GREEN order.

1. Add `tests/realtime-bindings.test.ts`: scan `src/**/*.ts` and `src/**/*.tsx`
   for `table: "<name>"` literals (the only occurrences are `postgres_changes`
   filters), scan `tests/realtime-live.mjs` the same way, and assert both sets
   are a subset of the audited publication list parsed from
   `supabase/tests/realtime_coverage.sql`. Run
   `node --experimental-strip-types --test tests/realtime-bindings.test.ts`.
   Expected: FAIL — the audited list still has 6 names, the client binds 19.
2. Extend the audited list in `supabase/tests/realtime_coverage.sql` to the
   full client-bound set and bump the count to 19. Run
   `pnpm test:db --staging supabase/tests/realtime_coverage.sql`.
   Expected: FAIL — 17 of the 19 listed tables are published on Staging.
3. Extend `tests/realtime-live.mjs` with two probes that use the same disposable
   users and cleanup as the existing probes:
   - `chat-view-bindings`: open the exact 9-filter set of
     `useRealtimeMessages` for alice, insert a message as bob, expect delivery.
   - `all-client-bindings`: open one channel with the union of every
     client-bound table, insert a message, expect delivery.
   Run `node tests/realtime-live.mjs`.
   Expected: FAIL — both probes report `NO-EVENT`.
4. Add `supabase/migrations/20261215120000_publish_group_invite_tables.sql`:
   idempotently add `chat_invite_links` and `group_join_requests` to
   `supabase_realtime`, guarded with `pg_publication_tables` exactly like
   `0010_message_actions.sql` and `20261213124000_realtime_audit.sql`.
5. Apply it to Staging: `db-guard`, `pnpm exec supabase db push --dry-run
   --remote=gffdrrtatxdiucigtwdn`, `pnpm exec supabase db push
   --remote=gffdrrtatxdiucigtwdn --yes`. If `DbPushMissingLocalError` reports a
   foreign unmerged migration, apply only this file with
   `pnpm exec supabase db query --remote=gffdrrtatxdiucigtwdn --yes -f <file>`
   and record it with `pnpm exec supabase migration repair --status applied
   <version>`. Never revert the foreign version.
6. Run `pnpm test:db --staging supabase/tests/realtime_coverage.sql`,
   `node --experimental-strip-types --test tests/realtime-bindings.test.ts`,
   `node tests/realtime-live.mjs` and
   `pnpm exec supabase db lint --remote=gffdrrtatxdiucigtwdn`.
   Expected: all pass, lint reports no new error.
7. Spike (not committed): create a group chat with two admins, subscribe one
   admin to `chat_invite_links`, and check whether an INSERT and an
   `is_active` UPDATE reach the subscriber under the current RLS and replica
   identity. If the UPDATE is dropped, add
   `ALTER TABLE ... REPLICA IDENTITY FULL` for the two tables to the migration,
   re-apply, re-probe, and add a `relreplident = 'f'` assertion to
   `supabase/tests/realtime_coverage.sql`. Ledger the ruling either way.

Commit: `fix(realtime): publish group invite tables for chat channels`.

## Task 2: Resume catch-up primitive

1. Add tests for `shouldRefreshOnResume(status, visibilityState, online,
   hiddenMs)` to `tests/realtime.test.ts`. Run
   `node --experimental-strip-types --test tests/realtime.test.ts`.
   Expected: FAIL — the export does not exist.
2. Implement the predicate in `src/lib/realtime.ts` (true only when the tab is
   visible, online, the channel reports `SUBSCRIBED` and it was hidden for at
   least 2000 ms). Add `refreshOnResume?: boolean` to the
   `useRealtimeChannel` options in `src/lib/realtime-react.ts`: track the last
   hidden timestamp on `visibilitychange`, and on a visible resume that does
   not already rebuild the channel or reconnect the socket, call
   `onRefresh` once.
3. Run `node --experimental-strip-types --test tests/realtime.test.ts` and
   `pnpm typecheck`. Expected: pass.

Commit: `feat(realtime): catch up after a background-tab resume`.

## Task 3: Supervise the in-chat channel

1. Add `tests/messages-realtime.test.ts` covering the pure helpers from
   `src/features/messages/lib/realtime.ts`. Run
   `node --experimental-strip-types --test tests/messages-realtime.test.ts`.
   Expected: FAIL — the module does not exist.
2. Implement `src/features/messages/lib/realtime.ts`:
   - `chatRealtimeInvalidationKeys(userId, chatId)` returns the eight keys the
     current handler invalidates, unchanged.
   - `chatRealtimeBindings({ userId, chatId, onRefresh, onVisibleRefresh })`
     returns the same nine `RealtimeBinding`s in the same order and filters.
   - `messageIdFromRealtimePayload(payload)` and
     `hasLoadedMessage(pages, messageId)` replace the inline `refreshVisible`
     logic; a receipt/reaction event refreshes when it has no message id or
     when the message is already loaded in the open timeline (matching the
     original hook), and is ignored for messages of other chats.
   - `createChatRealtimeInvalidator({ invalidate, cache, schedule, cancel })`
     coalesces bursts for 100 ms and exposes `refresh`, `refreshVisible` and
     `dispose`.
3. Run the new test. Expected: PASS.
4. Rewrite `src/features/messages/hooks/useRealtimeMessages.ts` to build the
   bindings with the new module and subscribe through
   `useRealtimeChannel(\`conversation:${userId}:${chatId}\`, bindings, {
   enabled: enabled && Boolean(userId), onRefresh: invalidator.refresh,
   refreshOnResume: true })`. Keep the cleanup timer cancellation through
   `invalidator.dispose`.
5. Run `node --experimental-strip-types --test tests/messages-realtime.test.ts
   tests/realtime.test.ts tests/messages.test.ts`, `pnpm typecheck`, and
   `pnpm exec biome check` on the changed files. Expected: pass.

Commit: `fix(messages): supervise the in-chat realtime channel`.

## Task 4: Documentation

Update `docs/realtime.md`:

- The coverage matrix keeps the chat-view row but states the channel is now
  supervised and lists the exact binding set.
- Remove `useRealtimeMessages` from the intentional-limits list.
- Add a short subsection on the silent failure mode: a table that is not in the
  `supabase_realtime` publication makes the whole channel join and deliver
  nothing, with no client-side error; the binding/publication guard tests are
  the defence.
- Mention the two new guards in the verification section.

Commit: `docs(realtime): document the chat supervisor and publication guard`.

## Task 5: Whole-suite verification

Run, in this order, reading every output:

- `pnpm test`
- `pnpm typecheck`
- `pnpm exec biome check` on the changed files
- `node tests/realtime-live.mjs` (Staging, disposable fixtures)
- `pnpm test:db --staging supabase/tests/realtime_coverage.sql`
- `pnpm exec supabase db lint --remote=gffdrrtatxdiucigtwdn`

Expected: every command green, no new lint finding, no fixture left behind.
The two-browser-session check on Staging with the owner's accounts stays a
manual confirmation because it needs two live authenticated sessions.

Commit only if the verification produced a fix; otherwise no commit.

## Review focus

- Whether any client binding still points at an unpublished table.
- Whether the audited list, the guard test and the live probe can drift apart.
- Whether `refreshOnResume` can refresh on a hidden tab or double-refresh on the
  reconnect path.
- Whether the extracted bindings preserved every filter, event and handler
  behavior, including the receipt/reaction "loaded or no id" refresh rule.
- Whether publishing the two tables widens what a non-admin can observe.
