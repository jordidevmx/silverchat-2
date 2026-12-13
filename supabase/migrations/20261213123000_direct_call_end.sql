-- Direct/self calls are 1:1: the first participant who leaves ends the call,
-- even while the other participant is still joined. Group/community calls keep
-- the last-leaver rule so one participant leaving does not end the room.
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
  v_chat_type public.chat_type;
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

  SELECT type INTO v_chat_type FROM public.chats WHERE id = v_call.chat_id;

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

  IF v_remaining > 0 AND v_chat_type NOT IN ('direct', 'self') THEN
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

ALTER FUNCTION public.leave_call(uuid, text) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.leave_call(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.leave_call(uuid, text) TO authenticated;
