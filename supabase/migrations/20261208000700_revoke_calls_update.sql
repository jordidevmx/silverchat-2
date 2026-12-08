-- The last direct-write path: the 1:1 client used to answer, decline and hang
-- up by updating lifecycle columns on `calls` (`status`, `answered_at`,
-- `decline_reason`, `ended_at`, `ended_reason`, `duration_seconds`). The
-- participant RPCs (join_call / decline_call / leave_call) own those
-- transitions now, and every call-table write must go through them.
--
-- A table-level REVOKE does not remove column grants, so both are needed.
-- `service_role` and the RPC owner (`postgres`) keep their privileges; the
-- SECURITY DEFINER functions continue to work.
--
-- Deploy ordering: apply this only after the client that calls the RPCs is
-- live. The previously deployed client still writes these columns directly.

REVOKE UPDATE ON public.calls FROM authenticated;
REVOKE UPDATE (
  answered_at,
  decline_reason,
  duration_seconds,
  ended_at,
  ended_reason,
  status
) ON public.calls FROM authenticated;
