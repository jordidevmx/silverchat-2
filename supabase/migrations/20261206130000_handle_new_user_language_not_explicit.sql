-- The signup language only seeds auth-email localization; it is not a choice the
-- user made in the app. Only onboarding-finish and the settings language picker
-- mark `language_explicit`, so the device language keeps winning until then.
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
    false
  );
  RETURN NEW;
END;
$$;
ALTER FUNCTION public.handle_new_user() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated, service_role;

-- Correct rows the previous migration marked explicit from signup metadata.
-- Existing Spanish accounts keep their explicit marker: they may have chosen it
-- in the app, and clearing it would flip their current UI to the device language.
UPDATE public.user_settings AS s
SET language_explicit = false
FROM auth.users AS u
WHERE u.id = s.user_id
  AND s.language_explicit
  AND u.raw_user_meta_data->>'language' = s.language::text;
