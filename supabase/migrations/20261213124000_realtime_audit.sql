-- Audit realtime coverage for channels, communities and the remaining
-- per-user signals. This migration adds two narrow event tables instead of
-- publishing tables whose RLS deliberately hides rows (channels, invitations).

CREATE TABLE IF NOT EXISTS public.user_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  read_at timestamp with time zone
);

ALTER TABLE public.user_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.user_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.user_events TO authenticated;
GRANT UPDATE (read_at) ON public.user_events TO authenticated;

DROP POLICY IF EXISTS user_events_mark_read ON public.user_events;
CREATE POLICY user_events_mark_read ON public.user_events
  FOR UPDATE TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

DROP POLICY IF EXISTS user_events_select_own ON public.user_events;
CREATE POLICY user_events_select_own ON public.user_events
  FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()));

DROP POLICY IF EXISTS mfa_assurance_required ON public.user_events;
CREATE POLICY mfa_assurance_required ON public.user_events
  AS RESTRICTIVE FOR ALL TO authenticated
  USING ((select auth_mfa_satisfied()));

CREATE INDEX IF NOT EXISTS idx_user_events_user_created
  ON public.user_events (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_events_read_created
  ON public.user_events (created_at)
  WHERE read_at IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.channel_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- No FK: a channel deletion must still be observable by followers.
  channel_id uuid NOT NULL,
  kind text NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.channel_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.channel_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.channel_events TO authenticated;

DROP POLICY IF EXISTS channel_events_select ON public.channel_events;
CREATE POLICY channel_events_select ON public.channel_events
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS mfa_assurance_required ON public.channel_events;
CREATE POLICY mfa_assurance_required ON public.channel_events
  AS RESTRICTIVE FOR ALL TO authenticated
  USING ((select auth_mfa_satisfied()));

CREATE INDEX IF NOT EXISTS idx_channel_events_created
  ON public.channel_events (created_at DESC);

DO $$
DECLARE
  table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'user_events',
    'channel_events',
    'communities',
    'community_members',
    'call_participants'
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

-- Logout deletes device rows (session-bound registry). A per-user event keeps
-- the revoked device's UI immediate without exposing the devices table or
-- requiring the client to guess why its row disappeared.
CREATE OR REPLACE FUNCTION public.record_device_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    -- Account deletion cascades into devices; never reference a user that no
    -- longer exists (the event FK would abort the account cleanup).
    IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = OLD.user_id) THEN
      RETURN OLD;
    END IF;
    INSERT INTO public.user_events (user_id, kind, payload)
    VALUES (
      OLD.user_id,
      'device_revoked',
      jsonb_build_object(
        'device_fingerprint', OLD.device_fingerprint,
        'session_id', OLD.session_id
      )
    );
  END IF;
  RETURN OLD;
END;
$$;

ALTER FUNCTION public.record_device_event() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.record_device_event() FROM PUBLIC, anon, authenticated, service_role;

DROP TRIGGER IF EXISTS devices_user_event ON public.devices;
CREATE TRIGGER devices_user_event
  AFTER DELETE ON public.devices
  FOR EACH ROW EXECUTE FUNCTION public.record_device_event();

-- Per-user notifications: channel invitations, community removal and role
-- changes. Writes are SECURITY DEFINER so clients never insert their own.
CREATE OR REPLACE FUNCTION public.record_user_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_TABLE_NAME = 'channel_invitations' AND TG_OP = 'INSERT' THEN
    INSERT INTO public.user_events (user_id, kind, payload)
    VALUES (
      NEW.recipient_id,
      'channel_invitation',
      jsonb_build_object('channel_id', NEW.channel_id, 'invitation_id', NEW.id)
    );
  ELSIF TG_TABLE_NAME = 'community_members' AND TG_OP = 'DELETE' THEN
    INSERT INTO public.user_events (user_id, kind, payload)
    VALUES (
      OLD.user_id,
      'community_removed',
      jsonb_build_object('community_id', OLD.community_id)
    );
  ELSIF TG_TABLE_NAME = 'community_members' AND TG_OP = 'UPDATE' AND OLD.role IS DISTINCT FROM NEW.role THEN
    INSERT INTO public.user_events (user_id, kind, payload)
    VALUES (
      NEW.user_id,
      'community_role_changed',
      jsonb_build_object('community_id', NEW.community_id, 'role', NEW.role)
    );
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

ALTER FUNCTION public.record_user_event() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.record_user_event() FROM PUBLIC, anon, authenticated, service_role;

DROP TRIGGER IF EXISTS channel_invitation_user_event ON public.channel_invitations;
CREATE TRIGGER channel_invitation_user_event
  AFTER INSERT ON public.channel_invitations
  FOR EACH ROW EXECUTE FUNCTION public.record_user_event();

DROP TRIGGER IF EXISTS community_member_removed_user_event ON public.community_members;
CREATE TRIGGER community_member_removed_user_event
  AFTER DELETE ON public.community_members
  FOR EACH ROW EXECUTE FUNCTION public.record_user_event();

DROP TRIGGER IF EXISTS community_member_role_user_event ON public.community_members;
CREATE TRIGGER community_member_role_user_event
  AFTER UPDATE OF role ON public.community_members
  FOR EACH ROW EXECUTE FUNCTION public.record_user_event();

-- Broadcast channel lifecycle events. The payload intentionally carries only
-- the channel id and the event kind; clients refetch through their own RPCs.
CREATE OR REPLACE FUNCTION public.record_channel_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_channel_id uuid;
  v_kind text;
BEGIN
  IF TG_TABLE_NAME = 'channels' THEN
    v_channel_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.id ELSE NEW.id END;
    v_kind := CASE TG_OP
      WHEN 'INSERT' THEN 'created'
      WHEN 'UPDATE' THEN 'updated'
      ELSE 'deleted'
    END;
  ELSIF TG_TABLE_NAME = 'channel_invitations' THEN
    v_channel_id := NEW.channel_id;
    v_kind := 'invitation';
  ELSIF TG_TABLE_NAME = 'channel_followers' THEN
    v_channel_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.channel_id ELSE NEW.channel_id END;
    v_kind := CASE TG_OP WHEN 'INSERT' THEN 'follower_added' ELSE 'follower_removed' END;
  END IF;

  INSERT INTO public.channel_events (channel_id, kind) VALUES (v_channel_id, v_kind);

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

ALTER FUNCTION public.record_channel_event() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.record_channel_event() FROM PUBLIC, anon, authenticated, service_role;

DROP TRIGGER IF EXISTS channels_realtime_event ON public.channels;
CREATE TRIGGER channels_realtime_event
  AFTER INSERT OR DELETE
  OR UPDATE OF name, slug, description, avatar_url, owner_id, is_verified
  ON public.channels
  FOR EACH ROW EXECUTE FUNCTION public.record_channel_event();

DROP TRIGGER IF EXISTS channel_invitation_realtime_event ON public.channel_invitations;
CREATE TRIGGER channel_invitation_realtime_event
  AFTER INSERT ON public.channel_invitations
  FOR EACH ROW EXECUTE FUNCTION public.record_channel_event();

DROP TRIGGER IF EXISTS channel_follower_realtime_event ON public.channel_followers;
CREATE TRIGGER channel_follower_realtime_event
  AFTER INSERT OR DELETE ON public.channel_followers
  FOR EACH ROW EXECUTE FUNCTION public.record_channel_event();

-- These tables are delivery signals, not history. Drop channel events quickly
-- (clients only listen live) and keep user events long enough for catch-up.
SELECT cron.schedule(
  'cleanup_realtime_events',
  '30 4 * * *',
  $$
    DELETE FROM public.channel_events WHERE created_at < now() - interval '7 days';
    DELETE FROM public.user_events
      WHERE (read_at IS NOT NULL AND read_at < now() - interval '30 days')
         OR created_at < now() - interval '90 days';
  $$
);
