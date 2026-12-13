import { supabase } from "@/lib/supabase";

/**
 * Catch-up check for a missed device revocation event. Realtime delivery is
 * best-effort; the row is the source of truth when a tab wakes up or a channel
 * reconnects.
 */
export async function isDeviceRevoked(userId: string, fingerprint: string): Promise<boolean> {
  const { data, error } = await supabase
    .from("devices")
    .select("revoked_at")
    .eq("user_id", userId)
    .eq("device_fingerprint", fingerprint)
    .maybeSingle();
  if (error) throw error;
  return Boolean(data?.revoked_at);
}
