-- Backend text limits: every user-sent text field is bounded even for direct writes.
-- Rollback-safe: all fixtures and assertions are discarded.
BEGIN;
CREATE FUNCTION pg_temp.assert_true(value boolean, message text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF value IS DISTINCT FROM true THEN RAISE EXCEPTION '%',message; END IF; END $$;
CREATE FUNCTION pg_temp.rejects(statement text, expected text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN EXECUTE statement;
  EXCEPTION WHEN OTHERS THEN
    IF position(expected IN SQLERRM)=0 THEN RAISE EXCEPTION 'Unexpected failure: %',SQLERRM; END IF;
    RETURN;
  END;
  RAISE EXCEPTION 'Statement unexpectedly succeeded: %',statement;
END $$;

INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES
 ('a1111111-1111-4111-8111-111111111111','limits-owner@example.test','{}'),
 ('a2222222-2222-4222-8222-222222222222','limits-member@example.test','{}'),
 ('a3333333-3333-4333-8333-333333333333','limits-long-name@example.test',jsonb_build_object('display_name',repeat('n',100)));
SELECT pg_temp.assert_true((SELECT char_length(display_name)=50 FROM public.profiles WHERE id='a3333333-3333-4333-8333-333333333333'),'Signup display name is clamped to 50');

SELECT set_config('request.jwt.claims','{"sub":"a1111111-1111-4111-8111-111111111111","role":"authenticated","aal":"aal1"}',true);
SET LOCAL ROLE authenticated;
UPDATE public.user_settings SET story_visibility='everyone' WHERE user_id=auth.uid();
SELECT set_config('test.group',(public.create_group_chat('Limits group',ARRAY['a2222222-2222-4222-8222-222222222222'::uuid]))::text,true);
SELECT set_config('test.community',(public.create_community('Limits community','Desc'))::text,true);
SELECT set_config('test.channel',(public.create_channel('Limits channel','limits-channel','Desc'))::text,true);
SELECT set_config('test.story',(public.create_story('text',NULL,'Story','#123456'))::text,true);

-- Media and file captions use narrower limits than the global 10,000 ceiling.
SELECT pg_temp.rejects(format('INSERT INTO public.messages(chat_id,sender_id,type,content) VALUES(%L,auth.uid(),''image'',repeat(''x'',501))',current_setting('test.group')::uuid),'Media caption');
SELECT pg_temp.rejects(format('INSERT INTO public.messages(chat_id,sender_id,type,content) VALUES(%L,auth.uid(),''video'',repeat(''x'',501))',current_setting('test.group')::uuid),'Media caption');
SELECT pg_temp.rejects(format('INSERT INTO public.messages(chat_id,sender_id,type,content) VALUES(%L,auth.uid(),''audio'',repeat(''x'',501))',current_setting('test.group')::uuid),'Media caption');
SELECT pg_temp.rejects(format('INSERT INTO public.messages(chat_id,sender_id,type,content) VALUES(%L,auth.uid(),''file'',repeat(''x'',201))',current_setting('test.group')::uuid),'File caption');
WITH saved AS (INSERT INTO public.messages(chat_id,sender_id,type,content) VALUES(current_setting('test.group')::uuid,auth.uid(),'image',repeat('x',500)) RETURNING id)
SELECT set_config('test.media',id::text,true) FROM saved;
SELECT pg_temp.assert_true((SELECT length(content)=500 FROM public.messages WHERE id=current_setting('test.media')::uuid),'Media caption at 500 accepted');
WITH saved AS (INSERT INTO public.messages(chat_id,sender_id,type,content) VALUES(current_setting('test.group')::uuid,auth.uid(),'file',repeat('x',200)) RETURNING id)
SELECT set_config('test.file',id::text,true) FROM saved;
SELECT pg_temp.assert_true((SELECT length(content)=200 FROM public.messages WHERE id=current_setting('test.file')::uuid),'File caption at 200 accepted');
SELECT pg_temp.rejects(format('UPDATE public.messages SET content=repeat(''x'',501) WHERE id=%L',current_setting('test.media')::uuid),'Media caption');

-- Profile names, bio, and links.
SELECT pg_temp.rejects('UPDATE public.profiles SET display_name=repeat(''a'',51) WHERE id=auth.uid()','Display name');
SELECT pg_temp.rejects('UPDATE public.profiles SET first_name=repeat(''a'',51) WHERE id=auth.uid()','First name');
SELECT pg_temp.rejects('UPDATE public.profiles SET last_name=repeat(''a'',51) WHERE id=auth.uid()','Last name');
SELECT pg_temp.rejects('UPDATE public.profiles SET bio=repeat(''a'',161) WHERE id=auth.uid()','Bio');
SELECT pg_temp.rejects(format('UPDATE public.profiles SET social_links=%L::jsonb WHERE id=auth.uid()',jsonb_build_object('twitter',repeat('a',501))::text),'Social links');
SELECT pg_temp.rejects(format('UPDATE public.profiles SET social_links=%L::jsonb WHERE id=auth.uid()',jsonb_build_object('custom',jsonb_build_array(jsonb_build_object('label',repeat('a',501),'url','https://example.test')))::text),'Social links');
SELECT pg_temp.rejects(format('UPDATE public.profiles SET social_links=%L::jsonb WHERE id=auth.uid()',(SELECT jsonb_build_object('custom',jsonb_agg(jsonb_build_object('label','l','url','https://example.test'))) FROM generate_series(1,21))::text),'Social links');
SELECT pg_temp.rejects('UPDATE public.profiles SET social_links=''[]''::jsonb WHERE id=auth.uid()','Social links');
UPDATE public.profiles SET display_name=repeat('a',50),first_name=repeat('b',50),last_name=repeat('c',50),bio=repeat('d',160),
 social_links='{"twitter":"https://x.com/ok","custom":[{"label":"l","url":"https://example.test"}]}'::jsonb
 WHERE id=auth.uid();
SELECT pg_temp.assert_true((SELECT length(display_name)=50 AND length(bio)=160 AND jsonb_array_length(social_links->'custom')=1 FROM public.profiles WHERE id=auth.uid()),'Profile limits at exact values accepted');

-- Authenticated writes to chat, community, and channel metadata are RPC-only.
SELECT pg_temp.rejects(format('UPDATE public.chats SET name=repeat(''a'',101) WHERE id=%L',current_setting('test.group')::uuid),'permission denied');
SELECT pg_temp.rejects(format('UPDATE public.communities SET name=repeat(''a'',101) WHERE id=%L',current_setting('test.community')::uuid),'permission denied');
SELECT pg_temp.rejects(format('UPDATE public.channels SET name=repeat(''a'',101) WHERE id=%L',current_setting('test.channel')::uuid),'permission denied');
-- Table-owner writes (definer and service paths) still cannot exceed the limits.
RESET ROLE;
SELECT pg_temp.rejects(format('UPDATE public.chats SET name=repeat(''a'',101) WHERE id=%L',current_setting('test.group')::uuid),'Group name');
SELECT pg_temp.rejects(format('UPDATE public.chats SET description=repeat(''a'',501) WHERE id=%L',current_setting('test.group')::uuid),'Group description');
SELECT pg_temp.rejects(format('UPDATE public.communities SET name=repeat(''a'',101) WHERE id=%L',current_setting('test.community')::uuid),'Community name');
SELECT pg_temp.rejects(format('UPDATE public.communities SET description=repeat(''a'',501) WHERE id=%L',current_setting('test.community')::uuid),'Community description');
SELECT pg_temp.rejects(format('UPDATE public.channels SET name=repeat(''a'',101) WHERE id=%L',current_setting('test.channel')::uuid),'Channel name');
SELECT pg_temp.rejects(format('UPDATE public.channels SET slug=repeat(''a'',51) WHERE id=%L',current_setting('test.channel')::uuid),'Channel slug');
SELECT pg_temp.rejects(format('UPDATE public.channels SET description=repeat(''a'',501) WHERE id=%L',current_setting('test.channel')::uuid),'Channel description');
-- A legacy over-limit row can still take unrelated updates because the trigger
-- only validates the columns that actually change.
SET LOCAL session_replication_role = replica;
WITH saved AS (INSERT INTO public.messages(chat_id,sender_id,type,content) VALUES(current_setting('test.group')::uuid,'a1111111-1111-4111-8111-111111111111','image',repeat('z',600)) RETURNING id)
SELECT set_config('test.legacy',id::text,true) FROM saved;
SET LOCAL session_replication_role = origin;
UPDATE public.messages SET is_pinned_in_chat=true WHERE id=current_setting('test.legacy')::uuid;
SELECT pg_temp.assert_true((SELECT is_pinned_in_chat FROM public.messages WHERE id=current_setting('test.legacy')::uuid),'Legacy over-limit row still supports unrelated updates');
SET LOCAL ROLE authenticated;

-- Reactions are direct inserts with their own length bound.
WITH saved AS (INSERT INTO public.messages(chat_id,sender_id,content) VALUES(current_setting('test.group')::uuid,auth.uid(),'React to me') RETURNING id)
SELECT set_config('test.reaction',id::text,true) FROM saved;
SELECT pg_temp.rejects(format('INSERT INTO public.message_reactions(message_id,user_id,emoji) VALUES(%L,auth.uid(),repeat(''a'',33))',current_setting('test.reaction')::uuid),'Reaction');
INSERT INTO public.message_reactions(message_id,user_id,emoji) VALUES(current_setting('test.reaction')::uuid,auth.uid(),repeat('a',32));
SELECT pg_temp.assert_true((SELECT length(emoji)=32 FROM public.message_reactions WHERE message_id=current_setting('test.reaction')::uuid AND user_id=auth.uid()),'Reaction at 32 accepted');

-- Story replies are text messages capped at 500, not the global 10,000 ceiling.
RESET ROLE;
SELECT set_config('request.jwt.claims','{"sub":"a2222222-2222-4222-8222-222222222222","role":"authenticated","aal":"aal1"}',true);
SET LOCAL ROLE authenticated;
SELECT set_config('test.direct',(public.create_direct_chat_request('a1111111-1111-4111-8111-111111111111',''))::text,true);
SELECT pg_temp.rejects(format('INSERT INTO public.messages(chat_id,sender_id,type,content,reply_to_story_id) VALUES(%L,auth.uid(),''text'',repeat(''x'',501),%L)',current_setting('test.direct')::uuid,current_setting('test.story')::uuid),'Story reply');
WITH saved AS (INSERT INTO public.messages(chat_id,sender_id,type,content,reply_to_story_id) VALUES(current_setting('test.direct')::uuid,auth.uid(),'text',repeat('x',500),current_setting('test.story')::uuid) RETURNING id)
SELECT set_config('test.reply',id::text,true) FROM saved;
SELECT pg_temp.assert_true((SELECT length(content)=500 AND reply_to_story_id=current_setting('test.story')::uuid FROM public.messages WHERE id=current_setting('test.reply')::uuid),'Story reply at 500 accepted');
SELECT pg_temp.rejects(format('UPDATE public.messages SET content=repeat(''x'',501) WHERE id=%L',current_setting('test.reply')::uuid),'Story reply');
RESET ROLE;
ROLLBACK;
