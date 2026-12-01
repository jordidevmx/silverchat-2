-- Replace legacy service-role JWT authentication for push fan-out with a
-- dedicated webhook secret stored in Supabase Vault.
--
-- The `pg_net` triggers call the `send-push` Edge Function with
-- `Authorization: Bearer <push_webhook_secret>`. The Edge Function compares it
-- in constant time against its own `PUSH_WEBHOOK_SECRET`. This keeps the
-- Supabase secret API key out of the database and lets the legacy
-- `anon`/`service_role` keys be disabled.

-- The return type changes, so CREATE OR REPLACE cannot be used here.
DROP FUNCTION IF EXISTS private.get_push_config();

CREATE FUNCTION private.get_push_config()
RETURNS TABLE(supabase_url text, webhook_secret text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, vault
AS $$
DECLARE
  v_url text;
  v_secret text;
BEGIN
  IF to_regclass('vault.decrypted_secrets') IS NULL THEN
    RETURN;
  END IF;

  SELECT ds.decrypted_secret INTO v_url
  FROM vault.decrypted_secrets ds
  WHERE ds.name = 'push_supabase_url'
  ORDER BY ds.created_at DESC
  LIMIT 1;

  SELECT ds.decrypted_secret INTO v_secret
  FROM vault.decrypted_secrets ds
  WHERE ds.name = 'push_webhook_secret'
  ORDER BY ds.created_at DESC
  LIMIT 1;

  IF NULLIF(btrim(COALESCE(v_url, '')), '') IS NULL
     OR NULLIF(btrim(COALESCE(v_secret, '')), '') IS NULL THEN
    RETURN;
  END IF;

  supabase_url := rtrim(btrim(v_url), '/');
  webhook_secret := btrim(v_secret);
  RETURN NEXT;
END;
$$;

REVOKE ALL ON FUNCTION private.get_push_config() FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.notify_new_message()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, private, net
AS $$
DECLARE
  v_config RECORD;
  v_target RECORD;
  v_payload jsonb;
BEGIN
  SELECT supabase_url, webhook_secret
  INTO v_config
  FROM private.get_push_config();

  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  FOR v_target IN
    SELECT * FROM private.resolve_message_push_targets(NEW)
  LOOP
    v_payload := jsonb_build_object(
      'user_id', v_target.user_id,
      'title', v_target.title,
      'body', v_target.body,
      'data', jsonb_build_object('url', '/chats/' || v_target.chat_id::text),
      'tag', v_target.chat_id::text
    );
    BEGIN
      PERFORM net.http_post(
        url := v_config.supabase_url || '/functions/v1/send-push',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'Authorization', 'Bearer ' || v_config.webhook_secret
        ),
        body := v_payload
      );
    EXCEPTION WHEN OTHERS THEN
      -- Never roll back message delivery if push fan-out encounters a transient error.
      NULL;
    END;
  END LOOP;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_new_call()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, private, net
AS $$
DECLARE
  v_config RECORD;
  v_target RECORD;
  v_payload jsonb;
BEGIN
  SELECT supabase_url, webhook_secret
  INTO v_config
  FROM private.get_push_config();

  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  FOR v_target IN
    SELECT * FROM private.resolve_call_push_targets(NEW)
  LOOP
    v_payload := jsonb_build_object(
      'user_id', v_target.user_id,
      'title', v_target.title,
      'body', v_target.body,
      'data', jsonb_build_object('url', '/calls', 'call_id', v_target.call_id::text),
      'tag', v_target.call_id::text
    );
    BEGIN
      PERFORM net.http_post(
        url := v_config.supabase_url || '/functions/v1/send-push',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'Authorization', 'Bearer ' || v_config.webhook_secret
        ),
        body := v_payload
      );
    EXCEPTION WHEN OTHERS THEN
      -- Never roll back call initiation if push fan-out encounters a transient error.
      NULL;
    END;
  END LOOP;

  RETURN NEW;
END;
$$;
