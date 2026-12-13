-- Direct/self calls end for both participants on the first leaver; group
-- calls keep the last-leaver rule. Rollback-only, no psql meta-commands.
BEGIN;

CREATE FUNCTION pg_temp.assert_true(value boolean, message text) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  IF value IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'ASSERTION FAILED: % (expected true, got %)',
      message, coalesce(value::text, 'NULL');
  END IF;
END $$;

INSERT INTO auth.users(id, email, raw_user_meta_data) VALUES
  ('f1111111-1111-4111-8111-111111111111', 'direct-alice@example.test', '{}'),
  ('f2222222-2222-4222-8222-222222222222', 'direct-bob@example.test', '{}'),
  ('f3333333-3333-4333-8333-333333333333', 'direct-carol@example.test', '{}');

INSERT INTO public.chats(id, type, status, direct_pair_key) VALUES
  ('b1111111-1111-4111-8111-111111111111', 'direct', 'active',
   'f1111111-1111-4111-8111-111111111111::f2222222-2222-4222-8222-222222222222'),
  ('b2222222-2222-4222-8222-222222222222', 'group', 'active', NULL);

INSERT INTO public.chat_members(chat_id, user_id) VALUES
  ('b1111111-1111-4111-8111-111111111111', 'f1111111-1111-4111-8111-111111111111'),
  ('b1111111-1111-4111-8111-111111111111', 'f2222222-2222-4222-8222-222222222222'),
  ('b2222222-2222-4222-8222-222222222222', 'f1111111-1111-4111-8111-111111111111'),
  ('b2222222-2222-4222-8222-222222222222', 'f2222222-2222-4222-8222-222222222222'),
  ('b2222222-2222-4222-8222-222222222222', 'f3333333-3333-4333-8333-333333333333');

CREATE TEMP TABLE probe_calls(id uuid) ON COMMIT DROP;
GRANT SELECT, INSERT ON probe_calls TO authenticated;

-- Direct call: Alice starts, Bob answers, Alice leaves. Bob is still joined
-- when Alice leaves, which is exactly the production receiver case.
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"f1111111-1111-4111-8111-111111111111","role":"authenticated","aal":"aal1"}',
  true
);
SET LOCAL ROLE authenticated;
INSERT INTO probe_calls
SELECT public.start_call('b1111111-1111-4111-8111-111111111111', 'voice', NULL);
RESET ROLE;

SELECT set_config(
  'request.jwt.claims',
  '{"sub":"f2222222-2222-4222-8222-222222222222","role":"authenticated","aal":"aal1"}',
  true
);
SET LOCAL ROLE authenticated;
SELECT public.join_call((SELECT id FROM probe_calls));
RESET ROLE;

SELECT pg_temp.assert_true(
  (SELECT status = 'answered' FROM public.calls WHERE id = (SELECT id FROM probe_calls)),
  'direct call is answered after the receiver joins'
);

SELECT set_config(
  'request.jwt.claims',
  '{"sub":"f1111111-1111-4111-8111-111111111111","role":"authenticated","aal":"aal1"}',
  true
);
SET LOCAL ROLE authenticated;
SELECT public.leave_call((SELECT id FROM probe_calls), 'hangup');
RESET ROLE;

SELECT pg_temp.assert_true(
  (SELECT status = 'ended' AND ended_reason = 'hangup'
   FROM public.calls WHERE id = (SELECT id FROM probe_calls)),
  'the caller leaving ends the direct call while the receiver is still joined'
);
SELECT pg_temp.assert_true(
  (SELECT duration_seconds IS NOT NULL
   FROM public.calls WHERE id = (SELECT id FROM probe_calls)),
  'the terminal direct call records its duration'
);
SELECT pg_temp.assert_true(
  (SELECT state = 'joined' FROM public.call_participants
   WHERE call_id = (SELECT id FROM probe_calls)
     AND user_id = 'f2222222-2222-4222-8222-222222222222'),
  'the receiver keeps its joined row so its own leave_call can release it'
);

-- Receiver-first: Bob answers and hangs up while Alice is still joined. The
-- direct call must end for both, and a racing second leave must stay a no-op.
TRUNCATE probe_calls;
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"f1111111-1111-4111-8111-111111111111","role":"authenticated","aal":"aal1"}',
  true
);
SET LOCAL ROLE authenticated;
INSERT INTO probe_calls
SELECT public.start_call('b1111111-1111-4111-8111-111111111111', 'voice', NULL);
RESET ROLE;

SELECT set_config(
  'request.jwt.claims',
  '{"sub":"f2222222-2222-4222-8222-222222222222","role":"authenticated","aal":"aal1"}',
  true
);
SET LOCAL ROLE authenticated;
SELECT public.join_call((SELECT id FROM probe_calls));
SELECT public.leave_call((SELECT id FROM probe_calls), 'hangup');
RESET ROLE;

SELECT pg_temp.assert_true(
  (SELECT status = 'ended' AND ended_reason = 'hangup'
   FROM public.calls WHERE id = (SELECT id FROM probe_calls)),
  'the receiver leaving first ends the direct call while the caller is joined'
);
SELECT pg_temp.assert_true(
  (SELECT state = 'joined' FROM public.call_participants
   WHERE call_id = (SELECT id FROM probe_calls)
     AND user_id = 'f1111111-1111-4111-8111-111111111111'),
  'the caller keeps its joined row for its own terminal leave'
);

SELECT set_config(
  'request.jwt.claims',
  '{"sub":"f1111111-1111-4111-8111-111111111111","role":"authenticated","aal":"aal1"}',
  true
);
SET LOCAL ROLE authenticated;
SELECT public.leave_call((SELECT id FROM probe_calls), 'hangup');
RESET ROLE;

SELECT pg_temp.assert_true(
  (SELECT status = 'ended' AND ended_reason = 'hangup'
   FROM public.calls WHERE id = (SELECT id FROM probe_calls)),
  'a racing second leave does not change the terminal direct call'
);

-- Group call: Alice starts, Bob joins, Alice leaves. The group must stay
-- active until the last joined participant leaves.
TRUNCATE probe_calls;
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"f1111111-1111-4111-8111-111111111111","role":"authenticated","aal":"aal1"}',
  true
);
SET LOCAL ROLE authenticated;
INSERT INTO probe_calls
SELECT public.start_call('b2222222-2222-4222-8222-222222222222', 'voice', NULL);
RESET ROLE;

SELECT set_config(
  'request.jwt.claims',
  '{"sub":"f2222222-2222-4222-8222-222222222222","role":"authenticated","aal":"aal1"}',
  true
);
SET LOCAL ROLE authenticated;
SELECT public.join_call((SELECT id FROM probe_calls));
RESET ROLE;

SELECT set_config(
  'request.jwt.claims',
  '{"sub":"f1111111-1111-4111-8111-111111111111","role":"authenticated","aal":"aal1"}',
  true
);
SET LOCAL ROLE authenticated;
SELECT public.leave_call((SELECT id FROM probe_calls), 'hangup');
RESET ROLE;

SELECT pg_temp.assert_true(
  (SELECT status = 'answered' FROM public.calls WHERE id = (SELECT id FROM probe_calls)),
  'a group call survives the first participant leaving'
);

SELECT set_config(
  'request.jwt.claims',
  '{"sub":"f2222222-2222-4222-8222-222222222222","role":"authenticated","aal":"aal1"}',
  true
);
SET LOCAL ROLE authenticated;
SELECT public.leave_call((SELECT id FROM probe_calls), 'hangup');
RESET ROLE;

SELECT pg_temp.assert_true(
  (SELECT status = 'ended' AND ended_reason = 'hangup'
   FROM public.calls WHERE id = (SELECT id FROM probe_calls)),
  'the last group participant leaving ends the group call'
);

ROLLBACK;
