-- The account language must not override the device language until the user
-- explicitly chooses one. `language_explicit` records that choice.
ALTER TABLE public.user_settings
  ADD COLUMN IF NOT EXISTS language_explicit boolean NOT NULL DEFAULT false;

-- Conservative backfill: keep Spanish accounts and accounts whose signup
-- metadata carried a supported language as explicit. Accounts still holding the
-- 'en' default stay non-explicit so the device can win.
UPDATE public.user_settings AS s
SET language_explicit = true
FROM auth.users AS u
WHERE u.id = s.user_id
  AND (
    s.language = 'es'
    OR u.raw_user_meta_data->>'language' = s.language::text
  );

-- A direct language change in the app is an explicit choice by definition.
CREATE OR REPLACE FUNCTION public.mark_language_explicit() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.language IS DISTINCT FROM OLD.language THEN
    NEW.language_explicit := true;
  END IF;
  RETURN NEW;
END;
$$;
ALTER FUNCTION public.mark_language_explicit() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.mark_language_explicit() FROM PUBLIC, anon, authenticated, service_role;

DROP TRIGGER IF EXISTS user_settings_language_explicit ON public.user_settings;
CREATE TRIGGER user_settings_language_explicit
  BEFORE UPDATE OF language ON public.user_settings
  FOR EACH ROW EXECUTE FUNCTION public.mark_language_explicit();

-- Seed the marker from signup metadata so a signup language is already explicit.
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
    CASE
      WHEN signup_language = 'es' THEN 'es'::public.language_preference
      ELSE 'en'::public.language_preference
    END,
    COALESCE(signup_language IN ('en', 'es'), false)
  );
  RETURN NEW;
END;
$$;
ALTER FUNCTION public.handle_new_user() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated, service_role;

GRANT UPDATE(language_explicit) ON public.user_settings TO authenticated;
