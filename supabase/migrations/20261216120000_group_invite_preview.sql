-- Token-scoped preview data for the group invitation screen.
--
-- The invite token is the capability: authenticated users with MFA may read
-- only the group name, description, and whether an avatar exists, and may ask
-- the signing function to authorize that group's avatar. Membership, messages,
-- and Storage paths never leave these functions.

CREATE OR REPLACE FUNCTION public.get_group_invite_preview(p_token text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_preview jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT public.auth_mfa_satisfied() THEN
    RAISE EXCEPTION 'Authentication and MFA required' USING ERRCODE = '42501';
  END IF;
  IF p_token IS NULL OR length(p_token) = 0 OR length(p_token) > 256 THEN
    RETURN NULL;
  END IF;

  SELECT jsonb_build_object(
    'name', c.name,
    'description', c.description,
    'has_avatar', c.avatar_url IS NOT NULL AND c.avatar_url <> ''
  )
  INTO v_preview
  FROM public.chat_invite_links l
  JOIN public.chats c ON c.id = l.chat_id
  WHERE l.token = p_token
    AND l.is_active
    AND c.type = 'group'
  LIMIT 1;

  RETURN v_preview;
END $$;

CREATE OR REPLACE FUNCTION public.authorize_group_invite_avatar_read(p_token text)
RETURNS TABLE (bucket text, path text) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.auth_mfa_satisfied() THEN
    RAISE EXCEPTION 'Authentication and MFA required' USING ERRCODE = '42501';
  END IF;
  IF p_token IS NULL OR length(p_token) = 0 OR length(p_token) > 256 THEN
    RAISE EXCEPTION 'Group invite avatar unavailable' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT 'avatars'::text AS bucket, c.avatar_url AS path
  FROM public.chat_invite_links l
  JOIN public.chats c ON c.id = l.chat_id
  WHERE l.token = p_token
    AND l.is_active
    AND c.type = 'group'
    AND c.avatar_url IS NOT NULL
    AND c.avatar_url <> ''
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Group invite avatar unavailable' USING ERRCODE = '42501';
  END IF;
END $$;

ALTER FUNCTION public.get_group_invite_preview(text) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.get_group_invite_preview(text) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.get_group_invite_preview(text) TO authenticated;

ALTER FUNCTION public.authorize_group_invite_avatar_read(text) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.authorize_group_invite_avatar_read(text) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.authorize_group_invite_avatar_read(text) TO authenticated;
