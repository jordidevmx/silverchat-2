# Realtime coverage

SilverChat keeps every receiver surface live through one supervised Realtime
layer instead of ad-hoc `supabase.channel()` calls.

## Supervision

- `src/lib/realtime.ts` owns topic uniqueness, exponential backoff, resubscribe
  after `CHANNEL_ERROR`/`TIMED_OUT`/`CLOSED`, and one cache refresh per
  successful reconnect.
- `src/lib/realtime-react.ts` (`useRealtimeChannel`) binds handlers, refreshes
  on reconnect, and disposes the exact channel instance it created.
- Tokens come from the `accessToken` callback, so a refreshed session is picked
  up without rebuilding every subscription.

## Coverage matrix

| Surface | Tables / events | Effect |
| --- | --- | --- |
| Chat view | `messages` `*`, `message_receipts` `*`, `message_reactions` `*`, `chat_members` `*` (by chat), `chats` UPDATE, `chat_requests` `*`, `message_deletions` INSERT, `group_join_requests` `*`, `chat_invite_links` `*` | Message timeline, receipts, reactions and membership state refresh live |
| Chat list | `messages` `*`, `message_reactions` `*`, `chats` `*`, `chat_members` `*`, `message_receipts` `*`, `message_deletions` INSERT, `chat_requests` `*` | New chats, joins/leaves, previews and unread badges refresh live |
| Stories / Novedades | `stories` `*`, `channel_feed_events` INSERT, `channel_events` INSERT | Story and channel-feed caches invalidate |
| Channels | `channel_events` INSERT | Created/updated/deleted channel, invitation and follower changes refresh channel and invitation caches |
| Invitations / communities | `user_events` INSERT (own rows), `communities` `*`, `community_members` `*` | Invitations, community removal/role changes, community lists and chats refresh |
| Blocks | `user_blocks` INSERT/DELETE (both sides) | The blocked side gets the "you were blocked" state; the blocker's other devices refresh |
| Devices / sessions | `devices` UPDATE and `devices` `*` for the current user | A revoked fingerprint gets the session-ended notice; revoked rows disappear |
| Calls | `calls` INSERT/UPDATE, `call_participants` `*` | Incoming, answered, ended/canceled calls and group participant counts update without polling |
| Security banners | `devices` `*` | Banner state follows device changes |

## Why the event tables

`channels`, `channel_invitations` and `channel_followers` have RLS that
deliberately hides most rows from followers and invitees. Publishing those base
tables would either leak rows or deliver nothing. `channel_events` and
`user_events` are narrow, append-only signals written by `SECURITY DEFINER`
triggers; clients read only the signal and refetch through their normal RPCs.

`user_blocks` intentionally exposes the block row to both participants so the
blocked user can see who blocked them.

`stories` uses `REPLICA IDENTITY FULL` so DELETE events can evaluate RLS and
remove a story from receivers immediately.

## Intentional limits

- Profiles and presence are not broadcast; profile data refreshes through the
  events above.
- Background/closed-tab delivery is push territory, not Realtime.
- Realtime is an invalidation signal, not a second source of truth: handlers
  refetch through the same queries the UI already uses.

## Verification

- `supabase/tests/realtime_coverage.sql` (rollback-only): publication
  membership, trigger presence, `user_events`/`channel_events` RLS,
  `devices.revoked_at`, block visibility to both sides.
- `supabase/tests/realtime_direct_call.sql`: direct-call terminal transition.
- `node tests/realtime-live.mjs`: two disposable Staging users assert live
  delivery for messages, membership delete, blocks, device revocation,
  `user_events`, `channel_events` and direct call end, then clean up.
