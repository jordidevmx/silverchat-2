# Realtime receiver updates and coverage

## Context

Production receivers only see changes after a reload for several surfaces. Foreground messages already arrive live, so the core Realtime transport works; the gaps are missing subscriptions, events that are never emitted, and channels that die after background/token expiry.

Root causes confirmed during investigation:

- Stories have no Realtime subscription.
- `leave_call` only writes a terminal call row when the last joined participant leaves, so a direct-call receiver never gets a `calls` update from the caller hanging up.
- Sign-out-others revokes refresh tokens without notifying the other device.
- `useChatsRealtime` filters `chat_members` to the current user, so other members joining/leaving does not refresh the chat list.
- `user_blocks` is not published and RLS only exposes rows to the blocker.
- Realtime channels closed on token expiry/background are never resubscribed.
- Channels/invitations/communities have no live coverage.

## Global constraints

- Work only in this branch/worktree.
- Staging target is `gffdrrtatxdiucigtwdn`; run `node scripts/db-guard.mjs --expect gffdrrtatxdiucigtwdn` before every Staging write.
- No production writes without explicit owner approval.
- TDD for every production change: write the failing test, watch it fail, implement, run the focused test and the full suite.
- UI changes must follow `modern-web-guidance`, reuse existing primitives, theme tokens, motion tokens, responsive widths, and translated copy with `pnpm i18n:extract`.
- Database changes require the `supabase-postgres-best-practices` rules; new RLS policies use `(select auth.uid())`, new query columns are indexed.

## Task 1: Realtime channel supervisor primitives

Add `src/lib/realtime.ts` with framework-independent helpers:

- `uniqueChannelTopic(base, entropy)` returns a topic that cannot collide with an in-flight channel teardown.
- `shouldRetryRealtimeStatus(status)` returns true for `CHANNEL_ERROR`, `TIMED_OUT`, `CLOSED`.
- `nextRealtimeRetryDelay(attempt)` returns the bounded exponential backoff.
- `shouldRefreshAfterSubscribe(previousStatus, status, hasSubscribed)` preserves the current "skip first mount, refresh on reconnect" behavior.
- `useRealtimeChannel` hook that opens one channel, applies bindings, retries, reconnects on `online`/`visibilitychange`, and exposes the status.

Tests: `tests/realtime.test.ts` for the pure helpers and the refresh decision. Watch them fail first.

Migrate `src/features/messages/lib/chatQueryPolicy.ts` `createReconnectRefresh` consumers to the new helper only where it removes duplication; keep the existing exported behavior until all call sites move.

Commit: `feat(realtime): recover dropped channels`.

## Task 2: Stories and Novedades live updates

Add `src/features/novedades/hooks/useNovedadesRealtime.ts`:

- Subscribe to `stories` (`INSERT`, `UPDATE`, `DELETE`) and invalidate `["stories", userId]`, `["my-stories", userId]`, and `["story-viewers"]` prefixes.
- Subscribe to `channel_feed_events` INSERT and invalidate `["channels", userId]`, `["discover-channels", userId]`, and `["channel-info"]`.
- Mount once in the authenticated shell.

Tests: `tests/novedades.test.ts` for the pure invalidation-key mapping; the hook itself is covered by the mapping and the live Staging suite.

Migration: `ALTER TABLE public.stories REPLICA IDENTITY FULL;` so DELETE events can evaluate the story RLS.

Commit: `feat(novedades): receive stories and channel updates live`.

## Task 3: Chat list membership and chat creation

Update `src/features/chats/hooks/useChats.ts` `useChatsRealtime`:

- Subscribe to `chat_members` without the `user_id` filter.
- Subscribe to `chats` INSERT as well as UPDATE.
- Add `message_deletions` for the current user.
- Invalidate `["chats"]`, `["community-chats"]`, `["message-requests"]`, `["chat-detail"]`, `["chat-members"]`, `["group-members"]`, and profile/contact keys on membership INSERT/DELETE.

Tests: extend `tests/chats.test.ts` or add `tests/realtime.test.ts` coverage for the invalidation mapping.

Commit: `fix(chats): refresh the list when another member changes`.

## Task 4: Blocks with visible blocker feedback

Migration:

- Add `user_blocks` to `supabase_realtime`.
- Replace `user_blocks_select_own` with a policy allowing `blocker_id = (select auth.uid()) OR blocked_id = (select auth.uid())`.
- Keep the existing `idx_user_blocks_blocked` index.

Client:

- Extend `ChatDetails` with `isBlockedByOther`; query the inverse block in `useChat`.
- Add `useBlocksRealtime` with filters for both sides; invalidate the keys in `invalidateBlockState`, `["chat-detail"]`, and `["messages"]`.
- Show a generic notice with the blocker name and disable the composer on the blocked side. Reuse `BlockedComposerBar`/`ChatHeader` before adding a component.

Tests: pure mapping for block events; `tests/chat-settings.test.ts` for the composer decision if needed. UI verification at 375/768/1280, light/dark/all accents, i18n extraction.

Commit: `feat(blocks): notify the blocked user live`.

## Task 5: Device revocation and sign-out-others

> **Integration note (2026-12-13):** PR #145 merged the session-bound device
> registry (`session_id`, `revoked_at`, delete-on-logout, refresh enforcement).
> This branch therefore does **not** add its own `devices` migration or mark
> rows in `auth-logout`; those paths follow #145. The immediate Realtime signal
> is a `devices` `AFTER DELETE` trigger that writes `device_revoked` into
> `user_events`, plus the existing `devices` UPDATE tombstone subscription.

Migration: `devices.revoked_at`/`session_id` come from the merged #145
migration; the audit migration adds the device-deletion event trigger.

BFF:

- Follow the merged #145 behavior: `auth-logout` deletes session-bound device
  rows and `auth-refresh` enforces revocation by `session_id`.

Client:

- `useSessionSecurityRealtime` subscribes to `devices` UPDATE for the current
  user; a tombstone on the current fingerprint shows the session-ended notice.
- `useUserEvents` consumes `device_revoked` rows emitted by the devices DELETE
  trigger and applies the same notice; a self-initiated logout is suppressed.
- `useDevices` hides revoked rows (from #145).

Tests: `tests/auth-bff.test.ts` for the BFF contract; pure mapping for the realtime payload.

Commit: `feat(auth): end revoked sessions on the other device`.

## Task 6: Direct call end for the receiver

Migration: update `leave_call` so direct/self calls terminate on the first joined participant leaving; group/community calls keep the last-leaver rule. Keep the terminal trigger and duration calculation.

Client:

- `useCallLifecycle` subscribes to `calls` in `answered` as well as ringing.
- The receiver receives `ended`/`canceled`/`failed` and sees `peer-hangup`/`canceled`; the incoming-ringing remote cancel also notifies instead of resetting silently.
- Extend `mapRemoteEnd` to use `ended_reason` when present.

Tests: `tests/calls-state.test.ts` for the note mapping; `supabase/tests/calls.sql` for the direct-call terminal transition.

Commit: `fix(calls): end direct calls for both participants`.

## Task 7: Channels, invitations and communities (audit)

Migration:

- Add `communities` and `community_members` to `supabase_realtime`.
- Add a per-user `user_events` table for channel invitations and community removals/role changes: `id`, `user_id`, `kind`, `payload`, `created_at`, `read_at`; RLS select own; index `(user_id, created_at desc)`; published.
- Triggers insert `user_events` for channel invitations and community removal/role changes.
- Publish `call_participants` for live group-call counts.

Client:

- `useUserEvents` subscribes to `user_events`, processes unread events on mount, invalidates invitations/communities, and marks events read.
- `useChannelsRealtime` consumes `channel_feed_events` and `user_events`.
- `useCommunitiesRealtime` consumes `communities` and `community_members`; invalidates `refreshCommunities` keys.
- `useActiveGroupCall` uses `call_participants` instead of a 10 s poll.

Tests: SQL suite `supabase/tests/realtime_coverage.sql`; unit mapping for user events.

Commit: `feat(realtime): cover channels, communities and group call participants`.

## Task 8: Live Staging verification and docs

- Add `tests/realtime-live.mjs` using `tests/lib/staging-live.mjs` to create two disposable users and assert message, story, block, device, group-membership and call events, with fixture cleanup.
- Add `supabase/tests/realtime_coverage.sql` assertions for publication membership, RLS, `user_events`, `devices.revoked_at`, and `leave_call`.
- Add a short `docs/realtime.md` with the coverage matrix and the intentional limits (profiles and presence).
- Run `pnpm test`, `pnpm typecheck`, `pnpm exec biome check` on changed files, `pnpm test:db --staging`, and `supabase db lint`.

Commit: `test(realtime): verify live receiver updates`.

## Review focus

- Any subscription that can be created twice with the same topic.
- Any event that invalidates a query key that no surface uses.
- RLS policies that expose more than the owner approved (blocker identity is approved).
- Direct-call behavior when the receiver hangs up first or both sides race.
- Reconnect behavior after a token refresh and after returning from a background tab.
