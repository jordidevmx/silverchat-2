-- Publish the two group-invite tables the in-chat Realtime channel binds.
--
-- A table that is missing from `supabase_realtime` fails silently: Realtime
-- accepts the join (the channel reports SUBSCRIBED, with no error) and then
-- delivers zero events for *every* table in that channel. The in-chat channel
-- bound `group_join_requests` and `chat_invite_links` without publishing them,
-- so open conversations stopped receiving messages live.
--
-- Publishing does not widen visibility: Realtime still evaluates the existing
-- RLS policies for each subscriber. Idempotent, following the pattern of
-- 0010_message_actions.sql and 20261213124000_realtime_audit.sql.
DO $$
DECLARE
  table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'group_join_requests',
    'chat_invite_links'
  ] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = table_name
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', table_name);
    END IF;
  END LOOP;
END
$$;
