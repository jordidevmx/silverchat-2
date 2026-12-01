// TASK-014 (Prompt #13 adapted) — Web Push fan-out Edge Function.
// Deployed with `--no-verify-jwt` (`supabase/config.toml`) and authenticated
// strictly via constant-time comparison against the dedicated
// `PUSH_WEBHOOK_SECRET` (called by pg_net triggers using the Vault-stored
// `push_webhook_secret`).
// Secrets (set via `supabase secrets set`): PUSH_WEBHOOK_SECRET,
// VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, optional VAPID_SUBJECT (defaults to
// mailto:noreply@silverchat.app).
// SUPABASE_URL and SUPABASE_SECRET_KEYS are auto-provided by Supabase.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import * as webpush from "npm:web-push@4.0.0";
import { defaultKey } from "../_shared/keys.ts";
import {
  type DevicePushRow,
  deliverPushToDevices,
  isAuthorizedWebhook,
  parsePushRequest,
} from "./logic.ts";

const json = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method !== "POST") {
    return json({ error: "method not allowed" }, 405);
  }

  const webhookSecret = Deno.env.get("PUSH_WEBHOOK_SECRET") ?? "";
  if (!isAuthorizedWebhook(req.headers.get("Authorization"), webhookSecret)) {
    return json({ error: "unauthorized" }, 401);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const vapidPublicKey = Deno.env.get("VAPID_PUBLIC_KEY");
  const vapidPrivateKey = Deno.env.get("VAPID_PRIVATE_KEY");
  const vapidSubject = Deno.env.get("VAPID_SUBJECT") || "mailto:noreply@silverchat.app";
  const secretKey = defaultKey(Deno.env.get("SUPABASE_SECRET_KEYS"));
  if (!supabaseUrl || !secretKey || !vapidPublicKey || !vapidPrivateKey) {
    return json({ error: "server_misconfigured" }, 503);
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json({ error: "invalid_json" }, 400);
  }

  const parsed = parsePushRequest(body);
  if (!parsed.ok) {
    return json({ error: parsed.error }, 400);
  }

  try {
    webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);

    const supabase = createClient(supabaseUrl, secretKey);
    const { data: devices, error: queryError } = await supabase
      .from("devices")
      .select("id, push_subscription")
      .eq("user_id", parsed.payload.user_id)
      .not("push_subscription", "is", null);

    if (queryError) {
      console.error("[send-push] devices query error", queryError.message);
      return json({ error: "devices_query_failed" }, 500);
    }

    const deviceRows = (devices ?? []) as DevicePushRow[];
    if (!deviceRows.length) {
      return json({ sent: 0, removed: 0, failed: 0 }, 200);
    }

    const result = await deliverPushToDevices(
      deviceRows,
      parsed.payload,
      async (subscription, serializedBody) => {
        await webpush.sendNotification(subscription, serializedBody);
      },
    );

    if (result.expiredDeviceIds.length) {
      await supabase
        .from("devices")
        .update({ push_subscription: null })
        .in("id", result.expiredDeviceIds);
    }

    return json(
      {
        sent: result.sent,
        removed: result.expiredDeviceIds.length,
        failed: result.failed,
      },
      200,
    );
  } catch (error) {
    console.error("[send-push] unexpected error", error);
    return json({ error: "internal" }, 500);
  }
});
