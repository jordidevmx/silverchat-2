-- Harden social-links traversal and cover reaction updates.
-- social_links is now bounded by shape, per-value length, entry count, and total
-- serialized size, so unknown keys cannot smuggle unbounded text through.
BEGIN;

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
  v_entry_key text;
  v_entry_value jsonb;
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
    IF char_length(NEW.social_links::text) > 30000 THEN
      RAISE EXCEPTION 'Social links are too large';
    END IF;
    IF (SELECT count(*) FROM jsonb_object_keys(NEW.social_links)) > 50 THEN
      RAISE EXCEPTION 'Social links contain too many keys';
    END IF;
    FOR v_key, v_value IN SELECT key, value FROM jsonb_each(NEW.social_links) LOOP
      IF char_length(v_key) > 50 THEN
        RAISE EXCEPTION 'Social link keys must be 50 characters or less';
      END IF;
      IF v_key = 'custom' THEN
        CONTINUE;
      END IF;
      IF jsonb_typeof(v_value) <> 'string' THEN
        RAISE EXCEPTION 'Social links must be string values';
      END IF;
      IF char_length(v_value #>> '{}') > 500 THEN
        RAISE EXCEPTION 'Social links must be 500 characters or less';
      END IF;
    END LOOP;
    IF NEW.social_links ? 'custom' THEN
      v_custom := NEW.social_links -> 'custom';
      IF jsonb_typeof(v_custom) <> 'array' THEN
        RAISE EXCEPTION 'Social links custom entries must be an array';
      END IF;
      IF jsonb_array_length(v_custom) > 20 THEN
        RAISE EXCEPTION 'Social links support at most 20 custom entries';
      END IF;
      FOR v_entry IN SELECT value FROM jsonb_array_elements(v_custom) LOOP
        IF jsonb_typeof(v_entry) <> 'object' THEN
          RAISE EXCEPTION 'Social links custom entries must be objects';
        END IF;
        IF (SELECT count(*) FROM jsonb_object_keys(v_entry)) > 10 THEN
          RAISE EXCEPTION 'Social links custom entries contain too many keys';
        END IF;
        FOR v_entry_key, v_entry_value IN SELECT key, value FROM jsonb_each(v_entry) LOOP
          IF char_length(v_entry_key) > 50 THEN
            RAISE EXCEPTION 'Social link keys must be 50 characters or less';
          END IF;
          IF jsonb_typeof(v_entry_value) <> 'string' THEN
            RAISE EXCEPTION 'Social links custom entries must be string values';
          END IF;
          IF char_length(v_entry_value #>> '{}') > 500 THEN
            RAISE EXCEPTION 'Social links must be 500 characters or less';
          END IF;
        END LOOP;
      END LOOP;
    END IF;
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.enforce_reaction_text_limits() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_insert boolean := TG_OP = 'INSERT';
  v_emoji boolean := false;
BEGIN
  IF NOT v_insert THEN
    v_emoji := NEW.emoji IS DISTINCT FROM OLD.emoji;
  END IF;
  IF (v_insert OR v_emoji) AND (char_length(NEW.emoji) < 1 OR char_length(NEW.emoji) > 32) THEN
    RAISE EXCEPTION 'Reaction must be between 1 and 32 characters';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS message_reactions_enforce_text_limits ON public.message_reactions;
CREATE TRIGGER message_reactions_enforce_text_limits
  BEFORE INSERT OR UPDATE OF emoji ON public.message_reactions
  FOR EACH ROW EXECUTE FUNCTION public.enforce_reaction_text_limits();

COMMIT;
