-- Call push must fan out after the participant rows exist.
--
-- `calls_after_insert_push` was a plain AFTER INSERT row trigger, so it fired
-- at the end of the `INSERT INTO calls` statement inside start_call — before
-- the function inserted any call_participants rows. Since the resolver reads
-- ringing participants, every call (direct and group) had zero targets.
-- Deferring the trigger to commit makes the participant rows visible.
--
-- The sweeps also take the per-call advisory lock that join_call/leave_call
-- use, so a sweep cannot interleave with a join and leave a joined row on a
-- terminal call. join_call/leave_call re-read the call status after locking.

DROP TRIGGER IF EXISTS calls_after_insert_push ON public.calls;
CREATE CONSTRAINT TRIGGER calls_after_insert_push
  AFTER INSERT ON public.calls
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_new_call();

CREATE OR REPLACE FUNCTION public.expire_stale_ringing_calls()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_call_id uuid;
BEGIN
  FOR v_call_id IN
    SELECT c.id
    FROM public.calls c
    WHERE c.status = 'ringing'
      AND c.started_at < now() - interval '20 seconds'
      AND NOT EXISTS (
        SELECT 1
        FROM public.call_participants p
        WHERE p.call_id = c.id
          AND p.state = 'joined'
          AND p.user_id <> c.initiator_id
      )
  LOOP
    PERFORM pg_advisory_xact_lock(hashtextextended('call:' || v_call_id::text, 0));

    -- Re-check under the lock: a join or a leave may have won the race.
    IF EXISTS (
      SELECT 1
      FROM public.calls c
      WHERE c.id = v_call_id
        AND c.status = 'ringing'
        AND NOT EXISTS (
          SELECT 1
          FROM public.call_participants p
          WHERE p.call_id = c.id
            AND p.state = 'joined'
            AND p.user_id <> c.initiator_id
        )
    ) THEN
      UPDATE public.calls
      SET status = 'missed', decline_reason = 'missed', ended_at = now()
      WHERE id = v_call_id AND status = 'ringing';

      UPDATE public.call_participants
      SET state = CASE WHEN state = 'joined' THEN 'left' ELSE 'missed' END,
          left_at = CASE WHEN state = 'joined' THEN now() ELSE left_at END
      WHERE call_id = v_call_id AND state IN ('joined', 'ringing');
    END IF;
  END LOOP;
END;
$$;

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
      AND p.last_seen_at < now() - interval '45 seconds'
  LOOP
    PERFORM pg_advisory_xact_lock(hashtextextended('call:' || v_call_id::text, 0));

    UPDATE public.call_participants
    SET state = 'left', left_at = now()
    WHERE call_id = v_call_id
      AND state = 'joined'
      AND last_seen_at < now() - interval '45 seconds';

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

REVOKE ALL ON FUNCTION public.expire_stale_ringing_calls() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.cleanup_ghost_call_participants() FROM PUBLIC, anon, authenticated;

-- Recreate join/leave with the status check after the lock.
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
  IF NOT FOUND OR v_call.status NOT IN ('ringing', 'answered') THEN
    RETURN;
  END IF;

  UPDATE public.call_participants
  SET state = 'left', left_at = now()
  WHERE call_id = p_call_id AND user_id = v_uid AND state = 'joined';

  IF NOT FOUND THEN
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
