-- Device rows are bound to auth sessions. Session-local fixtures keep this
-- suite compatible with psql and rollback-only Staging; every assertion rolls back.
BEGIN;
CREATE FUNCTION pg_temp.assert_true(value boolean, message text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF value IS DISTINCT FROM true THEN RAISE EXCEPTION '%',message; END IF; END $$;
CREATE FUNCTION pg_temp.rejects(statement text, expected text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN EXECUTE statement;
  EXCEPTION WHEN OTHERS THEN
    IF position(expected IN SQLERRM) = 0 THEN RAISE EXCEPTION 'Unexpected failure: %', SQLERRM; END IF;
    RETURN;
  END;
  RAISE EXCEPTION 'Statement unexpectedly succeeded: %',statement;
END $$;
INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES
 ('e1111111-1111-4111-8111-111111111111','devices-alice@example.test','{}'),
 ('e2222222-2222-4222-8222-222222222222','devices-bob@example.test','{}');
INSERT INTO public.devices(user_id,device_name,device_fingerprint,session_id) VALUES
 ('e1111111-1111-4111-8111-111111111111','Legacy browser','device-legacy',NULL),
 ('e1111111-1111-4111-8111-111111111111','Live browser','device-live','a1111111-1111-4111-8111-111111111111'),
 ('e1111111-1111-4111-8111-111111111111','Revoked browser','device-revoked','a2222222-2222-4222-8222-222222222222'),
 ('e2222222-2222-4222-8222-222222222222','Other browser','device-bob','b1111111-1111-4111-8111-111111111111');
UPDATE public.devices SET revoked_at=now() WHERE device_fingerprint='device-revoked';

SELECT pg_temp.assert_true(has_table_privilege('authenticated','public.devices','SELECT'),'Authenticated keeps SELECT');
SELECT pg_temp.assert_true(NOT has_table_privilege('authenticated','public.devices','DELETE'),'Authenticated cannot delete device tombstones');
SELECT pg_temp.assert_true(NOT has_column_privilege('authenticated','public.devices','session_id','UPDATE'),'Authenticated cannot rewrite session bindings');
SELECT pg_temp.assert_true(NOT has_column_privilege('authenticated','public.devices','revoked_at','UPDATE'),'Authenticated cannot clear revocation tombstones');

SELECT set_config('request.jwt.claims','{"sub":"e1111111-1111-4111-8111-111111111111","role":"authenticated","aal":"aal1"}',true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.assert_true((SELECT count(*)=3 FROM public.devices),'Owner sees own device rows');
SELECT pg_temp.assert_true((SELECT count(*)=0 FROM public.devices WHERE user_id='e2222222-2222-4222-8222-222222222222'),'Foreign device rows stay hidden');
SELECT pg_temp.assert_true(
  (SELECT count(*)=1 AND bool_and(device_fingerprint='device-live') FROM public.devices
   WHERE session_id IS NOT NULL AND revoked_at IS NULL),
  'Live predicate returns only bound, non-revoked rows');
UPDATE public.devices SET last_active_at=now() WHERE user_id=auth.uid();
SELECT pg_temp.assert_true((SELECT count(*)=3 FROM public.devices WHERE last_active_at IS NOT NULL),'Presence update succeeds');
UPDATE public.devices SET push_subscription='{"endpoint":"https://push.example.test"}'::jsonb
  WHERE device_fingerprint='device-live';
SELECT pg_temp.assert_true(
  (SELECT push_subscription->>'endpoint'='https://push.example.test' FROM public.devices WHERE device_fingerprint='device-live'),
  'Push subscription update succeeds');
SELECT pg_temp.rejects(
  $q$UPDATE public.devices SET session_id='a3333333-3333-4333-8333-333333333333' WHERE device_fingerprint='device-live'$q$,
  'permission denied');
SELECT pg_temp.rejects(
  $q$UPDATE public.devices SET revoked_at=NULL WHERE device_fingerprint='device-revoked'$q$,
  'permission denied');
SELECT pg_temp.rejects('DELETE FROM public.devices WHERE user_id=auth.uid()','permission denied');
RESET ROLE;

-- Service-role/server paths still write bindings and tombstones.
UPDATE public.devices SET session_id='a4444444-4444-4444-8444-444444444444', revoked_at=now()
  WHERE device_fingerprint='device-legacy';
SELECT pg_temp.assert_true(
  (SELECT session_id='a4444444-4444-4444-8444-444444444444' AND revoked_at IS NOT NULL
   FROM public.devices WHERE device_fingerprint='device-legacy'),
  'Server role writes session bindings and tombstones');
SELECT 'Device session binding checks passed' AS result;
ROLLBACK;
