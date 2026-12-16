-- Rollback-safe verification for token-scoped group invite preview + avatar authorization.
BEGIN;

CREATE FUNCTION pg_temp.assert_true(value boolean, message text) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  IF value IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'ASSERTION FAILED: %', message;
  END IF;
END $$;

CREATE FUNCTION pg_temp.rejects(statement text, expected text DEFAULT '') RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE statement;
  EXCEPTION WHEN OTHERS THEN
    IF expected <> '' AND position(expected IN SQLERRM) = 0 THEN
      RAISE EXCEPTION 'Unexpected error (expected "%"): %', expected, SQLERRM;
    END IF;
    RETURN;
  END;
  RAISE EXCEPTION 'Expected statement to fail, but it succeeded: %', statement;
END $$;

CREATE FUNCTION pg_temp.act_as(p_user uuid, p_aal text DEFAULT 'aal2') RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config(
    'request.jwt.claims',
    json_build_object('sub', p_user::text, 'role', 'authenticated', 'aal', p_aal)::text,
    true
  );
END $$;

DO $$
DECLARE
  u_owner    uuid := 'a1111111-1111-4111-8111-111111111111';
  u_outsider uuid := 'a2222222-2222-4222-8222-222222222222';
  u_member   uuid := 'a3333333-3333-4333-8333-333333333333';
  v_grp_id   uuid;
  v_with_av  uuid;
  v_tok      text;
  v_no_av    uuid;
  v_no_av_tok text;
  v_preview  jsonb;
  v_row      record;
  v_keys     bigint;
BEGIN
  INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
    (u_owner,    'gip-owner@example.test',    '{"display_name":"Owner"}'),
    (u_outsider, 'gip-outsider@example.test', '{"display_name":"Outsider"}'),
    (u_member,   'gip-member@example.test',   '{"display_name":"Member"}');

  INSERT INTO auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at)
    VALUES ('a4444444-4444-4444-8444-444444444444', u_outsider, 'totp', 'verified', now(), now());

  INSERT INTO storage.buckets (id, name, public) VALUES ('avatars', 'avatars', false)
  ON CONFLICT (id) DO NOTHING;

  PERFORM pg_temp.act_as(u_owner);
  SET LOCAL ROLE authenticated;
  SELECT public.create_group_chat('Preview Group', ARRAY[u_member]) INTO v_grp_id;
  INSERT INTO storage.objects (bucket_id, name, owner)
    VALUES ('avatars', 'chat-' || v_grp_id::text || '/group-preview.webp', auth.uid());
  PERFORM public.update_group_info(
    v_grp_id,
    'Preview Group',
    'Una descripción del grupo para la invitación.',
    'chat-' || v_grp_id::text || '/group-preview.webp'
  );
  SELECT public.get_group_invite(v_grp_id) INTO v_tok;

  SELECT public.create_group_chat('No Avatar Group', ARRAY[u_member]) INTO v_no_av;
  PERFORM public.update_group_info(v_no_av, 'No Avatar Group', NULL, NULL);
  SELECT public.get_group_invite(v_no_av) INTO v_no_av_tok;
  RESET ROLE;

  -- Outsider with MFA sees only the minimal preview shape.
  PERFORM pg_temp.act_as(u_outsider, 'aal2');
  SET LOCAL ROLE authenticated;
  SELECT public.get_group_invite_preview(v_tok) INTO v_preview;
  PERFORM pg_temp.assert_true(
    v_preview = jsonb_build_object(
      'name', 'Preview Group',
      'description', 'Una descripción del grupo para la invitación.',
      'has_avatar', true
    ),
    'Preview returns name, description, and has_avatar only'
  );
  SELECT count(*) INTO v_keys FROM jsonb_object_keys(v_preview);
  PERFORM pg_temp.assert_true(v_keys = 3, 'Preview exposes exactly three keys');
  PERFORM pg_temp.assert_true(
    NOT (v_preview ? 'avatar_url') AND position('chat-' IN v_preview::text) = 0,
    'Preview never exposes the avatar storage path'
  );

  SELECT * INTO v_row FROM public.authorize_group_invite_avatar_read(v_tok);
  PERFORM pg_temp.assert_true(
    v_row.bucket = 'avatars' AND v_row.path = 'chat-' || v_grp_id::text || '/group-preview.webp',
    'Avatar authorization returns the existing group avatar path'
  );

  -- No avatar: preview is explicit and signing is rejected.
  SELECT public.get_group_invite_preview(v_no_av_tok) INTO v_preview;
  PERFORM pg_temp.assert_true(
    v_preview = jsonb_build_object('name', 'No Avatar Group', 'description', NULL, 'has_avatar', false),
    'No-avatar group reports has_avatar=false and a null description'
  );
  PERFORM pg_temp.rejects(
    format('SELECT * FROM public.authorize_group_invite_avatar_read(%L)', v_no_av_tok),
    'Group invite avatar unavailable'
  );

  -- Invalid tokens return null; they do not reveal whether a token existed.
  PERFORM pg_temp.assert_true(public.get_group_invite_preview('not-a-real-token') IS NULL, 'Invalid token returns null');
  PERFORM pg_temp.assert_true(public.get_group_invite_preview(NULL) IS NULL, 'Null token returns null');
  PERFORM pg_temp.rejects(
    format('SELECT * FROM public.authorize_group_invite_avatar_read(%L)', 'not-a-real-token'),
    'Group invite avatar unavailable'
  );

  -- Revoking deactivates both preview and avatar authorization.
  RESET ROLE;
  PERFORM pg_temp.act_as(u_owner, 'aal2');
  SET LOCAL ROLE authenticated;
  PERFORM public.revoke_group_invite(v_grp_id);
  RESET ROLE;

  PERFORM pg_temp.act_as(u_outsider, 'aal2');
  SET LOCAL ROLE authenticated;
  PERFORM pg_temp.assert_true(public.get_group_invite_preview(v_tok) IS NULL, 'Revoked token returns null');
  PERFORM pg_temp.rejects(
    format('SELECT * FROM public.authorize_group_invite_avatar_read(%L)', v_tok),
    'Group invite avatar unavailable'
  );
  RESET ROLE;

  -- MFA is required for both reads.
  RESET ROLE;
  PERFORM pg_temp.act_as(u_outsider, 'aal1');
  SET LOCAL ROLE authenticated;
  PERFORM pg_temp.rejects(format('SELECT public.get_group_invite_preview(%L)', v_no_av_tok), 'Authentication and MFA required');
  PERFORM pg_temp.rejects(format('SELECT * FROM public.authorize_group_invite_avatar_read(%L)', v_tok), 'Authentication and MFA required');
  RESET ROLE;

  -- Anon cannot execute either function.
  SET LOCAL ROLE anon;
  PERFORM pg_temp.rejects(format('SELECT public.get_group_invite_preview(%L)', v_no_av_tok), 'permission denied');
  PERFORM pg_temp.rejects(format('SELECT * FROM public.authorize_group_invite_avatar_read(%L)', v_no_av_tok), 'permission denied');
  RESET ROLE;
END $$;

ROLLBACK;
