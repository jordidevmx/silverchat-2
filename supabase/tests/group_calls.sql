-- Group calls — participant model.
--
-- Rollback-only suite (BEGIN .. ROLLBACK) so it can run against Staging with
-- `pnpm test:db --staging supabase/tests/group_calls.sql`. Every assertion is
-- self-contained: fixtures are created inside the transaction and discarded.
--
-- Fixtures: alice (initiator), bob, carol (group members) and dave (outsider).
-- Trigger-created profiles: `on_auth_user_created` seeds profiles/settings.
--   g1 = group chat (alice, bob, carol)
--   d1 = direct chat (alice, bob)
BEGIN;

CREATE FUNCTION pg_temp.assert_true(value boolean, message text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF value IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'ASSERTION FAILED: % (expected true, got %)',
      message, coalesce(value::text, 'NULL');
  END IF;
END $$;

CREATE FUNCTION pg_temp.rejects(statement text, expected text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN EXECUTE statement;
  EXCEPTION WHEN OTHERS THEN
    IF position(expected IN SQLERRM) = 0 THEN
      RAISE EXCEPTION 'ASSERTION FAILED: expected error "%", got "%"', expected, SQLERRM;
    END IF;
    RETURN;
  END;
  RAISE EXCEPTION 'ASSERTION FAILED: expected error "%", but the statement succeeded: %',
    expected, statement;
END $$;

INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES
 ('9a111111-1111-4111-8111-111111111111','gc-alice@example.test','{}'),
 ('9a222222-2222-4222-8222-222222222222','gc-bob@example.test','{}'),
 ('9a333333-3333-4333-8333-333333333333','gc-carol@example.test','{}'),
 ('9a444444-4444-4444-8444-444444444444','gc-dave@example.test','{}');

INSERT INTO public.chats(id,type,status,direct_pair_key,name) VALUES
 ('9ac11111-1111-4111-8111-111111111111','group','active',NULL,'GC Group'),
 ('9ad11111-1111-4111-8111-111111111111','direct','active',
  '9a111111-1111-4111-8111-111111111111::9a222222-2222-4222-8222-222222222222',NULL);

INSERT INTO public.chat_members(chat_id,user_id) VALUES
 ('9ac11111-1111-4111-8111-111111111111','9a111111-1111-4111-8111-111111111111'),
 ('9ac11111-1111-4111-8111-111111111111','9a222222-2222-4222-8222-222222222222'),
 ('9ac11111-1111-4111-8111-111111111111','9a333333-3333-4333-8333-333333333333'),
 ('9ad11111-1111-4111-8111-111111111111','9a111111-1111-4111-8111-111111111111'),
 ('9ad11111-1111-4111-8111-111111111111','9a222222-2222-4222-8222-222222222222');

-- ─── Schema: table shape and indexes ───────────────────────────────────────
SELECT pg_temp.assert_true(
  (SELECT count(*) FROM information_schema.columns
   WHERE table_schema='public' AND table_name='call_participants') = 8,
  'call_participants has the expected 8 columns');

SELECT pg_temp.assert_true(
  EXISTS (SELECT 1 FROM pg_indexes
          WHERE schemaname='public' AND indexname='uq_call_participants_joined'),
  'partial unique index on joined participants exists');

SELECT pg_temp.assert_true(
  EXISTS (SELECT 1 FROM pg_indexes
          WHERE schemaname='public' AND indexname='idx_call_participants_call_state'),
  'call/state index exists');

-- The one-active-call-per-initiator index is superseded by the participant rule.
SELECT pg_temp.assert_true(
  NOT EXISTS (SELECT 1 FROM pg_indexes
              WHERE schemaname='public' AND indexname='uq_calls_active_initiator'),
  'per-initiator active call index was dropped');

SELECT pg_temp.assert_true(
  EXISTS (SELECT 1 FROM pg_indexes
          WHERE schemaname='public' AND indexname='uq_calls_active_chat'),
  'per-chat active call index is preserved');

-- ─── Security: SELECT only, plus the restrictive MFA policy ────────────────
SELECT pg_temp.assert_true(
  has_table_privilege('authenticated','public.call_participants','SELECT'),
  'authenticated may select participant rows');
SELECT pg_temp.assert_true(
  NOT has_table_privilege('authenticated','public.call_participants','INSERT')
  AND NOT has_table_privilege('authenticated','public.call_participants','UPDATE')
  AND NOT has_table_privilege('authenticated','public.call_participants','DELETE'),
  'authenticated has no write privilege on call_participants');
SELECT pg_temp.assert_true(
  NOT has_table_privilege('anon','public.call_participants','SELECT'),
  'anon may not read participant rows');

SELECT pg_temp.assert_true(
  EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname='public' AND tablename='call_participants'
      AND policyname='mfa_assurance_required' AND permissive='RESTRICTIVE'),
  'restrictive MFA assurance policy applies to call_participants');

-- ─── RLS: chat members see participants, outsiders do not ──────────────────
INSERT INTO public.calls(id, initiator_id, chat_id, type, status, livekit_room_name)
VALUES ('9ae11111-1111-4111-8111-111111111111',
        '9a111111-1111-4111-8111-111111111111',
        '9ac11111-1111-4111-8111-111111111111','voice','ringing','gc_call_1');

INSERT INTO public.call_participants(call_id,user_id,state,joined_at) VALUES
 ('9ae11111-1111-4111-8111-111111111111','9a111111-1111-4111-8111-111111111111','joined',now()),
 ('9ae11111-1111-4111-8111-111111111111','9a222222-2222-4222-8222-222222222222','ringing',NULL),
 ('9ae11111-1111-4111-8111-111111111111','9a333333-3333-4333-8333-333333333333','ringing',NULL);

SELECT set_config('request.jwt.claims',
  '{"sub":"9a111111-1111-4111-8111-111111111111","role":"authenticated","aal":"aal1"}', true);
SET LOCAL ROLE authenticated;

SELECT pg_temp.assert_true(
  (SELECT count(*) FROM public.call_participants
   WHERE call_id='9ae11111-1111-4111-8111-111111111111') = 3,
  'a group member sees every participant row of the call');

SELECT pg_temp.rejects(
  $q$ INSERT INTO public.call_participants(call_id,user_id,state)
      VALUES ('9ae11111-1111-4111-8111-111111111111',
              '9a111111-1111-4111-8111-111111111111','left') $q$,
  'permission denied');

RESET ROLE;

SELECT set_config('request.jwt.claims',
  '{"sub":"9a444444-4444-4444-8444-444444444444","role":"authenticated","aal":"aal1"}', true);
SET LOCAL ROLE authenticated;

SELECT pg_temp.assert_true(
  (SELECT count(*) FROM public.call_participants
   WHERE call_id='9ae11111-1111-4111-8111-111111111111') = 0,
  'an outsider sees no participant rows');

RESET ROLE;

SELECT set_config('request.jwt.claims','', true);

-- ─── Invariant: a user cannot be joined to two calls ───────────────────────
INSERT INTO public.calls(id, initiator_id, chat_id, type, status, livekit_room_name)
VALUES ('9ae22222-2222-4222-8222-222222222222',
        '9a111111-1111-4111-8111-111111111111',
        '9ad11111-1111-4111-8111-111111111111','voice','answered','gc_call_2');

SELECT pg_temp.rejects(
  $q$ INSERT INTO public.call_participants(call_id,user_id,state,joined_at)
      VALUES ('9ae22222-2222-4222-8222-222222222222',
              '9a111111-1111-4111-8111-111111111111','joined',now()) $q$,
  'uq_call_participants_joined');

-- ─── Push trigger must run after the participants exist ───────────────────
SELECT pg_temp.assert_true(
  (SELECT tgdeferrable AND tginitdeferred
   FROM pg_trigger
   WHERE tgrelid = 'public.calls'::regclass AND tgname = 'calls_after_insert_push'),
  'the call push trigger is deferred so start_call participants are visible');

-- ─── start_call: group ring rules ──────────────────────────────────────────
-- Bulk members for the > 20 tests (profiles come from the auth trigger).
INSERT INTO auth.users(id,email,raw_user_meta_data)
SELECT gen_random_uuid(), 'gc-bulk-' || i || '@example.test', '{}'
FROM generate_series(1, 20) AS i;

INSERT INTO public.communities(id,name,owner_id,member_count)
VALUES ('9af11111-1111-4111-8111-111111111111','GC Community',
        '9a111111-1111-4111-8111-111111111111', 1);

INSERT INTO public.chats(id,type,status,direct_pair_key,name,community_id) VALUES
 ('9ac22222-2222-4222-8222-222222222222','group','active',NULL,'GC Large 21',NULL),
 ('9ac33333-3333-4333-8333-333333333333','group','active',NULL,'GC Busy Group',NULL),
 ('9ad33333-3333-4333-8333-333333333333','self','active',
  '9a111111-1111-4111-8111-111111111111::9a111111-1111-4111-8111-111111111111',NULL,NULL),
 ('9ad44444-4444-4444-8444-444444444444','direct','active',
  '9a222222-2222-4222-8222-222222222222::9a333333-3333-4333-8333-333333333333',NULL,NULL),
 ('9ac55555-5555-4555-8555-555555555555','community_chat','active',NULL,'GC Community Chat',
  '9af11111-1111-4111-8111-111111111111');

-- g1: alice, bob, carol. Large: alice + 20 bulk users + bob + carol (23 members).
INSERT INTO public.chat_members(chat_id,user_id)
SELECT '9ac22222-2222-4222-8222-222222222222', p.id
FROM public.profiles p
JOIN auth.users u ON u.id = p.id
WHERE u.email LIKE 'gc-bulk-%'
   OR p.id IN ('9a222222-2222-4222-8222-222222222222',
               '9a333333-3333-4333-8333-333333333333');

INSERT INTO public.chat_members(chat_id,user_id) VALUES
 ('9ac22222-2222-4222-8222-222222222222','9a111111-1111-4111-8111-111111111111'),
 ('9ac33333-3333-4333-8333-333333333333','9a111111-1111-4111-8111-111111111111'),
 ('9ac33333-3333-4333-8333-333333333333','9a222222-2222-4222-8222-222222222222'),
 ('9ac33333-3333-4333-8333-333333333333','9a333333-3333-4333-8333-333333333333'),
 ('9ad33333-3333-4333-8333-333333333333','9a111111-1111-4111-8111-111111111111'),
 ('9ad44444-4444-4444-8444-444444444444','9a222222-2222-4222-8222-222222222222'),
 ('9ad44444-4444-4444-8444-444444444444','9a333333-3333-4333-8333-333333333333'),
 ('9ac55555-5555-4555-8555-555555555555','9a111111-1111-4111-8111-111111111111');

CREATE FUNCTION pg_temp.reset_calls() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  UPDATE public.calls SET status='canceled', ended_at=now()
  WHERE status IN ('ringing','answered');
  UPDATE public.call_participants SET state='left', left_at=now() WHERE state='joined';
  UPDATE public.call_participants SET state='missed' WHERE state='ringing';
END $$;

CREATE TEMP TABLE gc_calls(kind text PRIMARY KEY, call_id uuid) ON COMMIT DROP;
-- The suite switches to `authenticated` to exercise the RPCs.
GRANT SELECT, INSERT ON gc_calls TO authenticated;
-- Clear Task 1's fixtures (a ringing call in g1) before the first start.
SELECT pg_temp.reset_calls();

SELECT set_config('request.jwt.claims',
  '{"sub":"9a111111-1111-4111-8111-111111111111","role":"authenticated","aal":"aal1"}', true);
SET LOCAL ROLE authenticated;

INSERT INTO gc_calls VALUES ('small', public.start_call(
  '9ac11111-1111-4111-8111-111111111111', 'voice', NULL));

SELECT pg_temp.assert_true(
  (SELECT count(*) FROM public.call_participants
   WHERE call_id = (SELECT call_id FROM gc_calls WHERE kind='small')) = 3,
  'a 3-member group rings the two other members');
SELECT pg_temp.assert_true(
  (SELECT state FROM public.call_participants
   WHERE call_id = (SELECT call_id FROM gc_calls WHERE kind='small')
     AND user_id = '9a111111-1111-4111-8111-111111111111') = 'joined',
  'the initiator is joined');
SELECT pg_temp.assert_true(
  (SELECT status FROM public.calls
   WHERE id = (SELECT call_id FROM gc_calls WHERE kind='small')) = 'ringing',
  'a group call stays ringing until someone else joins');

RESET ROLE;
SELECT pg_temp.reset_calls();
SET LOCAL ROLE authenticated;

SELECT pg_temp.rejects(
  $q$ SELECT public.start_call('9ac22222-2222-4222-8222-222222222222', 'voice', NULL) $q$,
  'Choose the members');

SELECT pg_temp.rejects(
  format($q$ SELECT public.start_call('9ac22222-2222-4222-8222-222222222222', 'voice', %L::uuid[]) $q$,
    (SELECT array_agg(user_id) FROM (SELECT user_id FROM public.chat_members
      WHERE chat_id='9ac22222-2222-4222-8222-222222222222' ORDER BY user_id LIMIT 8) s)),
  'Choose 1 to 7');

SELECT pg_temp.rejects(
  $q$ SELECT public.start_call('9ac22222-2222-4222-8222-222222222222', 'voice',
        ARRAY['9a444444-4444-4444-8444-444444444444']::uuid[]) $q$,
  'A selected member is not in this chat');

INSERT INTO gc_calls VALUES ('large', public.start_call(
  '9ac22222-2222-4222-8222-222222222222', 'voice',
  ARRAY['9a222222-2222-4222-8222-222222222222','9a333333-3333-4333-8333-333333333333']::uuid[]));

SELECT pg_temp.assert_true(
  (SELECT count(*) FROM public.call_participants
   WHERE call_id = (SELECT call_id FROM gc_calls WHERE kind='large')) = 3,
  'a > 20 group rings only the selected members');

RESET ROLE;
SELECT pg_temp.reset_calls();

-- Busy exclusion: bob joined to a call in his own direct chat with carol.
INSERT INTO public.calls(id, initiator_id, chat_id, type, status, livekit_room_name)
VALUES ('9ae33333-3333-4333-8333-333333333333',
        '9a222222-2222-4222-8222-222222222222',
        '9ad44444-4444-4444-8444-444444444444','voice','answered','gc_call_busy');
INSERT INTO public.call_participants(call_id,user_id,state,joined_at) VALUES
 ('9ae33333-3333-4333-8333-333333333333','9a222222-2222-4222-8222-222222222222','joined',now());
SET LOCAL ROLE authenticated;

INSERT INTO gc_calls VALUES ('busy', public.start_call(
  '9ac11111-1111-4111-8111-111111111111', 'voice', NULL));

SELECT pg_temp.assert_true(
  NOT EXISTS (
    SELECT 1 FROM public.call_participants
    WHERE call_id = (SELECT call_id FROM gc_calls WHERE kind='busy')
      AND user_id = '9a222222-2222-4222-8222-222222222222'),
  'a member already joined elsewhere is not rung');

RESET ROLE;
SELECT pg_temp.reset_calls();
SET LOCAL ROLE authenticated;

INSERT INTO gc_calls VALUES ('self', public.start_call(
  '9ad33333-3333-4333-8333-333333333333', 'voice', NULL));

SELECT pg_temp.assert_true(
  (SELECT status FROM public.calls WHERE id = (SELECT call_id FROM gc_calls WHERE kind='self')) = 'answered'
  AND (SELECT answered_at IS NOT NULL FROM public.calls WHERE id = (SELECT call_id FROM gc_calls WHERE kind='self'))
  AND (SELECT count(*) FROM public.call_participants
       WHERE call_id = (SELECT call_id FROM gc_calls WHERE kind='self')) = 1,
  'a self call is answered immediately with only the initiator');

RESET ROLE;
SELECT pg_temp.reset_calls();
SET LOCAL ROLE authenticated;

SELECT pg_temp.rejects(
  $q$ SELECT public.start_call('9ac55555-5555-4555-8555-555555555555', 'voice', NULL) $q$,
  'Calls are only supported in direct, self and group chats');

INSERT INTO gc_calls VALUES ('direct', public.start_call(
  '9ad11111-1111-4111-8111-111111111111', 'voice', NULL));

SELECT pg_temp.assert_true(
  (SELECT count(*) FROM public.call_participants
   WHERE call_id = (SELECT call_id FROM gc_calls WHERE kind='direct')) = 2
  AND (SELECT count(*) FROM public.call_participants
       WHERE call_id = (SELECT call_id FROM gc_calls WHERE kind='direct')
         AND state = 'ringing') = 1,
  'a direct call still rings exactly one person');

SELECT pg_temp.assert_true(
  (SELECT joined_count FROM public.active_call_in_chat('9ad11111-1111-4111-8111-111111111111')) = 1,
  'active_call_in_chat reports the joined count');

-- The two-argument wrapper keeps the old client working during rollout.
RESET ROLE;
SELECT pg_temp.reset_calls();
SET LOCAL ROLE authenticated;
INSERT INTO gc_calls VALUES ('wrapper', public.start_call(
  '9ac11111-1111-4111-8111-111111111111', 'voice'));
SELECT pg_temp.assert_true(
  (SELECT count(*) FROM public.call_participants
   WHERE call_id = (SELECT call_id FROM gc_calls WHERE kind='wrapper')) = 3,
  'the 2-argument compatibility wrapper starts a group call');

RESET ROLE;
SELECT set_config('request.jwt.claims','', true);

-- ─── join / decline / leave / heartbeat / video ────────────────────────────
CREATE FUNCTION pg_temp.as_user(p_uid uuid) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;

RESET ROLE;
SELECT pg_temp.reset_calls();
SET LOCAL ROLE authenticated;
SELECT pg_temp.as_user('9a111111-1111-4111-8111-111111111111');

INSERT INTO gc_calls VALUES ('join', public.start_call(
  '9ac11111-1111-4111-8111-111111111111', 'voice', NULL));

SELECT pg_temp.as_user('9a222222-2222-4222-8222-222222222222');
SELECT public.join_call((SELECT call_id FROM gc_calls WHERE kind='join'));

SELECT pg_temp.assert_true(
  (SELECT status FROM public.calls WHERE id = (SELECT call_id FROM gc_calls WHERE kind='join')) = 'answered',
  'the first non-initiator join answers the call');
SELECT pg_temp.assert_true(
  (SELECT answered_at IS NOT NULL FROM public.calls WHERE id = (SELECT call_id FROM gc_calls WHERE kind='join')),
  'answered_at is set on the first join');
SELECT pg_temp.assert_true(
  (SELECT state FROM public.call_participants
   WHERE call_id = (SELECT call_id FROM gc_calls WHERE kind='join')
     AND user_id='9a333333-3333-4333-8333-333333333333') = 'missed',
  'the remaining rings stop when someone joins');

-- Heartbeat only touches the caller's joined row.
RESET ROLE;
UPDATE public.call_participants SET last_seen_at = now() - interval '1 minute'
WHERE call_id = (SELECT call_id FROM gc_calls WHERE kind='join')
  AND user_id = '9a222222-2222-4222-8222-222222222222';
SET LOCAL ROLE authenticated;
SELECT pg_temp.as_user('9a222222-2222-4222-8222-222222222222');
SELECT public.heartbeat_call((SELECT call_id FROM gc_calls WHERE kind='join'));
SELECT pg_temp.assert_true(
  (SELECT last_seen_at > now() - interval '10 seconds' FROM public.call_participants
   WHERE call_id = (SELECT call_id FROM gc_calls WHERE kind='join')
     AND user_id='9a222222-2222-4222-8222-222222222222'),
  'heartbeat refreshes the joined row');

-- Camera promotion requires being joined.
SELECT pg_temp.as_user('9a333333-3333-4333-8333-333333333333');
SELECT pg_temp.rejects(
  format($q$ SELECT public.mark_call_video(%L) $q$,
    (SELECT call_id FROM gc_calls WHERE kind='join')),
  'Not in this call');

SELECT pg_temp.as_user('9a222222-2222-4222-8222-222222222222');
SELECT public.mark_call_video((SELECT call_id FROM gc_calls WHERE kind='join'));
SELECT pg_temp.assert_true(
  (SELECT type FROM public.calls WHERE id = (SELECT call_id FROM gc_calls WHERE kind='join')) = 'video',
  'a joined participant promotes a voice call to video');

-- The last leaver ends the call with a non-negative duration.
SELECT public.leave_call((SELECT call_id FROM gc_calls WHERE kind='join'), 'hangup');
SELECT pg_temp.assert_true(
  (SELECT status FROM public.calls WHERE id = (SELECT call_id FROM gc_calls WHERE kind='join')) = 'answered',
  'the call continues while one participant remains');
SELECT pg_temp.as_user('9a111111-1111-4111-8111-111111111111');
SELECT public.leave_call((SELECT call_id FROM gc_calls WHERE kind='join'), 'hangup');
SELECT pg_temp.assert_true(
  (SELECT status FROM public.calls WHERE id = (SELECT call_id FROM gc_calls WHERE kind='join')) = 'ended'
  AND (SELECT duration_seconds >= 0 FROM public.calls WHERE id = (SELECT call_id FROM gc_calls WHERE kind='join')),
  'the last leaver ends the call with a duration');
-- Idempotent: leaving twice is a no-op, not an error.
SELECT public.leave_call((SELECT call_id FROM gc_calls WHERE kind='join'), 'hangup');

-- Capacity: 8 joined, the ninth is rejected and leaves no phantom row.
RESET ROLE;
SELECT pg_temp.reset_calls();
INSERT INTO public.calls(id, initiator_id, chat_id, type, status, livekit_room_name, answered_at)
VALUES ('9ae44444-4444-4444-8444-444444444444',
        '9a111111-1111-4111-8111-111111111111',
        '9ac22222-2222-4222-8222-222222222222','voice','answered','gc_call_full', now());
INSERT INTO public.call_participants(call_id,user_id,state,joined_at)
SELECT '9ae44444-4444-4444-8444-444444444444', s.user_id, 'joined', now()
FROM (
  SELECT user_id FROM public.chat_members
  WHERE chat_id='9ac22222-2222-4222-8222-222222222222'
    AND user_id NOT IN ('9a111111-1111-4111-8111-111111111111',
                        '9a222222-2222-4222-8222-222222222222',
                        '9a333333-3333-4333-8333-333333333333')
  ORDER BY user_id
  LIMIT 8
) s;
SET LOCAL ROLE authenticated;
SELECT pg_temp.as_user('9a333333-3333-4333-8333-333333333333');
SELECT pg_temp.rejects(
  format($q$ SELECT public.join_call(%L) $q$, '9ae44444-4444-4444-8444-444444444444'),
  'Call is full');
SELECT pg_temp.assert_true(
  (SELECT count(*) FROM public.call_participants
   WHERE call_id='9ae44444-4444-4444-8444-444444444444' AND state='joined') = 8
  AND NOT EXISTS (SELECT 1 FROM public.call_participants
   WHERE call_id='9ae44444-4444-4444-8444-444444444444'
     AND user_id='9a333333-3333-4333-8333-333333333333'),
  'a full call rejects the ninth joiner without a row');

-- Decline in a group only removes the decliner.
RESET ROLE;
SELECT pg_temp.reset_calls();
SET LOCAL ROLE authenticated;
SELECT pg_temp.as_user('9a111111-1111-4111-8111-111111111111');
INSERT INTO gc_calls VALUES ('decline_group', public.start_call(
  '9ac11111-1111-4111-8111-111111111111', 'voice', NULL));
SELECT pg_temp.as_user('9a333333-3333-4333-8333-333333333333');
SELECT public.decline_call((SELECT call_id FROM gc_calls WHERE kind='decline_group'));
SELECT pg_temp.assert_true(
  (SELECT state FROM public.call_participants
   WHERE call_id = (SELECT call_id FROM gc_calls WHERE kind='decline_group')
     AND user_id='9a333333-3333-4333-8333-333333333333') = 'declined'
  AND (SELECT status FROM public.calls
       WHERE id = (SELECT call_id FROM gc_calls WHERE kind='decline_group')) = 'ringing',
  'declining a group call leaves the call ringing for the others');

-- Declining a direct call still ends it, with busy recorded as missed/busy.
RESET ROLE;
SELECT pg_temp.reset_calls();
SET LOCAL ROLE authenticated;
SELECT pg_temp.as_user('9a111111-1111-4111-8111-111111111111');
INSERT INTO gc_calls VALUES ('decline_direct', public.start_call(
  '9ad11111-1111-4111-8111-111111111111', 'voice', NULL));
SELECT pg_temp.as_user('9a222222-2222-4222-8222-222222222222');
SELECT public.decline_call((SELECT call_id FROM gc_calls WHERE kind='decline_direct'), 'busy');
SELECT pg_temp.assert_true(
  (SELECT status FROM public.calls WHERE id = (SELECT call_id FROM gc_calls WHERE kind='decline_direct')) = 'missed'
  AND (SELECT decline_reason FROM public.calls WHERE id = (SELECT call_id FROM gc_calls WHERE kind='decline_direct')) = 'busy',
  'a busy direct decline records missed/busy as before');

-- Initiator leaving before anyone answers cancels the call and stops rings.
RESET ROLE;
SELECT pg_temp.reset_calls();
SET LOCAL ROLE authenticated;
SELECT pg_temp.as_user('9a111111-1111-4111-8111-111111111111');
INSERT INTO gc_calls VALUES ('cancel', public.start_call(
  '9ac11111-1111-4111-8111-111111111111', 'voice', NULL));
SELECT public.leave_call((SELECT call_id FROM gc_calls WHERE kind='cancel'), 'hangup');
SELECT pg_temp.assert_true(
  (SELECT status FROM public.calls WHERE id = (SELECT call_id FROM gc_calls WHERE kind='cancel')) = 'canceled',
  'the initiator leaving a ringing call cancels it');
SELECT pg_temp.assert_true(
  (SELECT count(*) FROM public.call_participants
   WHERE call_id = (SELECT call_id FROM gc_calls WHERE kind='cancel') AND state='ringing') = 0,
  'canceling stops the remaining rings');

RESET ROLE;
SELECT set_config('request.jwt.claims','', true);

-- ─── ring verdict, push fan-out, event payload ────────────────────────────
RESET ROLE;
SELECT pg_temp.reset_calls();
INSERT INTO public.devices(user_id, device_fingerprint, device_name, device_type, push_subscription)
VALUES
 ('9a222222-2222-4222-8222-222222222222', gen_random_uuid()::text, 'Bob PC', 'web',
  '{"endpoint":"https://push.test/bob"}'::jsonb),
 ('9a333333-3333-4333-8333-333333333333', gen_random_uuid()::text, 'Carol PC', 'web',
  '{"endpoint":"https://push.test/carol"}'::jsonb);

SET LOCAL ROLE authenticated;
SELECT pg_temp.as_user('9a111111-1111-4111-8111-111111111111');
INSERT INTO gc_calls VALUES ('ringpush', public.start_call(
  '9ac11111-1111-4111-8111-111111111111', 'voice', NULL));

SELECT pg_temp.as_user('9a222222-2222-4222-8222-222222222222');
SELECT pg_temp.assert_true(
  (SELECT count(*) FROM public.answerable_incoming_calls(
     (SELECT call_id FROM gc_calls WHERE kind='ringpush'))) = 1,
  'a ringing participant sees the call verdict');
SELECT pg_temp.assert_true(
  (SELECT chat_type = 'group' AND chat_name = 'GC Group'
   FROM public.answerable_incoming_calls(
     (SELECT call_id FROM gc_calls WHERE kind='ringpush'))) = true,
  'the verdict carries the chat type and name');
SELECT pg_temp.assert_true(
  (SELECT expires_in_ms > 0 FROM public.answerable_incoming_calls(
     (SELECT call_id FROM gc_calls WHERE kind='ringpush'))),
  'the ring window is measured on the server clock');

SELECT pg_temp.as_user('9a111111-1111-4111-8111-111111111111');
SELECT pg_temp.assert_true(
  (SELECT count(*) FROM public.answerable_incoming_calls(
     (SELECT call_id FROM gc_calls WHERE kind='ringpush'))) = 0,
  'the initiator never sees their own call');

SELECT pg_temp.as_user('9a222222-2222-4222-8222-222222222222');
SELECT public.join_call((SELECT call_id FROM gc_calls WHERE kind='ringpush'));
SELECT pg_temp.as_user('9a333333-3333-4333-8333-333333333333');
SELECT pg_temp.assert_true(
  (SELECT count(*) FROM public.answerable_incoming_calls(
     (SELECT call_id FROM gc_calls WHERE kind='ringpush'))) = 0,
  'a member whose ring stopped has no verdict');

-- Push fan-out: one target per ringing participant.
RESET ROLE;
SELECT pg_temp.reset_calls();
SET LOCAL ROLE authenticated;
SELECT pg_temp.as_user('9a111111-1111-4111-8111-111111111111');
INSERT INTO gc_calls VALUES ('push', public.start_call(
  '9ac11111-1111-4111-8111-111111111111', 'voice', NULL));
RESET ROLE;

SELECT pg_temp.assert_true(
  (SELECT count(*) FROM private.resolve_call_push_targets(
     (SELECT c FROM public.calls c WHERE c.id = (SELECT call_id FROM gc_calls WHERE kind='push')))) = 2,
  'a group call pushes to both ringing participants');

INSERT INTO public.user_blocks(blocker_id, blocked_id) VALUES
  ('9a222222-2222-4222-8222-222222222222','9a111111-1111-4111-8111-111111111111');
SELECT pg_temp.assert_true(
  (SELECT count(*) FROM private.resolve_call_push_targets(
     (SELECT c FROM public.calls c WHERE c.id = (SELECT call_id FROM gc_calls WHERE kind='push')))) = 2,
  'blocks do not silence a group call push');

UPDATE public.user_settings SET notifications_enabled = false
WHERE user_id = '9a333333-3333-4333-8333-333333333333';
SELECT pg_temp.assert_true(
  (SELECT count(*) FROM private.resolve_call_push_targets(
     (SELECT c FROM public.calls c WHERE c.id = (SELECT call_id FROM gc_calls WHERE kind='push')))) = 1,
  'notification preferences still filter the group call push');

-- Event payload: chatType and the ever-joined count.
SET LOCAL ROLE authenticated;
SELECT pg_temp.as_user('9a222222-2222-4222-8222-222222222222');
SELECT public.join_call((SELECT call_id FROM gc_calls WHERE kind='push'));
SELECT public.leave_call((SELECT call_id FROM gc_calls WHERE kind='push'), 'hangup');
SELECT pg_temp.as_user('9a111111-1111-4111-8111-111111111111');
SELECT public.leave_call((SELECT call_id FROM gc_calls WHERE kind='push'), 'hangup');
RESET ROLE;

SELECT pg_temp.assert_true(
  (SELECT substring(m.content from 9)::jsonb->>'chatType'
   FROM public.messages m
   WHERE m.chat_id = '9ac11111-1111-4111-8111-111111111111'
     AND m.type = 'system'
     AND public.extract_call_event_id(m.content) = (SELECT call_id::text FROM gc_calls WHERE kind='push')) = 'group',
  'the terminal event carries chatType');
SELECT pg_temp.assert_true(
  (SELECT (substring(m.content from 9)::jsonb->>'joinedCount')::integer
   FROM public.messages m
   WHERE m.chat_id = '9ac11111-1111-4111-8111-111111111111'
     AND m.type = 'system'
     AND public.extract_call_event_id(m.content) = (SELECT call_id::text FROM gc_calls WHERE kind='push')) = 2,
  'the terminal event counts everyone who ever joined');
SELECT pg_temp.assert_true(
  (SELECT count(*) FROM public.messages m
   WHERE m.chat_id = '9ac11111-1111-4111-8111-111111111111'
     AND m.type = 'system'
     AND public.extract_call_event_id(m.content) = (SELECT call_id::text FROM gc_calls WHERE kind='push')) = 1,
  'exactly one event is written per terminal call');

RESET ROLE;
SELECT set_config('request.jwt.claims','', true);

-- ─── cron sweeps: stale rings and ghost participants ──────────────────────
RESET ROLE;
SELECT pg_temp.reset_calls();
INSERT INTO public.calls(id, initiator_id, chat_id, type, status, livekit_room_name, started_at)
VALUES ('9ae55555-5555-4555-8555-555555555555',
        '9a111111-1111-4111-8111-111111111111',
        '9ac11111-1111-4111-8111-111111111111','voice','ringing','gc_stale_ring',
        now() - interval '60 seconds');
INSERT INTO public.call_participants(call_id,user_id,state,joined_at,last_seen_at) VALUES
 ('9ae55555-5555-4555-8555-555555555555','9a111111-1111-4111-8111-111111111111','joined',
  now() - interval '60 seconds', now() - interval '60 seconds'),
 ('9ae55555-5555-4555-8555-555555555555','9a222222-2222-4222-8222-222222222222','ringing',NULL,now());

SELECT public.expire_stale_ringing_calls();

SELECT pg_temp.assert_true(
  (SELECT status FROM public.calls WHERE id='9ae55555-5555-4555-8555-555555555555') = 'missed',
  'an unanswered ring older than 20 s is swept to missed');
SELECT pg_temp.assert_true(
  (SELECT state FROM public.call_participants
   WHERE call_id='9ae55555-5555-4555-8555-555555555555'
     AND user_id='9a111111-1111-4111-8111-111111111111') = 'left',
  'the initiator of a swept ring is released');
SELECT pg_temp.assert_true(
  (SELECT state FROM public.call_participants
   WHERE call_id='9ae55555-5555-4555-8555-555555555555'
     AND user_id='9a222222-2222-4222-8222-222222222222') = 'missed',
  'the invitees of a swept ring are marked missed');

RESET ROLE;
SELECT pg_temp.reset_calls();
INSERT INTO public.calls(id, initiator_id, chat_id, type, status, livekit_room_name,
                         started_at, answered_at)
VALUES ('9ae66666-6666-4666-8666-666666666666',
        '9a111111-1111-4111-8111-111111111111',
        '9ac11111-1111-4111-8111-111111111111','voice','answered','gc_ghost',
        now() - interval '2 minutes', now() - interval '2 minutes');
INSERT INTO public.call_participants(call_id,user_id,state,joined_at,last_seen_at) VALUES
 ('9ae66666-6666-4666-8666-666666666666','9a111111-1111-4111-8111-111111111111','joined',
  now() - interval '2 minutes', now() - interval '90 seconds'),
 ('9ae66666-6666-4666-8666-666666666666','9a222222-2222-4222-8222-222222222222','joined',
  now() - interval '2 minutes', now() - interval '130 seconds');

SELECT public.cleanup_ghost_call_participants();

SELECT pg_temp.assert_true(
  (SELECT state FROM public.call_participants
   WHERE call_id='9ae66666-6666-4666-8666-666666666666'
     AND user_id='9a222222-2222-4222-8222-222222222222') = 'left',
  'a participant without a heartbeat for 120 s is marked left');
SELECT pg_temp.assert_true(
  (SELECT state FROM public.call_participants
   WHERE call_id='9ae66666-6666-4666-8666-666666666666'
     AND user_id='9a111111-1111-4111-8111-111111111111') = 'joined',
  'a throttled background tab (90 s since the last heartbeat) survives the sweep');
SELECT pg_temp.assert_true(
  (SELECT status FROM public.calls WHERE id='9ae66666-6666-4666-8666-666666666666') = 'answered',
  'the call survives while another participant is still joined');

UPDATE public.call_participants SET last_seen_at = now() - interval '130 seconds'
WHERE call_id='9ae66666-6666-4666-8666-666666666666'
  AND user_id='9a111111-1111-4111-8111-111111111111';

SELECT public.cleanup_ghost_call_participants();

SELECT pg_temp.assert_true(
  (SELECT status FROM public.calls WHERE id='9ae66666-6666-4666-8666-666666666666') = 'ended'
  AND (SELECT ended_reason FROM public.calls WHERE id='9ae66666-6666-4666-8666-666666666666') = 'network_lost'
  AND (SELECT duration_seconds >= 0 FROM public.calls WHERE id='9ae66666-6666-4666-8666-666666666666'),
  'an emptied call ends as network_lost with a duration');

RESET ROLE;
SELECT set_config('request.jwt.claims','', true);

ROLLBACK;
