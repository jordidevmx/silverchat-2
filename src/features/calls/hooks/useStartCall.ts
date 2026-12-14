// Outgoing call start (9.2): permissions FIRST (L6), then start_call RPC,
// then resolve the peer and enter the outgoing-ringing phase.
import { useMutation } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth-provider";
import { supabase } from "@/lib/supabase";
import {
  enterJoinedGroupCall,
  fetchActiveCallInChat,
  joinActiveGroupCall,
} from "../lib/activeGroupCall";
import { canStartCallInPhase } from "../lib/callPresentation";
import { CallStartError } from "../lib/callStartError";
import { GROUP_RING_ALL_LIMIT } from "../lib/groupCall";
import { invokeStartCall } from "../lib/startCallRpc";
import { checkStartMedia } from "../lib/startMedia";
import { enterOutgoingCall, useCallStore } from "../stores/callStore";
import type { CallParticipant, CallType } from "../types";

export { CallStartError } from "../lib/callStartError";

function isBusyError(message: string): boolean {
  // Covers all three start_call rejections: caller busy ("You are already in
  // a call"), chat busy ("A call is already in progress in this chat") and
  // recipient busy ("The recipient is already in a call"), which embeds the
  // same suffix.
  return message.includes("already in a call") || message.includes("already in progress");
}

// Linting/typing note: the start_call union is absent from the generated
// types until `pnpm db:types` runs; invokeStartCall (lib/startCallRpc)
// owns the receiver-safe invocation, which was audited as AUD-006.

interface StartCallInput {
  chatId: string;
  type: CallType;
  /** Group calls above 20 members pass the selected invitees. */
  memberIds?: string[];
  /** Input that worked during recovery; the pre-check probes it first. */
  deviceId?: string;
  /** A completed consent repair: the resume probes instead of re-consenting. */
  consented?: boolean;
}

async function resolveParticipant(chatId: string, userId: string): Promise<CallParticipant> {
  const { data: chatRow } = await supabase
    .from("chats")
    .select("direct_pair_key")
    .eq("id", chatId)
    .single();
  // Direct chats carry an "id1::id2" pair key; a self chat has no peer.
  const otherId = chatRow?.direct_pair_key?.split("::").find((id) => id !== userId) ?? userId;
  const { data: other } = await supabase
    .rpc("read_profiles_visible", { p_ids: [otherId] })
    .select("id, username, display_name, avatar_url, last_seen_at")
    .eq("id", otherId)
    .maybeSingle();
  return other?.id
    ? {
        id: other.id,
        username: other.username,
        display_name: other.display_name,
        avatar_url: other.avatar_url,
        last_seen_at: other.last_seen_at,
      }
    : { id: otherId, display_name: `User ${otherId.replace(/-/g, "").slice(0, 8)}` };
}

async function startCall(input: StartCallInput, userId: string): Promise<void> {
  // Guard before requesting getUserMedia so clicking a call button while a call
  // is minimized never interrupts the active LiveKit microphone track.
  if (!canStartCallInPhase(useCallStore.getState().phase)) {
    throw new CallStartError("busy");
  }
  // Resolve the chat first: a large group cannot ring everyone, and the
  // server would reject the call without an explicit selection.
  const { data: chatRow } = await supabase
    .from("chats")
    .select("type, name, avatar_url, direct_pair_key")
    .eq("id", input.chatId)
    .single();

  if (chatRow?.type === "group") {
    // A group can only have one active call. Pressing the call button while it
    // runs means "join", not "start another": the old flow created a doomed
    // second call instead of letting a member who left come back.
    const active = await fetchActiveCallInChat(input.chatId);
    if (active) {
      const media = await checkStartMedia(
        { type: "voice", deviceId: input.deviceId },
        {},
        { consented: input.consented },
      );
      if (!media.ok) {
        throw new CallStartError(
          media.consent ? "media-consent" : "media",
          undefined,
          media.diagnosis,
          media.device,
        );
      }
      const joined = await joinActiveGroupCall(active.id);
      if (!joined.ok) throw new CallStartError(joined.full ? "busy" : "error");
      enterJoinedGroupCall({
        id: active.id,
        chatId: input.chatId,
        type: active.type,
        title: chatRow.name ?? "",
        userId,
        avatarUrl: chatRow.avatar_url ?? null,
      });
      return;
    }

    if (!input.memberIds?.length) {
      const { count } = await supabase
        .from("chat_members")
        .select("user_id", { count: "exact", head: true })
        .eq("chat_id", input.chatId);
      if ((count ?? 0) > GROUP_RING_ALL_LIMIT) throw new CallStartError("selection-required");
    }
  }

  const media = await checkStartMedia(
    { type: input.type, deviceId: input.deviceId },
    {},
    { consented: input.consented },
  );
  if (!media.ok) {
    throw new CallStartError(
      media.consent ? "media-consent" : "media",
      undefined,
      media.diagnosis,
      media.device,
    );
  }

  const { data: callId, error } = await invokeStartCall(supabase, {
    p_chat_id: input.chatId,
    p_type: input.type,
    p_user_ids: input.memberIds ?? null,
  });
  if (error) {
    const kind = /available to call/i.test(error.message)
      ? "unavailable"
      : isBusyError(error.message)
        ? "busy"
        : "error";
    throw new CallStartError(kind, error);
  }

  const { data: call, error: callError } = await supabase
    .from("calls")
    .select("id, chat_id, type, livekit_room_name, initiator_id, status, decline_reason")
    .eq("id", callId as string)
    .single();
  if (callError || !call) throw new CallStartError("error", callError);

  const other = await resolveParticipant(call.chat_id, userId);
  const scope = (chatRow?.type ?? "direct") as "direct" | "group" | "self";
  const title = scope === "group" ? (chatRow?.name ?? "") : (other.display_name ?? "");
  if (call.decline_reason === "busy") {
    if (useCallStore.getState().phase === "idle") useCallStore.setState({ busyPeer: other });
    return;
  }
  enterOutgoingCall(
    {
      id: call.id,
      chatId: call.chat_id,
      type: call.type,
      scope,
      title,
      avatarUrl: chatRow?.avatar_url ?? null,
      roomName: call.livekit_room_name,
      initiatorId: call.initiator_id,
    },
    other,
    userId,
  );
}

export function useStartCall() {
  const { user, mfaRequired } = useAuth();
  return useMutation({
    mutationFn: (input: StartCallInput) => {
      const userId = user?.id;
      if (!userId || mfaRequired) throw new CallStartError("error");
      return startCall(input, userId);
    },
  });
}
