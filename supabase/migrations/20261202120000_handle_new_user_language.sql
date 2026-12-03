-- Seed user_settings.language from raw_user_meta_data during user signup so
-- brand-new accounts receive auth emails in their active signup UI language.
CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles(id, username, display_name)
  VALUES (NEW.id, 'user_' || substr(NEW.id::text, 1, 8),
          COALESCE(NEW.raw_user_meta_data->>'display_name', 'New User'));
  INSERT INTO public.user_settings(user_id, language)
  VALUES (
    NEW.id,
    CASE
      WHEN NEW.raw_user_meta_data->>'language' = 'es' THEN 'es'::public.language_preference
      ELSE 'en'::public.language_preference
    END
  );
  RETURN NEW;
END;
$$;
ALTER FUNCTION public.handle_new_user() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated, service_role;
