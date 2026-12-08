-- Group calls, phase 4/5: the ring verdict, push fan-out and event payload.
--
-- The incoming-call verdict now comes from the participant row: only an
-- invitee with state = 'ringing' inside the server-measured window rings, and
-- the call carries its chat type/name so the client can title a group ring.
--
-- Push fans out one notification per ringing participant. Blocks stop push for
-- direct calls (as today) but never for group calls: blocked members share the
-- group, so silencing a whole group call would punish everyone else in it.

DROP FUNCTION IF EXISTS public.answerable_incoming_calls(uuid);

CREATE FUNCTION public.answerable_incoming_calls(
  p_call_id uuid DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  chat_id uuid,
  initiator_id uuid,
  type public.call_type,
  started_at timestamptz,
  livekit_room_name text,
  expires_in_ms integer,
  chat_type public.chat_type,
  chat_name text
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT
    c.id,
    c.chat_id,
    c.initiator_id,
    c.type,
    c.started_at,
    c.livekit_room_name,
    GREATEST(
      0,
      CEIL(EXTRACT(EPOCH FROM (p.invited_at + interval '15 seconds' - now())) * 1000)
    )::integer AS expires_in_ms,
    ch.type AS chat_type,
    COALESCE(ch.name, '') AS chat_name
  FROM public.call_participants p
  JOIN public.calls c ON c.id = p.call_id
  JOIN public.chats ch ON ch.id = c.chat_id
  WHERE (p_call_id IS NULL OR c.id = p_call_id)
    AND p.user_id = auth.uid()
    AND p.state = 'ringing'
    AND p.invited_at > now() - interval '15 seconds'
    AND c.status IN ('ringing', 'answered')
    AND c.initiator_id IS DISTINCT FROM auth.uid()
  ORDER BY c.started_at DESC;
$$;

COMMENT ON FUNCTION public.answerable_incoming_calls(uuid) IS
  'Answerable incoming calls for the caller, measured from their own invited_at on the server clock.';

REVOKE ALL ON FUNCTION public.answerable_incoming_calls(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.answerable_incoming_calls(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION private.resolve_call_push_targets(p_call public.calls)
RETURNS TABLE(user_id uuid, title text, body text, call_id uuid)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_initiator_name text;
  v_chat_name text;
  v_is_group boolean;
BEGIN
  IF p_call.status <> 'ringing'
     OR p_call.chat_id IS NULL
     OR p_call.initiator_id IS NULL THEN
    RETURN;
  END IF;

  SELECT COALESCE(NULLIF(btrim(p.display_name), ''), 'Someone')
  INTO v_initiator_name
  FROM public.profiles p
  WHERE p.id = p_call.initiator_id;
  v_initiator_name := COALESCE(v_initiator_name, 'Someone');

  SELECT ch.name, ch.type = 'group'
  INTO v_chat_name, v_is_group
  FROM public.chats ch
  WHERE ch.id = p_call.chat_id;
  v_is_group := COALESCE(v_is_group, false);

  RETURN QUERY
  SELECT
    cp.user_id,
    CASE
      WHEN v_is_group THEN 'Incoming group call'
      ELSE 'Incoming ' || p_call.type::text || ' call'
    END AS title,
    CASE
      WHEN v_is_group THEN
        v_initiator_name || ' started a group call' ||
        CASE WHEN NULLIF(btrim(COALESCE(v_chat_name, '')), '') IS NULL
             THEN '' ELSE ' in ' || v_chat_name END
      ELSE v_initiator_name || ' is calling'
    END AS body,
    p_call.id AS call_id
  FROM public.call_participants cp
  JOIN public.chat_members cm
    ON cm.chat_id = p_call.chat_id AND cm.user_id = cp.user_id
  LEFT JOIN public.user_settings us ON us.user_id = cp.user_id
  WHERE cp.call_id = p_call.id
    AND cp.state = 'ringing'
    AND cp.user_id <> p_call.initiator_id
    AND (cm.muted_until IS NULL OR cm.muted_until <= now())
    AND COALESCE(us.notifications_enabled, true) = true
    AND (
      v_is_group
      OR NOT EXISTS (
        SELECT 1
        FROM public.user_blocks ub
        WHERE (ub.blocker_id = cp.user_id AND ub.blocked_id = p_call.initiator_id)
           OR (ub.blocker_id = p_call.initiator_id AND ub.blocked_id = cp.user_id)
      )
    )
    AND EXISTS (
      SELECT 1
      FROM public.devices d
      WHERE d.user_id = cp.user_id
        AND d.push_subscription IS NOT NULL
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.handle_call_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_initiator_name text;
  v_chat_type public.chat_type;
  v_joined_count integer;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status NOT IN ('ended', 'missed', 'declined', 'canceled', 'failed') THEN
      RETURN NEW;
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.status = NEW.status
       OR OLD.status NOT IN ('ringing', 'answered')
       OR NEW.status NOT IN ('ended', 'missed', 'declined', 'canceled', 'failed') THEN
      RETURN NEW;
    END IF;
  ELSE
    RETURN NEW;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('call_event:' || NEW.id::text, 0));

  IF EXISTS (
    SELECT 1 FROM public.messages m
    WHERE m.chat_id = NEW.chat_id
      AND m.type = 'system'
      AND m.content LIKE 'call:v1:%'
      AND public.extract_call_event_id(m.content) = NEW.id::text
  ) THEN
    RETURN NEW;
  END IF;

  SELECT COALESCE(NULLIF(btrim(display_name), ''), NULLIF(btrim(username), ''), NULL)
  INTO v_initiator_name
  FROM public.profiles
  WHERE id = NEW.initiator_id;

  SELECT type INTO v_chat_type FROM public.chats WHERE id = NEW.chat_id;

  -- Distinct people who ever joined, including those who already left.
  SELECT count(*)::integer INTO v_joined_count
  FROM public.call_participants
  WHERE call_id = NEW.id AND state IN ('joined', 'left');

  INSERT INTO public.messages (chat_id, sender_id, type, content, created_at)
  VALUES (
    NEW.chat_id,
    NULL,
    'system',
    'call:v1:' || jsonb_build_object(
      'callId', NEW.id,
      'type', NEW.type,
      'status', NEW.status,
      'declineReason', NEW.decline_reason,
      'endedReason', NEW.ended_reason,
      'startedAt', NEW.started_at,
      'endedAt', NEW.ended_at,
      'durationSeconds', NEW.duration_seconds,
      'initiatorId', NEW.initiator_id,
      'initiatorName', v_initiator_name,
      'chatType', v_chat_type,
      'joinedCount', v_joined_count
    )::text,
    COALESCE(NEW.ended_at, NEW.started_at, now())
  );

  RETURN NEW;
END;
$$;

ALTER FUNCTION public.handle_call_event() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.handle_call_event() FROM PUBLIC, anon, authenticated, service_role;
