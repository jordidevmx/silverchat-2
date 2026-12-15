-- Realtime audit coverage: publication membership, RLS boundaries and the
-- per-user/channel event triggers. Rollback-only on Staging.
BEGIN;

CREATE FUNCTION pg_temp.assert_true(value boolean, message text) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  IF value IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'ASSERTION FAILED: % (expected true, got %)',
      message, coalesce(value::text, 'NULL');
  END IF;
END $$;

SELECT pg_temp.assert_true(
  (SELECT relreplident = 'f' FROM pg_class
   WHERE oid = 'public.stories'::regclass),
  'stories use FULL replica identity so DELETE events can evaluate RLS'
);
SELECT pg_temp.assert_true(
  EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'devices' AND column_name = 'revoked_at'
  ),
  'devices expose the revocation timestamp'
);
-- This list is the client-bound Realtime table set. `tests/realtime-bindings.test.ts`
-- fails when `src/**` binds a table that is missing here, so keep both in step.
SELECT pg_temp.assert_true(
  (SELECT count(*) = 19 FROM pg_publication_tables
   WHERE pubname = 'supabase_realtime'
     AND schemaname = 'public'
     AND tablename IN (
       'devices', 'user_events', 'stories', 'channel_feed_events',
       'channel_events', 'calls', 'communities', 'community_members',
       'user_blocks', 'call_participants', 'messages', 'message_reactions',
       'chats', 'chat_members', 'message_receipts', 'message_deletions',
       'chat_requests', 'group_join_requests', 'chat_invite_links'
     )),
  'every client-bound realtime table is published'
);
SELECT pg_temp.assert_true(
  has_column_privilege('authenticated', 'public.user_events', 'read_at', 'UPDATE'),
  'authenticated may mark its own user events read'
);
SELECT pg_temp.assert_true(
  NOT has_column_privilege('authenticated', 'public.user_events', 'kind', 'UPDATE'),
  'authenticated cannot rewrite user event kinds'
);
SELECT pg_temp.assert_true(
  (SELECT count(*) = 5 FROM pg_trigger
   WHERE NOT tgisinternal AND tgname IN (
     'channel_invitation_user_event',
     'community_member_removed_user_event',
     'community_member_role_user_event',
     'channels_realtime_event',
     'channel_invitation_realtime_event'
   )),
  'user and channel event triggers exist'
);
SELECT pg_temp.assert_true(
  (SELECT count(*) = 1 FROM pg_trigger
   WHERE NOT tgisinternal AND tgname = 'channel_follower_realtime_event'),
  'follower changes produce channel events'
);
SELECT pg_temp.assert_true(
  (SELECT count(*) = 1 FROM pg_trigger
   WHERE NOT tgisinternal AND tgname = 'devices_user_event'),
  'device row deletions produce per-user revocation events'
);
SELECT pg_temp.assert_true(
  EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'cleanup_realtime_events'),
  'realtime event retention is scheduled'
);

INSERT INTO auth.users(id, email, raw_user_meta_data) VALUES
  ('c1111111-1111-4111-8111-111111111111', 'realtime-a@example.test', '{}'),
  ('c2222222-2222-4222-8222-222222222222', 'realtime-b@example.test', '{}');

INSERT INTO public.user_blocks(blocker_id, blocked_id) VALUES
  ('c1111111-1111-4111-8111-111111111111', 'c2222222-2222-4222-8222-222222222222');

SELECT set_config(
  'request.jwt.claims',
  '{"sub":"c2222222-2222-4222-8222-222222222222","role":"authenticated","aal":"aal1"}',
  true
);
SET LOCAL ROLE authenticated;
SELECT pg_temp.assert_true(
  (SELECT count(*) = 1 FROM public.user_blocks),
  'the blocked side can see who blocked it'
);
RESET ROLE;

SELECT set_config(
  'request.jwt.claims',
  '{"sub":"c3333333-3333-4333-8333-333333333333","role":"authenticated","aal":"aal1"}',
  true
);
SET LOCAL ROLE authenticated;
SELECT pg_temp.assert_true(
  (SELECT count(*) = 0 FROM public.user_blocks),
  'an unrelated user cannot see the block row'
);
RESET ROLE;

INSERT INTO public.user_events(user_id, kind, payload) VALUES
  ('c1111111-1111-4111-8111-111111111111', 'channel_invitation', '{}'::jsonb);

SELECT set_config(
  'request.jwt.claims',
  '{"sub":"c1111111-1111-4111-8111-111111111111","role":"authenticated","aal":"aal1"}',
  true
);
SET LOCAL ROLE authenticated;
SELECT pg_temp.assert_true(
  (SELECT count(*) = 1 FROM public.user_events),
  'a user sees only its own user events'
);
RESET ROLE;

SELECT set_config(
  'request.jwt.claims',
  '{"sub":"c2222222-2222-4222-8222-222222222222","role":"authenticated","aal":"aal1"}',
  true
);
SET LOCAL ROLE authenticated;
SELECT pg_temp.assert_true(
  (SELECT count(*) = 0 FROM public.user_events),
  'another user cannot see the event'
);
RESET ROLE;

INSERT INTO public.channel_events(channel_id, kind) VALUES
  ('c4444444-4444-4444-8444-444444444444', 'updated');

SELECT set_config(
  'request.jwt.claims',
  '{"sub":"c3333333-3333-4333-8333-333333333333","role":"authenticated","aal":"aal1"}',
  true
);
SET LOCAL ROLE authenticated;
SELECT pg_temp.assert_true(
  (SELECT count(*) = 1 FROM public.channel_events),
  'channel events are readable by any authenticated user'
);
RESET ROLE;

-- The triggers, not just their existence, must emit the right signals.
INSERT INTO public.channels(id, name, slug) VALUES
  ('c5555555-5555-4555-8555-555555555555', 'Coverage channel', 'coverage-channel');

SELECT pg_temp.assert_true(
  (SELECT count(*) = 1 FROM public.channel_events
   WHERE channel_id = 'c5555555-5555-4555-8555-555555555555' AND kind = 'created'),
  'creating a channel emits a created event'
);

UPDATE public.channels SET last_message_at = now()
  WHERE id = 'c5555555-5555-4555-8555-555555555555';
SELECT pg_temp.assert_true(
  (SELECT count(*) = 1 FROM public.channel_events
   WHERE channel_id = 'c5555555-5555-4555-8555-555555555555'),
  'message activity does not fan out a channel event'
);

UPDATE public.channels SET name = 'Coverage channel 2'
  WHERE id = 'c5555555-5555-4555-8555-555555555555';
SELECT pg_temp.assert_true(
  (SELECT count(*) = 2 AND bool_or(kind = 'updated') FROM public.channel_events
   WHERE channel_id = 'c5555555-5555-4555-8555-555555555555'),
  'metadata changes still emit an updated event'
);

INSERT INTO public.channel_invitations(channel_id, sender_id, recipient_id) VALUES
  ('c5555555-5555-4555-8555-555555555555',
   'c1111111-1111-4111-8111-111111111111',
   'c2222222-2222-4222-8222-222222222222');

SELECT pg_temp.assert_true(
  (SELECT count(*) = 1 FROM public.channel_events
   WHERE channel_id = 'c5555555-5555-4555-8555-555555555555' AND kind = 'invitation'),
  'channel invitations emit a channel event'
);
SELECT pg_temp.assert_true(
  (SELECT count(*) = 1 FROM public.user_events
   WHERE user_id = 'c2222222-2222-4222-8222-222222222222'
     AND kind = 'channel_invitation'
     AND payload->>'channel_id' = 'c5555555-5555-4555-8555-555555555555'),
  'channel invitations emit a per-user event with the channel payload'
);

INSERT INTO public.communities(id, name, owner_id) VALUES
  ('c6666666-6666-4666-8666-666666666666', 'Coverage community',
   'c1111111-1111-4111-8111-111111111111');
INSERT INTO public.community_members(community_id, user_id, role) VALUES
  ('c6666666-6666-4666-8666-666666666666',
   'c2222222-2222-4222-8222-222222222222', 'member');

UPDATE public.community_members SET role = 'admin'
  WHERE community_id = 'c6666666-6666-4666-8666-666666666666'
    AND user_id = 'c2222222-2222-4222-8222-222222222222';
SELECT pg_temp.assert_true(
  (SELECT count(*) = 1 FROM public.user_events
   WHERE user_id = 'c2222222-2222-4222-8222-222222222222'
     AND kind = 'community_role_changed'
     AND payload->>'role' = 'admin'),
  'community role changes emit a per-user event'
);

DELETE FROM public.community_members
  WHERE community_id = 'c6666666-6666-4666-8666-666666666666'
    AND user_id = 'c2222222-2222-4222-8222-222222222222';
SELECT pg_temp.assert_true(
  (SELECT count(*) = 1 FROM public.user_events
   WHERE user_id = 'c2222222-2222-4222-8222-222222222222'
     AND kind = 'community_removed'),
  'community removals emit a per-user event'
);

INSERT INTO public.devices(user_id, device_name, device_fingerprint) VALUES
  ('c2222222-2222-4222-8222-222222222222', 'Coverage device', 'coverage-device');
DELETE FROM public.devices WHERE device_fingerprint = 'coverage-device';

SELECT pg_temp.assert_true(
  (SELECT count(*) = 1 FROM public.user_events
   WHERE user_id = 'c2222222-2222-4222-8222-222222222222'
     AND kind = 'device_revoked'
     AND payload->>'device_fingerprint' = 'coverage-device'),
  'deleting a device row emits a per-user revocation event'
);

INSERT INTO auth.users(id, email, raw_user_meta_data) VALUES
  ('c7777777-7777-4777-8777-777777777777', 'realtime-delete@example.test', '{}');
INSERT INTO public.devices(user_id, device_name, device_fingerprint) VALUES
  ('c7777777-7777-4777-8777-777777777777', 'Account device', 'account-device');
DELETE FROM auth.users WHERE id = 'c7777777-7777-4777-8777-777777777777';
SELECT pg_temp.assert_true(
  NOT EXISTS (
    SELECT 1 FROM public.user_events
    WHERE user_id = 'c7777777-7777-4777-8777-777777777777'
  ),
  'account deletion skips the device revocation event'
);

SELECT pg_temp.assert_true(
  NOT has_table_privilege('authenticated', 'public.user_events', 'INSERT')
    AND NOT has_table_privilege('authenticated', 'public.channel_events', 'INSERT'),
  'clients cannot forge event rows'
);

ROLLBACK;
