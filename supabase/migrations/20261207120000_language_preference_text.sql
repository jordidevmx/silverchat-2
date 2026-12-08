-- Language codes are open-ended: the app registry decides which languages it
-- can render, and the database only validates the BCP 47 shape. This removes the
-- en/es enum so adding a language needs a catalog and a registry entry, not a
-- schema change per language.
--
-- Replace handle_new_user() first so its body no longer depends on the enum.
CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  signup_language text := NEW.raw_user_meta_data->>'language';
BEGIN
  INSERT INTO public.profiles(id, username, display_name)
  VALUES (NEW.id, 'user_' || substr(NEW.id::text, 1, 8),
          COALESCE(NEW.raw_user_meta_data->>'display_name', 'New User'));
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

ALTER TABLE public.user_settings
  ALTER COLUMN language DROP DEFAULT;

-- The explicit-choice trigger depends on the column type; recreate it after the
-- type change instead of mutating a live trigger dependency.
DROP TRIGGER IF EXISTS user_settings_language_explicit ON public.user_settings;

ALTER TABLE public.user_settings
  ALTER COLUMN language TYPE text USING language::text;

ALTER TABLE public.user_settings
  ALTER COLUMN language SET DEFAULT 'en';

ALTER TABLE public.user_settings
  ADD CONSTRAINT user_settings_language_format
  CHECK (language ~ '^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$');

CREATE TRIGGER user_settings_language_explicit
  BEFORE UPDATE OF language ON public.user_settings
  FOR EACH ROW EXECUTE FUNCTION public.mark_language_explicit();

DROP TYPE public.language_preference;
