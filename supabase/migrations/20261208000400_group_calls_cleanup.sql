-- Group calls, phase 5/5: background sweeps.
--
-- Two minute-ly jobs, exposed as functions so the SQL suite can call them
-- deterministically instead of waiting for pg_cron:
--
--   expire_stale_ringing_calls   a ring nobody answered within 20 s ends as
--                                missed and releases the initiator.
--   cleanup_ghost_call_participants
--                                a joined row without a heartbeat for 45 s is
--                                marked left (tab closed, crash, network loss);
--                                a call emptied that way ends as network_lost.
--
-- Both run as the table owner and are not callable by clients.

CREATE OR REPLACE FUNCTION public.expire_stale_ringing_calls()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  WITH expired AS (
    UPDATE public.calls c
    SET status = 'missed',
        decline_reason = 'missed',
        ended_at = now()
    WHERE c.status = 'ringing'
      AND c.started_at < now() - interval '20 seconds'
      AND NOT EXISTS (
        SELECT 1
        FROM public.call_participants p
        WHERE p.call_id = c.id
          AND p.state = 'joined'
          AND p.user_id <> c.initiator_id
      )
    RETURNING c.id
  )
  UPDATE public.call_participants p
  SET state = CASE WHEN p.state = 'joined' THEN 'left' ELSE 'missed' END,
      left_at = CASE WHEN p.state = 'joined' THEN now() ELSE p.left_at END
  FROM expired e
  WHERE p.call_id = e.id AND p.state IN ('joined', 'ringing');
END;
$$;

CREATE OR REPLACE FUNCTION public.cleanup_ghost_call_participants()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.call_participants
  SET state = 'left', left_at = now()
  WHERE state = 'joined'
    AND last_seen_at < now() - interval '45 seconds';

  WITH emptied AS (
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
    WHERE c.status IN ('ringing', 'answered')
      AND NOT EXISTS (
        SELECT 1 FROM public.call_participants p
        WHERE p.call_id = c.id AND p.state = 'joined'
      )
    RETURNING c.id
  )
  UPDATE public.call_participants p
  SET state = 'missed'
  FROM emptied e
  WHERE p.call_id = e.id AND p.state = 'ringing';
END;
$$;

REVOKE ALL ON FUNCTION public.expire_stale_ringing_calls() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.cleanup_ghost_call_participants() FROM PUBLIC, anon, authenticated;

SELECT cron.unschedule('cleanup_stale_calls')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'cleanup_stale_calls');
SELECT cron.schedule(
  'cleanup_stale_calls',
  '* * * * *',
  'SELECT public.expire_stale_ringing_calls()'
);

SELECT cron.unschedule('cleanup_ghost_call_participants')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'cleanup_ghost_call_participants');
SELECT cron.schedule(
  'cleanup_ghost_call_participants',
  '* * * * *',
  'SELECT public.cleanup_ghost_call_participants()'
);

COMMENT ON FUNCTION public.expire_stale_ringing_calls() IS
  'Sweeps ringing calls nobody answered within 20 s to missed and releases their participants.';
COMMENT ON FUNCTION public.cleanup_ghost_call_participants() IS
  'Drops joined participants without a 45 s heartbeat and ends calls left empty.';
