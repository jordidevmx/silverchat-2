// Prompt #12 — LiveKit token Edge Function.
// Validates authentication, call activity/recency and chat membership with
// the secret key (RLS on calls may block the callee's cross-user read of
// the caller's row), then mints a short-lived LiveKit access token.
// Secrets (set via `supabase secrets set`): LIVEKIT_API_KEY, LIVEKIT_API_SECRET, LIVEKIT_URL.
// SUPABASE_URL, SUPABASE_PUBLISHABLE_KEYS and SUPABASE_SECRET_KEYS are auto-provided.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { AccessToken } from "https://esm.sh/livekit-server-sdk@2";
import { defaultKey } from "../_shared/keys.ts";
import { type CallScope, decideToken, type ParticipantState } from "./logic.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const publishableKey = defaultKey(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS"));
    const secretKey = defaultKey(Deno.env.get("SUPABASE_SECRET_KEYS"));
    if (!supabaseUrl || !publishableKey || !secretKey) {
      return json({ error: "server_misconfigured" }, 500);
    }

    const supabase = createClient(supabaseUrl, publishableKey, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user) return json({ error: "unauthorized" }, 401);

    // MFA parity with table RLS (AUD-002): the service-role reads below
    // bypass row policies, so the same public.auth_mfa_satisfied() rule the
    // 0004 mfa_assurance_required policy enforces (AAL2 session, or no
    // verified factor enrolled) is checked here with the caller's own JWT.
    const { data: mfaSatisfied, error: mfaError } = await supabase.rpc("auth_mfa_satisfied");
    if (mfaError || !mfaSatisfied) return json({ error: "mfa required" }, 403);

    const { call_id: callId } = await req.json();
    if (!callId || typeof callId !== "string") {
      return json({ error: "call_id required" }, 400);
    }

    // Validate the call with the secret key: an atomic check callee RLS
    // cannot fully perform. The participant row is the source of truth and
    // decides ring, late join, reconnection and the 8-person cap.
    const admin = createClient(supabaseUrl, secretKey);

    const { data: call, error: callError } = await admin
      .from("calls")
      .select(
        "id, chat_id, livekit_room_name, status, started_at, chat:chats!calls_chat_id_fkey(type)",
      )
      .eq("id", callId)
      .single();

    if (callError || !call) return json({ error: "call not found" }, 404);

    const { data: member } = await admin
      .from("chat_members")
      .select("chat_id")
      .eq("chat_id", call.chat_id)
      .eq("user_id", user.id)
      .maybeSingle();

    const { data: participant } = await admin
      .from("call_participants")
      .select("state")
      .eq("call_id", callId)
      .eq("user_id", user.id)
      .maybeSingle();

    const { count: joinedCount } = await admin
      .from("call_participants")
      .select("call_id", { count: "exact", head: true })
      .eq("call_id", callId)
      .eq("state", "joined");

    const chatType = (call.chat as { type?: CallScope } | null)?.type ?? "direct";
    const verdict = decideToken({
      callStatus: call.status,
      callScope: chatType,
      participantState: (participant?.state as ParticipantState | undefined) ?? null,
      joinedCount: joinedCount ?? 0,
      isChatMember: Boolean(member),
    });
    if (!verdict.ok) return json({ error: verdict.error }, verdict.status);

    const livekitKey = Deno.env.get("LIVEKIT_API_KEY");
    const livekitSecret = Deno.env.get("LIVEKIT_API_SECRET");
    if (!livekitKey || !livekitSecret) return json({ error: "server_misconfigured" }, 500);

    const accessToken = new AccessToken(livekitKey, livekitSecret, {
      identity: user.id,
      ttl: verdict.ttl,
    });
    accessToken.addGrant({
      roomJoin: true,
      room: call.livekit_room_name,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
    });

    return json(
      {
        token: await accessToken.toJwt(),
        url: Deno.env.get("LIVEKIT_URL"),
        room: call.livekit_room_name,
      },
      200,
    );
  } catch (error) {
    console.error("[livekit-token]", error);
    return json({ error: "internal" }, 500);
  }
});
