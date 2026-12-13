-- Bind device registry rows to the auth session that reported them so the app
-- can hide and revoke sessions GoTrue cannot enumerate. Only the service role
-- writes session_id/revoked_at: authenticated keeps SELECT plus its existing
-- device_name/type/user_agent/last_active_at/push_subscription column grants.
ALTER TABLE public.devices
  ADD COLUMN IF NOT EXISTS session_id uuid,
  ADD COLUMN IF NOT EXISTS revoked_at timestamptz;

-- Live-row listing and per-session revocation lookups only touch bound rows.
CREATE INDEX IF NOT EXISTS idx_devices_live
  ON public.devices(user_id, last_active_at DESC)
  WHERE revoked_at IS NULL AND session_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_devices_session
  ON public.devices(user_id, session_id)
  WHERE session_id IS NOT NULL;

-- A revoked device must not erase its own tombstone to regain refresh access.
REVOKE DELETE ON public.devices FROM authenticated;
DROP POLICY IF EXISTS "devices_delete_own" ON public.devices;
