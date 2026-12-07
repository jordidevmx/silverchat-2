-- Rollback-only check for handle_new_user() language seeding from raw_user_meta_data.
BEGIN;

CREATE FUNCTION pg_temp.assert_true(value boolean, message text) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  IF value IS DISTINCT FROM true THEN
    RAISE EXCEPTION '%', message;
  END IF;
END $$;

INSERT INTO auth.users(id, email, raw_user_meta_data) VALUES
  ('d1111111-1111-4111-8111-111111111111', 'lang-es@example.test', '{"language":"es"}'),
  ('d2222222-2222-4222-8222-222222222222', 'lang-en@example.test', '{"language":"en"}'),
  ('d3333333-3333-4333-8333-333333333333', 'lang-empty@example.test', '{}'),
  ('d4444444-4444-4444-8444-444444444444', 'lang-invalid@example.test', '{"language":"fr"}');

SELECT pg_temp.assert_true(
  (SELECT language::text = 'es' FROM public.user_settings WHERE user_id = 'd1111111-1111-4111-8111-111111111111'),
  'Signup with language=es metadata must seed user_settings.language=es'
);
SELECT pg_temp.assert_true(
  (SELECT language::text = 'en' FROM public.user_settings WHERE user_id = 'd2222222-2222-4222-8222-222222222222'),
  'Signup with language=en metadata must seed user_settings.language=en'
);
SELECT pg_temp.assert_true(
  (SELECT language::text = 'en' FROM public.user_settings WHERE user_id = 'd3333333-3333-4333-8333-333333333333'),
  'Signup without language metadata must default user_settings.language=en'
);
SELECT pg_temp.assert_true(
  (SELECT language::text = 'en' FROM public.user_settings WHERE user_id = 'd4444444-4444-4444-8444-444444444444'),
  'Signup with unsupported language metadata must safely fall back to user_settings.language=en'
);

SELECT pg_temp.assert_true(
  (SELECT language_explicit = false FROM public.user_settings WHERE user_id = 'd1111111-1111-4111-8111-111111111111'),
  'Signup with language=es metadata must leave the language non-explicit'
);
SELECT pg_temp.assert_true(
  (SELECT language_explicit = false FROM public.user_settings WHERE user_id = 'd2222222-2222-4222-8222-222222222222'),
  'Signup with language=en metadata must leave the language non-explicit'
);
SELECT pg_temp.assert_true(
  (SELECT language_explicit = false FROM public.user_settings WHERE user_id = 'd3333333-3333-4333-8333-333333333333'),
  'Signup without language metadata must leave the language non-explicit'
);
SELECT pg_temp.assert_true(
  (SELECT language_explicit = false FROM public.user_settings WHERE user_id = 'd4444444-4444-4444-8444-444444444444'),
  'Signup with unsupported language metadata must leave the language non-explicit'
);

-- A language change from the UI marks the account language explicit.
UPDATE public.user_settings
SET language = 'es'
WHERE user_id = 'd3333333-3333-4333-8333-333333333333';
SELECT pg_temp.assert_true(
  (SELECT language_explicit FROM public.user_settings WHERE user_id = 'd3333333-3333-4333-8333-333333333333'),
  'Changing language directly must mark it explicit'
);

ROLLBACK;
