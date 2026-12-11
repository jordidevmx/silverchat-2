-- Backend text limits: enforce every user-sent text limit for direct writes.
-- Triggers validate only the columns being written so legacy rows that exceed a
-- narrower product limit stay operable for unrelated updates (pin, avatar, name).
-- The global messages.content <= 10000 CHECK remains the coarse backstop.
BEGIN;

-- Chat, channel, and community messages share the messages table.
CREATE OR REPLACE FUNCTION public.enforce_message_text_limits() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.reply_to_story_id IS NOT NULL AND char_length(coalesce(NEW.content, '')) > 500 THEN
    RAISE EXCEPTION 'Story reply must be 500 characters or less';
  END IF;
  IF NEW.type IN ('image', 'video', 'audio') AND char_length(coalesce(NEW.content, '')) > 500 THEN
    RAISE EXCEPTION 'Media caption must be 500 characters or less';
  END IF;
  IF NEW.type = 'file' AND char_length(coalesce(NEW.content, '')) > 200 THEN
    RAISE EXCEPTION 'File caption must be 200 characters or less';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER messages_enforce_text_limits
  BEFORE INSERT OR UPDATE OF content, type, reply_to_story_id ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.enforce_message_text_limits();
REVOKE ALL ON FUNCTION public.enforce_message_text_limits() FROM PUBLIC, anon, authenticated, service_role;

-- Profile fields mirror the settings form: names 50, bio 160, social links 500
-- per value with at most 20 custom entries.
CREATE OR REPLACE FUNCTION public.enforce_profile_text_limits() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_key text;
  v_value jsonb;
  v_custom jsonb;
  v_entry jsonb;
BEGIN
  IF char_length(coalesce(NEW.display_name, '')) > 50 THEN
    RAISE EXCEPTION 'Display name must be 50 characters or less';
  END IF;
  IF char_length(coalesce(NEW.first_name, '')) > 50 THEN
    RAISE EXCEPTION 'First name must be 50 characters or less';
  END IF;
  IF char_length(coalesce(NEW.last_name, '')) > 50 THEN
    RAISE EXCEPTION 'Last name must be 50 characters or less';
  END IF;
  IF char_length(coalesce(NEW.bio, '')) > 160 THEN
    RAISE EXCEPTION 'Bio must be 160 characters or less';
  END IF;
  IF NEW.social_links IS NULL OR jsonb_typeof(NEW.social_links) <> 'object' THEN
    RAISE EXCEPTION 'Social links must be a JSON object';
  END IF;
  FOR v_key, v_value IN SELECT key, value FROM jsonb_each(NEW.social_links) LOOP
    IF v_key <> 'custom'
      AND (jsonb_typeof(v_value) <> 'string' OR char_length(v_value #>> '{}') > 500) THEN
      RAISE EXCEPTION 'Social links must be 500 characters or less';
    END IF;
  END LOOP;
  IF NEW.social_links ? 'custom' THEN
    v_custom := NEW.social_links -> 'custom';
    IF jsonb_typeof(v_custom) <> 'array' OR jsonb_array_length(v_custom) > 20 THEN
      RAISE EXCEPTION 'Social links must be 500 characters or less';
    END IF;
    FOR v_entry IN SELECT value FROM jsonb_array_elements(v_custom) LOOP
      IF jsonb_typeof(v_entry) <> 'object'
        OR char_length(coalesce(v_entry ->> 'label', '')) > 500
        OR char_length(coalesce(v_entry ->> 'url', '')) > 500 THEN
        RAISE EXCEPTION 'Social links must be 500 characters or less';
      END IF;
    END LOOP;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER profiles_enforce_text_limits
  BEFORE INSERT OR UPDATE OF display_name, first_name, last_name, bio, social_links ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.enforce_profile_text_limits();
REVOKE ALL ON FUNCTION public.enforce_profile_text_limits() FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.enforce_chat_text_limits() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF char_length(coalesce(NEW.name, '')) > 100 THEN
    RAISE EXCEPTION 'Group name must be 100 characters or less';
  END IF;
  IF char_length(coalesce(NEW.description, '')) > 500 THEN
    RAISE EXCEPTION 'Group description must be 500 characters or less';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER chats_enforce_text_limits
  BEFORE INSERT OR UPDATE OF name, description ON public.chats
  FOR EACH ROW EXECUTE FUNCTION public.enforce_chat_text_limits();
REVOKE ALL ON FUNCTION public.enforce_chat_text_limits() FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.enforce_community_text_limits() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF char_length(coalesce(NEW.name, '')) > 100 THEN
    RAISE EXCEPTION 'Community name must be 100 characters or less';
  END IF;
  IF char_length(coalesce(NEW.description, '')) > 500 THEN
    RAISE EXCEPTION 'Community description must be 500 characters or less';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER communities_enforce_text_limits
  BEFORE INSERT OR UPDATE OF name, description ON public.communities
  FOR EACH ROW EXECUTE FUNCTION public.enforce_community_text_limits();
REVOKE ALL ON FUNCTION public.enforce_community_text_limits() FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.enforce_channel_text_limits() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF char_length(coalesce(NEW.name, '')) > 100 THEN
    RAISE EXCEPTION 'Channel name must be 100 characters or less';
  END IF;
  IF char_length(coalesce(NEW.slug, '')) > 50 THEN
    RAISE EXCEPTION 'Channel slug must be 50 characters or less';
  END IF;
  IF char_length(coalesce(NEW.description, '')) > 500 THEN
    RAISE EXCEPTION 'Channel description must be 500 characters or less';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER channels_enforce_text_limits
  BEFORE INSERT OR UPDATE OF name, slug, description ON public.channels
  FOR EACH ROW EXECUTE FUNCTION public.enforce_channel_text_limits();
REVOKE ALL ON FUNCTION public.enforce_channel_text_limits() FROM PUBLIC, anon, authenticated, service_role;

-- Reactions are direct inserts; keep the same 32-character bound as the RPC.
CREATE OR REPLACE FUNCTION public.enforce_reaction_text_limits() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF char_length(NEW.emoji) < 1 OR char_length(NEW.emoji) > 32 THEN
    RAISE EXCEPTION 'Reaction must be between 1 and 32 characters';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER message_reactions_enforce_text_limits
  BEFORE INSERT ON public.message_reactions
  FOR EACH ROW EXECUTE FUNCTION public.enforce_reaction_text_limits();
REVOKE ALL ON FUNCTION public.enforce_reaction_text_limits() FROM PUBLIC, anon, authenticated, service_role;

-- Signup metadata can bypass the settings form; clamp it before the profile trigger.
CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  signup_language text := NEW.raw_user_meta_data->>'language';
  signup_name text := left(coalesce(nullif(btrim(NEW.raw_user_meta_data->>'display_name'), ''), 'New User'), 50);
BEGIN
  INSERT INTO public.profiles(id, username, display_name)
  VALUES (NEW.id, 'user_' || substr(NEW.id::text, 1, 8), signup_name);
  INSERT INTO public.user_settings(user_id, language, language_explicit)
  VALUES (
    NEW.id,
    CASE WHEN signup_language = 'es' THEN 'es' ELSE 'en' END,
    false
  );
  RETURN NEW;
END;
$$;
ALTER FUNCTION public.handle_new_user() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated, service_role;

COMMIT;
