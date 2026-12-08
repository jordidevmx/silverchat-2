-- Group calls, phase 3/5: the participant lifecycle.
--
-- join_call      answers a ring or joins late (capacity 8, stops the other rings)
-- decline_call   removes the caller's row; direct calls still end immediately
-- leave_call     removes the caller; the last leaver ends the call
-- heartbeat_call keeps a joined row fresh for ghost cleanup
-- mark_call_video now requires a joined participant
--
-- Every write is serialized per call with an advisory lock so two joiners or
-- two last leavers cannot interleave their count checks.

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
  IF v_call.status NOT IN ('ringing', 'answered') THEN
    RAISE EXCEPTION 'Call is not active';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('call:' || p_call_id::text, 0));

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

    -- The ring window belongs to the call, not to each invitee: once somebody
    -- answered, everyone else stops ringing and may join from the chat banner.
    UPDATE public.call_participants
    SET state = 'missed'
    WHERE call_id = p_call_id AND state = 'ringing' AND user_id <> v_uid;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.decline_call(
  p_call_id uuid,
  p_reason text DEFAULT 'declined'
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_call record;
  v_uid uuid := auth.uid();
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

  UPDATE public.call_participants
  SET state = 'declined', decline_reason = p_reason, left_at = now()
  WHERE call_id = p_call_id AND user_id = v_uid AND state IN ('ringing', 'joined');

  -- Direct and self calls keep today's UX: declining ends the call. A busy
  -- auto-reject is recorded as missed/busy so the caller sees "busy".
  IF v_call.chat_id IS NOT NULL AND v_call.status IN ('ringing', 'answered') THEN
    IF EXISTS (
      SELECT 1 FROM public.chats WHERE id = v_call.chat_id AND type IN ('direct', 'self')
    ) THEN
      IF p_reason = 'busy' THEN
        UPDATE public.calls
        SET status = 'missed', decline_reason = 'busy', ended_at = now()
        WHERE id = p_call_id;
      ELSIF p_reason = 'missed' THEN
        UPDATE public.calls
        SET status = 'missed', decline_reason = 'missed', ended_at = now()
        WHERE id = p_call_id;
      ELSE
        UPDATE public.calls
        SET status = 'declined', decline_reason = p_reason, ended_at = now()
        WHERE id = p_call_id;
      END IF;

      UPDATE public.call_participants
      SET state = 'missed'
      WHERE call_id = p_call_id AND state = 'ringing' AND user_id <> v_uid;
    END IF;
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

  UPDATE public.call_participants
  SET state = 'left', left_at = now()
  WHERE call_id = p_call_id AND user_id = v_uid AND state = 'joined';

  IF NOT FOUND THEN
    -- Already out (or never in): leaving twice is a no-op.
    RETURN;
  END IF;

  SELECT count(*)::integer INTO v_remaining
  FROM public.call_participants
  WHERE call_id = p_call_id AND state = 'joined';

  IF v_remaining > 0 THEN
    RETURN;
  END IF;

  -- Nobody left: a call that never connected is canceled, a connected one ends
  -- with the elapsed duration from the first join.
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

CREATE OR REPLACE FUNCTION public.heartbeat_call(p_call_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF NOT public.auth_mfa_satisfied() THEN
    RAISE EXCEPTION 'MFA required' USING ERRCODE = '42501';
  END IF;
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501';
  END IF;

  UPDATE public.call_participants
  SET last_seen_at = now()
  WHERE call_id = p_call_id AND user_id = v_uid AND state = 'joined';
END;
$$;

CREATE OR REPLACE FUNCTION public.mark_call_video(p_call_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF NOT public.auth_mfa_satisfied() THEN
    RAISE EXCEPTION 'MFA required' USING ERRCODE = '42501';
  END IF;
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.call_participants
    WHERE call_id = p_call_id AND user_id = v_uid AND state = 'joined'
  ) THEN
    RAISE EXCEPTION 'Not in this call';
  END IF;

  UPDATE public.calls
  SET type = 'video'
  WHERE id = p_call_id AND status = 'answered' AND type = 'voice';
END;
$$;

REVOKE ALL ON FUNCTION public.join_call(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.decline_call(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.leave_call(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.heartbeat_call(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.mark_call_video(uuid) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.join_call(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.decline_call(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.leave_call(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.heartbeat_call(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_call_video(uuid) TO authenticated;
