-- Block state must reach both participants. The product decision is that the
-- blocked user may see who blocked them, so the row is visible to either side;
-- the RESTRICTIVE mfa_assurance_required policy still applies.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'user_blocks'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.user_blocks;
  END IF;
END
$$;

DROP POLICY IF EXISTS user_blocks_select_own ON public.user_blocks;
DROP POLICY IF EXISTS user_blocks_select_participant ON public.user_blocks;
CREATE POLICY user_blocks_select_participant ON public.user_blocks
  FOR SELECT TO authenticated
  USING (blocker_id = (select auth.uid()) OR blocked_id = (select auth.uid()));
