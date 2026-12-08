-- Group calls, post-review fixes: a wider ghost window and self-healing
-- terminal rows.
--
-- 1. Heartbeats are best-effort. Background tabs throttle timers (Chrome
--    clamps them to once per minute, Firefox suspends hidden pages), so the
--    45 s window could drop a live participant and end the call underneath
--    them. 120 s tolerates a throttled tab while still clearing true ghosts;
--    a clean leave is recorded immediately by leave_call.
--
-- 2. The legacy client still ends 1:1 calls by updating `calls` directly, and
--    any crash or browser kill leaves the last `joined` row behind. A joined
--    row on a terminal call must not keep the user busy forever, nor block the
--    partial unique index on the next join. Every entry point now releases the
--    caller's (and the invitees') joined rows whose call already ended.

CREATE OR REPLACE FUNCTION public.release_terminal_call_rows(p_user_ids uuid[])
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_user_ids IS NULL OR cardinality(p_user_ids) = 0 THEN
    RETURN;
  END IF;

  UPDATE public.call_participants cp
  SET state = 'left', left_at = now()
  FROM public.calls c
  WHERE cp.call_id = c.id
    AND cp.user_id = ANY (p_user_ids)
    AND cp.state = 'joined'
    AND c.status NOT IN ('ringing', 'answered');
END;
$$;

REVOKE ALL ON FUNCTION public.release_terminal_call_rows(uuid[]) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.cleanup_ghost_call_participants()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_call_id uuid;
BEGIN
  FOR v_call_id IN
    SELECT DISTINCT p.call_id
    FROM public.call_participants p
    WHERE p.state = 'joined'
      AND p.last_seen_at < now() - interval '120 seconds'
  LOOP
    PERFORM pg_advisory_xact_lock(hashtextextended('call:' || v_call_id::text, 0));

    UPDATE public.call_participants
    SET state = 'left', left_at = now()
    WHERE call_id = v_call_id
      AND state = 'joined'
      AND last_seen_at < now() - interval '120 seconds';

    IF NOT EXISTS (
      SELECT 1 FROM public.call_participants
      WHERE call_id = v_call_id AND state = 'joined'
    ) THEN
      UPDATE public.calls c
      SET status = CASE WHEN c.status = 'ringing'
                        THEN 'missed'::public.call_status
                        ELSE 'ended'::public.call_status END,
          decline_reason = CASE WHEN c.status = 'ringing' THEN 'missed' ELSE c.decline_reason END,
          ended_reason = CASE WHEN c.status = 'answered' THEN 'network_lost' ELSE c.ended_reason END,
          ended_at = now(),
          duration_seconds = CASE
            WHEN c.answered_at IS NOT NULL
              THEN GREATEST(0, EXTRACT(EPOCH FROM (now() - c.answered_at))::integer)
            ELSE NULL
          END
      WHERE c.id = v_call_id AND c.status IN ('ringing', 'answered');

      UPDATE public.call_participants
      SET state = 'missed'
      WHERE call_id = v_call_id AND state = 'ringing';
    END IF;
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.cleanup_ghost_call_participants() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.start_call(
  p_chat_id uuid,
  p_type call_type,
  p_user_ids uuid[]
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_call_id uuid;
  v_room_name text;
  v_member record;
  v_chat record;
  v_uid uuid := auth.uid();
  v_member_count integer;
  v_targets uuid[];
BEGIN
  IF NOT public.auth_mfa_satisfied() THEN
    RAISE EXCEPTION 'MFA required' USING ERRCODE = '42501';
  END IF;
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_chat FROM public.chats WHERE id = p_chat_id;
  IF NOT FOUND OR NOT public.is_chat_member(p_chat_id, v_uid) THEN
    RAISE EXCEPTION 'Not a member of this chat';
  END IF;
  IF NOT public.is_chat_active(p_chat_id) THEN
    RAISE EXCEPTION 'Cannot call in a pending or rejected chat';
  END IF;
  IF v_chat.type NOT IN ('direct', 'self', 'group') THEN
    RAISE EXCEPTION 'Calls are only supported in direct, self and group chats';
  END IF;

  -- Serialize concurrent starts over the shared member set (AUD-004).
  FOR v_member IN
    SELECT user_id FROM public.chat_members
    WHERE chat_id = p_chat_id
    ORDER BY user_id
  LOOP
    PERFORM pg_advisory_xact_lock(hashtextextended(v_member.user_id::text, 0));
  END LOOP;

  IF EXISTS (
    SELECT 1 FROM public.calls
    WHERE chat_id = p_chat_id AND status IN ('ringing', 'answered')
  ) THEN
    RAISE EXCEPTION 'A call is already in progress in this chat';
  END IF;

  -- A joined row on a call that already ended (legacy client, crash) is not
  -- an active call: release it before the busy check and the insert below.
  PERFORM public.release_terminal_call_rows(ARRAY[v_uid]);

  -- Caller busy: a joined row on an active call, or a fresh ring that has not
  -- timed out yet (joining two calls at once is never valid).
  IF EXISTS (
    SELECT 1
    FROM public.call_participants cp
    JOIN public.calls c ON c.id = cp.call_id
    WHERE cp.user_id = v_uid
      AND c.status IN ('ringing', 'answered')
      AND (
        cp.state = 'joined'
        OR (cp.state = 'ringing' AND cp.invited_at > now() - interval '15 seconds')
      )
  ) THEN
    RAISE EXCEPTION 'You are already in a call';
  END IF;

  v_room_name := 'call_' || gen_random_uuid()::text;

  -- A self call is a mirror: nobody else can ever join, so it is answered.
  IF v_chat.type = 'self' THEN
    INSERT INTO public.calls (initiator_id, chat_id, type, status, livekit_room_name, answered_at)
    VALUES (v_uid, p_chat_id, p_type, 'answered', v_room_name, now())
    RETURNING id INTO v_call_id;
    INSERT INTO public.call_participants (call_id, user_id, state, joined_at)
    VALUES (v_call_id, v_uid, 'joined', now());
    RETURN v_call_id;
  END IF;

  IF v_chat.type = 'group' THEN
    SELECT count(*)::integer INTO v_member_count
    FROM public.chat_members WHERE chat_id = p_chat_id;

    IF v_member_count > 20 THEN
      IF p_user_ids IS NULL OR cardinality(p_user_ids) = 0 THEN
        RAISE EXCEPTION 'Choose the members to call';
      END IF;
    END IF;

    IF p_user_ids IS NOT NULL AND cardinality(p_user_ids) > 0 THEN
      IF cardinality(p_user_ids) > 7 THEN
        RAISE EXCEPTION 'Choose 1 to 7 people';
      END IF;
      IF cardinality(p_user_ids) <> (SELECT count(DISTINCT u) FROM unnest(p_user_ids) AS t(u)) THEN
        RAISE EXCEPTION 'Members must be distinct';
      END IF;
      IF v_uid = ANY (p_user_ids) THEN
        RAISE EXCEPTION 'You cannot call yourself';
      END IF;
      IF EXISTS (
        SELECT 1 FROM unnest(p_user_ids) AS t(u)
        WHERE NOT EXISTS (
          SELECT 1 FROM public.chat_members cm
          WHERE cm.chat_id = p_chat_id AND cm.user_id = t.u
        )
      ) THEN
        RAISE EXCEPTION 'A selected member is not in this chat';
      END IF;
      SELECT array_agg(t.u) INTO v_targets FROM unnest(p_user_ids) AS t(u);
    ELSE
      SELECT array_agg(cm.user_id) INTO v_targets
      FROM public.chat_members cm
      WHERE cm.chat_id = p_chat_id AND cm.user_id <> v_uid;
    END IF;

    -- Busy members are not rung; they can join later if they free up. Joined
    -- rows and fresh rings on ACTIVE calls count as busy; rows left behind on
    -- a terminal call do not.
    SELECT array_agg(t.u) INTO v_targets
    FROM unnest(v_targets) AS t(u)
    WHERE NOT EXISTS (
      SELECT 1
      FROM public.call_participants cp
      JOIN public.calls c ON c.id = cp.call_id
      WHERE cp.user_id = t.u
        AND c.status IN ('ringing', 'answered')
        AND (
          cp.state = 'joined'
          OR (cp.state = 'ringing' AND cp.invited_at > now() - interval '15 seconds')
        )
    );

    IF v_targets IS NULL OR cardinality(v_targets) = 0 THEN
      RAISE EXCEPTION 'No one in this group is available to call';
    END IF;

    PERFORM public.release_terminal_call_rows(v_targets);

    INSERT INTO public.calls (initiator_id, chat_id, type, status, livekit_room_name)
    VALUES (v_uid, p_chat_id, p_type, 'ringing', v_room_name)
    RETURNING id INTO v_call_id;

    INSERT INTO public.call_participants (call_id, user_id, state, joined_at)
    VALUES (v_call_id, v_uid, 'joined', now());

    INSERT INTO public.call_participants (call_id, user_id, state)
    SELECT v_call_id, t.u, 'ringing' FROM unnest(v_targets) AS t(u);

    RETURN v_call_id;
  END IF;

  -- Direct call: preserve the recipient-busy recording from 20261120000000,
  -- now expressed with participant rows (joined, or ringing inside 15 s).
  IF EXISTS (
    SELECT 1
    FROM public.chat_members recipient
    JOIN public.call_participants cp ON cp.user_id = recipient.user_id
    JOIN public.calls active ON active.id = cp.call_id
    WHERE recipient.chat_id = p_chat_id
      AND recipient.user_id <> v_uid
      AND active.status IN ('ringing', 'answered')
      AND (
        cp.state = 'joined'
        OR (cp.state = 'ringing' AND cp.invited_at > now() - interval '15 seconds')
      )
  ) THEN
    INSERT INTO public.calls
      (initiator_id, chat_id, type, status, decline_reason, ended_at, livekit_room_name)
    VALUES
      (v_uid, p_chat_id, p_type, 'missed', 'busy', now(), v_room_name)
    RETURNING id INTO v_call_id;
    RETURN v_call_id;
  END IF;

  INSERT INTO public.calls (initiator_id, chat_id, type, status, livekit_room_name)
  VALUES (v_uid, p_chat_id, p_type, 'ringing', v_room_name)
  RETURNING id INTO v_call_id;

  INSERT INTO public.call_participants (call_id, user_id, state, joined_at)
  VALUES (v_call_id, v_uid, 'joined', now());

  INSERT INTO public.call_participants (call_id, user_id, state)
  SELECT v_call_id, cm.user_id, 'ringing'
  FROM public.chat_members cm
  WHERE cm.chat_id = p_chat_id AND cm.user_id <> v_uid;

  RETURN v_call_id;
EXCEPTION
  WHEN unique_violation THEN
    -- uq_calls_active_chat backstop for a concurrent committed start.
    RAISE EXCEPTION 'A call is already in progress in this chat';
END;
$$;

REVOKE ALL ON FUNCTION public.start_call(uuid, public.call_type, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_call(uuid, public.call_type, uuid[]) TO authenticated;

CREATE OR REPLACE FUNCTION public.join_call(p_call_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_call record;
  v_uid uuid := auth.uid();
  v_joined integer;
BEGIN
  IF NOT public.auth_mfa_satisfied() THEN
    RAISE EXCEPTION 'MFA required' USING ERRCODE = '42501';
  END IF;
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_call FROM public.calls WHERE id = p_call_id;
  IF NOT FOUND OR NOT public.is_chat_member(v_call.chat_id, v_uid) THEN
    RAISE EXCEPTION 'Not a member of this chat';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('call:' || p_call_id::text, 0));

  -- Re-read after the lock: a sweep or the last leaver may have ended it.
  SELECT * INTO v_call FROM public.calls WHERE id = p_call_id;
  IF NOT FOUND OR v_call.status NOT IN ('ringing', 'answered') THEN
    RAISE EXCEPTION 'Call is not active';
  END IF;

  -- A joined row left behind on a terminal call would trip the partial unique
  -- index on this insert; release it first.
  PERFORM public.release_terminal_call_rows(ARRAY[v_uid]);

  SELECT count(*)::integer INTO v_joined
  FROM public.call_participants
  WHERE call_id = p_call_id AND state = 'joined';

  IF NOT EXISTS (
    SELECT 1 FROM public.call_participants
    WHERE call_id = p_call_id AND user_id = v_uid AND state = 'joined'
  ) AND v_joined >= 8 THEN
    RAISE EXCEPTION 'Call is full';
  END IF;

  BEGIN
    INSERT INTO public.call_participants (call_id, user_id, state, joined_at, last_seen_at)
    VALUES (p_call_id, v_uid, 'joined', now(), now())
    ON CONFLICT (call_id, user_id) DO UPDATE
      SET state = 'joined',
          joined_at = coalesce(public.call_participants.joined_at, now()),
          left_at = NULL,
          last_seen_at = now();
  EXCEPTION
    WHEN unique_violation THEN
      RAISE EXCEPTION 'You are already in a call';
  END;

  IF v_call.status = 'ringing' AND v_uid IS DISTINCT FROM v_call.initiator_id THEN
    UPDATE public.calls
    SET status = 'answered', answered_at = now()
    WHERE id = p_call_id AND status = 'ringing';

    UPDATE public.call_participants
    SET state = 'missed'
    WHERE call_id = p_call_id AND state = 'ringing' AND user_id <> v_uid;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.leave_call(
  p_call_id uuid,
  p_reason text DEFAULT 'hangup'
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_call record;
  v_uid uuid := auth.uid();
  v_remaining integer;
BEGIN
  IF NOT public.auth_mfa_satisfied() THEN
    RAISE EXCEPTION 'MFA required' USING ERRCODE = '42501';
  END IF;
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_call FROM public.calls WHERE id = p_call_id;
  IF NOT FOUND OR NOT public.is_chat_member(v_call.chat_id, v_uid) THEN
    RAISE EXCEPTION 'Not a member of this chat';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('call:' || p_call_id::text, 0));

  SELECT * INTO v_call FROM public.calls WHERE id = p_call_id;
  IF NOT FOUND THEN
    RETURN;
  END IF;

  -- Release the row even when the call already ended outside the RPCs: a
  -- terminal call must never hold the caller's busy slot.
  UPDATE public.call_participants
  SET state = 'left', left_at = now()
  WHERE call_id = p_call_id AND user_id = v_uid AND state = 'joined';

  IF NOT FOUND THEN
    RETURN;
  END IF;

  IF v_call.status NOT IN ('ringing', 'answered') THEN
    RETURN;
  END IF;

  SELECT count(*)::integer INTO v_remaining
  FROM public.call_participants
  WHERE call_id = p_call_id AND state = 'joined';

  IF v_remaining > 0 THEN
    RETURN;
  END IF;

  UPDATE public.calls
  SET status = CASE WHEN status = 'ringing'
                    THEN 'canceled'::public.call_status
                    ELSE 'ended'::public.call_status END,
      decline_reason = CASE WHEN status = 'ringing' THEN 'canceled' ELSE decline_reason END,
      ended_reason = CASE WHEN status = 'answered' THEN p_reason ELSE ended_reason END,
      ended_at = now(),
      duration_seconds = CASE
        WHEN status = 'answered' AND answered_at IS NOT NULL
          THEN GREATEST(0, EXTRACT(EPOCH FROM (now() - answered_at))::integer)
        ELSE NULL
      END
  WHERE id = p_call_id AND status IN ('ringing', 'answered');

  UPDATE public.call_participants
  SET state = 'missed'
  WHERE call_id = p_call_id AND state = 'ringing';
END;
$$;

REVOKE ALL ON FUNCTION public.join_call(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.leave_call(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.join_call(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.leave_call(uuid, text) TO authenticated;
