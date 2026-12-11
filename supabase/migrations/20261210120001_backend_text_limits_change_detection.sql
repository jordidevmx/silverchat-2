-- Refine the text-limit triggers: validate a field only when it actually changes.
-- An unchanged legacy value therefore stays operable for unrelated writes, while
-- every attempted edit to a new over-limit value is still rejected.
BEGIN;

CREATE OR REPLACE FUNCTION public.enforce_message_text_limits() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_insert boolean := TG_OP = 'INSERT';
  v_content boolean := false;
  v_type boolean := false;
  v_reply boolean := false;
BEGIN
  IF NOT v_insert THEN
    v_content := NEW.content IS DISTINCT FROM OLD.content;
    v_type := NEW.type IS DISTINCT FROM OLD.type;
    v_reply := NEW.reply_to_story_id IS DISTINCT FROM OLD.reply_to_story_id;
  END IF;
  IF (v_insert OR v_content OR v_reply) AND NEW.reply_to_story_id IS NOT NULL
    AND char_length(coalesce(NEW.content, '')) > 500 THEN
    RAISE EXCEPTION 'Story reply must be 500 characters or less';
  END IF;
  IF (v_insert OR v_content OR v_type) AND NEW.type IN ('image', 'video', 'audio')
    AND char_length(coalesce(NEW.content, '')) > 500 THEN
    RAISE EXCEPTION 'Media caption must be 500 characters or less';
  END IF;
  IF (v_insert OR v_content OR v_type) AND NEW.type = 'file'
    AND char_length(coalesce(NEW.content, '')) > 200 THEN
    RAISE EXCEPTION 'File caption must be 200 characters or less';
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.enforce_profile_text_limits() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_insert boolean := TG_OP = 'INSERT';
  v_display boolean := false;
  v_first boolean := false;
  v_last boolean := false;
  v_bio boolean := false;
  v_links boolean := false;
  v_key text;
  v_value jsonb;
  v_custom jsonb;
  v_entry jsonb;
BEGIN
  IF NOT v_insert THEN
    v_display := NEW.display_name IS DISTINCT FROM OLD.display_name;
    v_first := NEW.first_name IS DISTINCT FROM OLD.first_name;
    v_last := NEW.last_name IS DISTINCT FROM OLD.last_name;
    v_bio := NEW.bio IS DISTINCT FROM OLD.bio;
    v_links := NEW.social_links IS DISTINCT FROM OLD.social_links;
  END IF;
  IF (v_insert OR v_display) AND char_length(coalesce(NEW.display_name, '')) > 50 THEN
    RAISE EXCEPTION 'Display name must be 50 characters or less';
  END IF;
  IF (v_insert OR v_first) AND char_length(coalesce(NEW.first_name, '')) > 50 THEN
    RAISE EXCEPTION 'First name must be 50 characters or less';
  END IF;
  IF (v_insert OR v_last) AND char_length(coalesce(NEW.last_name, '')) > 50 THEN
    RAISE EXCEPTION 'Last name must be 50 characters or less';
  END IF;
  IF (v_insert OR v_bio) AND char_length(coalesce(NEW.bio, '')) > 160 THEN
    RAISE EXCEPTION 'Bio must be 160 characters or less';
  END IF;
  IF v_insert OR v_links THEN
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
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.enforce_chat_text_limits() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_insert boolean := TG_OP = 'INSERT';
  v_name boolean := false;
  v_description boolean := false;
BEGIN
  IF NOT v_insert THEN
    v_name := NEW.name IS DISTINCT FROM OLD.name;
    v_description := NEW.description IS DISTINCT FROM OLD.description;
  END IF;
  IF (v_insert OR v_name) AND char_length(coalesce(NEW.name, '')) > 100 THEN
    RAISE EXCEPTION 'Group name must be 100 characters or less';
  END IF;
  IF (v_insert OR v_description) AND char_length(coalesce(NEW.description, '')) > 500 THEN
    RAISE EXCEPTION 'Group description must be 500 characters or less';
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.enforce_community_text_limits() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_insert boolean := TG_OP = 'INSERT';
  v_name boolean := false;
  v_description boolean := false;
BEGIN
  IF NOT v_insert THEN
    v_name := NEW.name IS DISTINCT FROM OLD.name;
    v_description := NEW.description IS DISTINCT FROM OLD.description;
  END IF;
  IF (v_insert OR v_name) AND char_length(coalesce(NEW.name, '')) > 100 THEN
    RAISE EXCEPTION 'Community name must be 100 characters or less';
  END IF;
  IF (v_insert OR v_description) AND char_length(coalesce(NEW.description, '')) > 500 THEN
    RAISE EXCEPTION 'Community description must be 500 characters or less';
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.enforce_channel_text_limits() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_insert boolean := TG_OP = 'INSERT';
  v_name boolean := false;
  v_slug boolean := false;
  v_description boolean := false;
BEGIN
  IF NOT v_insert THEN
    v_name := NEW.name IS DISTINCT FROM OLD.name;
    v_slug := NEW.slug IS DISTINCT FROM OLD.slug;
    v_description := NEW.description IS DISTINCT FROM OLD.description;
  END IF;
  IF (v_insert OR v_name) AND char_length(coalesce(NEW.name, '')) > 100 THEN
    RAISE EXCEPTION 'Channel name must be 100 characters or less';
  END IF;
  IF (v_insert OR v_slug) AND char_length(coalesce(NEW.slug, '')) > 50 THEN
    RAISE EXCEPTION 'Channel slug must be 50 characters or less';
  END IF;
  IF (v_insert OR v_description) AND char_length(coalesce(NEW.description, '')) > 500 THEN
    RAISE EXCEPTION 'Channel description must be 500 characters or less';
  END IF;
  RETURN NEW;
END $$;

COMMIT;
