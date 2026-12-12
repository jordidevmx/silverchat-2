BEGIN;

-- 20261127120000 added this bound as NOT VALID so historical rows would not
-- block deployment. Production validated it out of band; validate it everywhere
-- so a fresh database built from these migrations reaches the same state.
ALTER TABLE public.messages
  VALIDATE CONSTRAINT messages_content_length_check;

COMMIT;
