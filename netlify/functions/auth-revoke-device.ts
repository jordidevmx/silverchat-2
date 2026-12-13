import { z } from "zod";
import { guard, json } from "./_lib/cors.ts";
import { adminClient, assurance, authenticated, claim } from "./_lib/supabase-admin.ts";

const schema = z.object({ device_id: z.uuid() });

export default async function handler(req: Request): Promise<Response> {
  const denied = guard(req);
  if (denied) return denied;
  try {
    const auth = await authenticated(req);
    if (!auth) return json({ error: "no_session" }, 401);
    const parsed = schema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return json({ error: "invalid_request" }, 400);
    if (
      auth.user.factors?.some((factor) => factor.status === "verified") &&
      assurance(auth.token) !== "aal2"
    )
      return json({ error: "mfa_required" }, 403);
    const current = claim(auth.token, "session_id");
    const currentSession = typeof current === "string" && current ? current : null;
    // GoTrue exposes no per-session revoke API, so the registry row is the
    // tombstone the refresh path enforces. Only the row id crosses the wire.
    const admin = adminClient();
    const found = await admin
      .from("devices")
      .select("id, session_id, revoked_at")
      .eq("id", parsed.data.device_id)
      .eq("user_id", auth.user.id)
      .limit(1);
    if (found.error) return json({ error: "revoke_unavailable" }, 503);
    const row = found.data?.[0];
    if (!row?.session_id) return json({ error: "device_not_found" }, 404);
    if (row.session_id === currentSession) return json({ error: "current_device" }, 409);
    // Tombstone every row bound to that session; a device may have reported
    // more than one fingerprint under the same auth session. Re-running this
    // for an already-revoked row is harmless and also covers live duplicates.
    const updated = await admin
      .from("devices")
      .update({ revoked_at: new Date().toISOString(), push_subscription: null })
      .eq("user_id", auth.user.id)
      .eq("session_id", row.session_id)
      .select("id");
    if (updated.error) return json({ error: "revoke_unavailable" }, 503);
    // The row was rebound to a newer session between the lookup and the update.
    if (!updated.data?.length) return json({ error: "device_not_found" }, 404);
    return json({ ok: true }, 200);
  } catch {
    return json({ error: "revoke_unavailable" }, 503);
  }
}
