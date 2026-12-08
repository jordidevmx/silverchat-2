-- Group calls, phase 1/5: participant state.
--
-- `calls` stays the session row (room, type, status). Per-person state moves
-- to `call_participants`, so a group call can have some people ringing, some
-- joined and some gone without overloading the single `calls.status`.
--
-- Write access is RPC-only (see the lifecycle migrations): the table has a
-- SELECT policy for chat members and no INSERT/UPDATE/DELETE grant. That
-- closes the old 1:1 hole where any chat member could write the call row.
--
-- The per-initiator "one active call" index is superseded by the partial
-- unique index on `state = 'joined'`: a member who started a call and left it
-- must be free to join or start another while the original call continues.

CREATE TABLE IF NOT EXISTS public.call_participants (
  call_id uuid NOT NULL REFERENCES public.calls(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  state text NOT NULL CHECK (state IN ('ringing', 'joined', 'left', 'declined', 'missed')),
  invited_at timestamptz NOT NULL DEFAULT now(),
  joined_at timestamptz,
  left_at timestamptz,
  -- Heartbeat for ghost cleanup (see 20261208000400_group_calls_cleanup.sql).
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  decline_reason text,
  PRIMARY KEY (call_id, user_id)
);

-- A user can be joined to at most one call at a time. Ringing rows may
-- coexist (a member can be rung by two groups), which is why only `joined`
-- is constrained.
CREATE UNIQUE INDEX IF NOT EXISTS uq_call_participants_joined
  ON public.call_participants(user_id)
  WHERE state = 'joined';

CREATE INDEX IF NOT EXISTS idx_call_participants_user_state
  ON public.call_participants(user_id, state);

CREATE INDEX IF NOT EXISTS idx_call_participants_call_state
  ON public.call_participants(call_id, state);

ALTER TABLE public.call_participants ENABLE ROW LEVEL SECURITY;

-- Chat members see the participants of calls in their active chats so
-- Realtime can drive the ring, the grid and the late-join banner.
CREATE POLICY "call_participants_select" ON public.call_participants
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.calls c
      JOIN public.chat_members cm ON cm.chat_id = c.chat_id
      WHERE c.id = call_participants.call_id
        AND cm.user_id = auth.uid()
        AND public.is_chat_active(c.chat_id)
    )
  );

-- Same restrictive MFA gate as every table created before 0004 applied.
CREATE POLICY mfa_assurance_required ON public.call_participants AS RESTRICTIVE
  FOR ALL TO authenticated
  USING ((SELECT public.auth_mfa_satisfied()))
  WITH CHECK ((SELECT public.auth_mfa_satisfied()));

REVOKE ALL ON public.call_participants FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.call_participants TO authenticated;
GRANT SELECT ON public.call_participants TO service_role;

DROP INDEX IF EXISTS public.uq_calls_active_initiator;

COMMENT ON TABLE public.call_participants IS
  'Per-person call state. Written only by the call RPCs; SELECT for chat members.';
