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
SELECT pg_temp.assert_true(
  (SELECT count(*) = 6 FROM pg_publication_tables
   WHERE pubname = 'supabase_realtime'
     AND schemaname = 'public'
     AND tablename IN (
       'user_blocks', 'user_events', 'channel_events',
       'communities', 'community_members', 'call_participants'
     )),
  'every audited realtime table is published'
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

ROLLBACK;
