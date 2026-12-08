-- Group calls, phase 2/5: start_call accepts groups.
--
-- The 3-argument version is the real implementation. The 2-argument version
-- stays as a compatibility wrapper so a client deployed before this branch
-- keeps working during rollout (no zero-downtime break on the direct path).
--
-- Ring rules: groups with <= 20 members ring everyone; above 20 the initiator
-- must pass 1..7 member ids (8 joined is the hard cap, the initiator occupies
-- one slot). Members already joined to another call are skipped and may join
-- later if they free up. Direct and self keep today's behavior.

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

  -- Caller busy: the participant row is the single source of truth now.
  IF EXISTS (
    SELECT 1 FROM public.call_participants
    WHERE user_id = v_uid AND state = 'joined'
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

    -- Busy members are not rung; they can join later if they free up.
    SELECT array_agg(t.u) INTO v_targets
    FROM unnest(v_targets) AS t(u)
    WHERE NOT EXISTS (
      SELECT 1 FROM public.call_participants cp
      WHERE cp.user_id = t.u AND cp.state = 'joined'
    );

    IF v_targets IS NULL OR cardinality(v_targets) = 0 THEN
      RAISE EXCEPTION 'No one in this group is available to call';
    END IF;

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

-- Rollout compatibility: the previous client calls this two-argument form.
CREATE OR REPLACE FUNCTION public.start_call(
  p_chat_id uuid,
  p_type call_type
)
RETURNS uuid
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.start_call(p_chat_id, p_type, NULL::uuid[]);
$$;

REVOKE ALL ON FUNCTION public.start_call(uuid, public.call_type, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_call(uuid, public.call_type, uuid[]) TO authenticated;
REVOKE ALL ON FUNCTION public.start_call(uuid, public.call_type) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_call(uuid, public.call_type) TO authenticated;

-- The chat UI needs to know a group call is running so it can offer "join".
CREATE OR REPLACE FUNCTION public.active_call_in_chat(p_chat_id uuid)
RETURNS TABLE (
  id uuid,
  type public.call_type,
  status public.call_status,
  joined_count integer
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT
    c.id,
    c.type,
    c.status,
    (
      SELECT count(*)::integer
      FROM public.call_participants p
      WHERE p.call_id = c.id AND p.state = 'joined'
    ) AS joined_count
  FROM public.calls c
  WHERE c.chat_id = p_chat_id
    AND c.status IN ('ringing', 'answered')
    AND public.is_chat_member(p_chat_id, auth.uid())
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.active_call_in_chat(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.active_call_in_chat(uuid) TO authenticated;

COMMENT ON FUNCTION public.start_call(uuid, public.call_type, uuid[]) IS
  'Starts a direct, self or group call. Groups above 20 members require 1..7 explicit invitees.';
