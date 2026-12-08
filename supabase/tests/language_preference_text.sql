-- Rollback-only verification for the open language-code migration.
BEGIN;

DO $$
DECLARE
  v_type text;
  v_default text;
  v_check text;
BEGIN
  SELECT data_type
  INTO v_type
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name = 'user_settings'
    AND column_name = 'language';

  ASSERT v_type = 'text', 'user_settings.language must be text';

  SELECT column_default
  INTO v_default
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name = 'user_settings'
    AND column_name = 'language';

  ASSERT v_default LIKE '''en''%', 'user_settings.language default must stay en';

  SELECT pg_get_constraintdef(oid)
  INTO v_check
  FROM pg_constraint
  WHERE conname = 'user_settings_language_format';

  ASSERT v_check IS NOT NULL, 'BCP 47 format constraint must exist';
  ASSERT v_check LIKE '%[a-z]{2,3}%', 'format constraint must validate language codes';

  ASSERT NOT EXISTS (
    SELECT 1
    FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'public' AND t.typname = 'language_preference'
  ), 'the en/es enum must be gone';

  ASSERT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'user_settings_language_explicit'
  ), 'the explicit-language trigger must still exist';
END $$;

ROLLBACK;
