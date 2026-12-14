// Active-call lookup for the group chat surface. Provider calls stay here so
// the banner component never imports the Supabase client.

import { supabase } from "@/lib/supabase";
import { useCallStore } from "../stores/callStore.ts";
import type { CallType } from "../types.ts";
import { invokeCallRpc, invokeJoinCall } from "./callRpc.ts";

/** Enter an answered group call after a successful join. Shared by the chat
 * banner and the pending-call recovery path so both write identical state. */
export function enterJoinedGroupCall(input: {
  id: string;
  chatId: string;
  type: CallType;
  title: string;
  userId: string | null;
  avatarUrl?: string | null;
}): void {
  useCallStore.setState({
    phase: "answered",
    selfId: input.userId,
    answeredAt: new Date().toISOString(),
    isCameraEnabled: false,
    // The truth is only known after the room publishes; the store must not
    // claim the mic is on before then.
    isMicEnabled: false,
    pendingCall: null,
    call: {
      id: input.id,
      chatId: input.chatId,
      type: input.type,
      scope: "group",
      title: input.title,
      avatarUrl: input.avatarUrl ?? null,
      roomName: "",
      initiatorId: null,
    },
  });
}

export interface ActiveChatCall {
  id: string;
  type: CallType;
  status: string;
  joinedCount: number;
}

interface ActiveCallRow {
  id: string;
  type: CallType;
  status: string;
  joined_count: number;
}

export async function fetchActiveCallInChat(chatId: string): Promise<ActiveChatCall | null> {
  const { data, error } = await invokeCallRpc<ActiveCallRow[]>(supabase, "active_call_in_chat", {
    p_chat_id: chatId,
  });
  if (error) return null;
  const row = data?.[0];
  if (!row) return null;
  return {
    id: row.id,
    type: row.type,
    status: row.status,
    joinedCount: row.joined_count,
  };
}

/** Late join from the chat banner. Returns whether the room was full so the
 * banner can say so instead of treating it as a network failure. */
export async function joinActiveGroupCall(
  callId: string,
): Promise<{ ok: true } | { ok: false; full: boolean }> {
  const { error } = await invokeJoinCall(supabase, callId);
  if (!error) return { ok: true };
  return { ok: false, full: /full/i.test(error.message) };
}

/** Realtime hint for the group chat: the call row changes on start, first
 * join and end. The joined count is advisory (the server enforces the cap). */
export function subscribeToActiveCall(chatId: string, onChange: () => void): () => void {
  const channel = supabase
    .channel(`active-call:${chatId}`)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "calls", filter: `chat_id=eq.${chatId}` },
      () => onChange(),
    )
    .on("postgres_changes", { event: "*", schema: "public", table: "call_participants" }, () =>
      onChange(),
    )
    .subscribe((status) => {
      if (status === "SUBSCRIBED") onChange();
    });
  return () => {
    void supabase.removeChannel(channel);
  };
}
