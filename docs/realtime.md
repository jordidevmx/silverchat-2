# Realtime coverage

SilverChat keeps receiver surfaces live with a shared supervised Realtime layer
for new subscriptions; a few call/media surfaces keep their local channel (they
predate the supervisor and are documented under intentional limits).

## Supervision

- `src/lib/realtime.ts` owns topic uniqueness (a fresh suffix per open),
  exponential backoff, resubscribe after `CHANNEL_ERROR`/`TIMED_OUT`/`CLOSED`,
  and one cache refresh per successful reconnect. Planned closes are ignored, so
  a leave can never schedule another retry.
- `src/lib/realtime-react.ts` (`useRealtimeChannel`) binds handlers, refreshes
  on reconnect and once after a background-tab resume rebuilds the channel,
  and disposes the exact channel instance it created.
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
| Devices / sessions | `devices` UPDATE (revocation tombstone) and `user_events` INSERT `device_revoked` (device row deletion) | A revoked or removed fingerprint gets the session-ended notice; revoked rows disappear |
| Calls | `calls` INSERT/UPDATE, `call_participants` `*` | Incoming, answered, ended/canceled calls and group participant counts update live; the old 10 s count poll is gone (heartbeat `last_seen_at` writes still trigger a reload) |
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

Device rows keep their default replica identity. Logout deletes the row (the
session-bound registry from the device-revocation work), so an `AFTER DELETE`
trigger writes a `device_revoked` row into `user_events` with the fingerprint.
That avoids a devices DELETE subscription, extra WAL from `FULL` identity on
every presence heartbeat, and a false notice during a self-initiated logout.

## Intentional limits

- Profiles and presence are not broadcast; profile data refreshes through the
  events above.
- Background/closed-tab delivery is push territory, not Realtime.
- Realtime is an invalidation signal, not a second source of truth: handlers
  refetch through the same queries the UI already uses.
- `useRealtimeMessages`, `useIncomingCall`, `useActiveCall`, `activeGroupCall`
  and `security-banners` still own local `supabase.channel()` subscriptions;
  they are candidates for the supervisor, not a second delivery path.
- `channel_events` and `user_events` are delivery signals, not history. A
  `pg_cron` job (`cleanup_realtime_events`) drops channel events after 7 days
  and user events 30 days after read (90 days absolute).

## Deployment order

Apply the migrations before deploying the client and BFF:

1. The device session-binding migration already on `main` supplies
   `session_id` and the `revoked_at` tombstone used by the settings screen,
   refresh enforcement and per-device revoke.
2. Our audit migration adds the `device_revoked` trigger, `user_events` /
   `channel_events`, and the `call_participants` publication.
3. Deploy the client/BFF after both.

The reverse order leaves the device list without its live filters, freezes
group-call counts, and cannot deliver revocation/event signals.

## Verification

- `supabase/tests/realtime_coverage.sql` (rollback-only): publication
  membership, trigger behavior (including metadata-only channel updates and
  device-deletion revocation events), event-table RLS and write denial,
  `devices.revoked_at`, block visibility to both sides.
- `supabase/tests/realtime_direct_call.sql`: direct-call terminal transition,
  including the receiver leaving first and a racing second leave.
- `node tests/realtime-live.mjs`: two disposable Staging users assert live
  delivery for messages, membership delete, blocks (insert and delete), story
  insert/delete, device revocation and deletion, `user_events`,
  `channel_events`, `call_participants` and direct call end, then clean up.
