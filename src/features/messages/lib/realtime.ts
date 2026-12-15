import type { RealtimeBinding } from "../../../lib/realtime.ts";
import { detailKey, messageKey } from "../types.ts";

export const CHAT_REALTIME_REFRESH_DELAY_MS = 100;

export function chatRealtimeInvalidationKeys(userId: string, chatId: string) {
  return [
    messageKey(userId, chatId),
    detailKey(userId, chatId),
    ["chats", userId],
    ["pinned", userId, chatId],
    ["shared-media", userId, chatId],
    ["reply-draft", userId, chatId],
    ["group-invite", userId, chatId],
    ["group-join-requests", userId, chatId],
  ] as const;
}

export function chatRealtimeBindings(options: {
  userId: string;
  chatId: string;
  onRefresh: () => void;
  onVisibleRefresh: (payload: unknown) => void;
}): RealtimeBinding[] {
  const { userId, chatId, onRefresh, onVisibleRefresh } = options;
  const chatsFilter = {
    event: "UPDATE",
    schema: "public",
    table: "chats",
    filter: `id=eq.${chatId}`,
  };
  return [
    {
      filter: { event: "*", schema: "public", table: "messages", filter: `chat_id=eq.${chatId}` },
      handler: () => onRefresh(),
    },
    {
      filter: { event: "*", schema: "public", table: "message_receipts" },
      handler: (payload) => onVisibleRefresh(payload),
    },
    {
      filter: { event: "*", schema: "public", table: "message_reactions" },
      handler: (payload) => onVisibleRefresh(payload),
    },
    {
      filter: {
        event: "*",
        schema: "public",
        table: "chat_members",
        filter: `chat_id=eq.${chatId}`,
      },
      handler: () => onRefresh(),
    },
    {
      filter: chatsFilter,
      handler: () => onRefresh(),
    },
    {
      filter: {
        event: "*",
        schema: "public",
        table: "chat_requests",
        filter: `chat_id=eq.${chatId}`,
      },
      handler: () => onRefresh(),
    },
    {
      filter: {
        event: "INSERT",
        schema: "public",
        table: "message_deletions",
        filter: `user_id=eq.${userId}`,
      },
      handler: () => onRefresh(),
    },
    {
      filter: {
        event: "*",
        schema: "public",
        table: "group_join_requests",
        filter: `chat_id=eq.${chatId}`,
      },
      handler: () => onRefresh(),
    },
    {
      filter: {
        event: "*",
        schema: "public",
        table: "chat_invite_links",
        filter: `chat_id=eq.${chatId}`,
      },
      handler: () => onRefresh(),
    },
  ];
}

export function messageIdFromRealtimePayload(payload: unknown): string | undefined {
  if (!payload || typeof payload !== "object") return undefined;
  const record = payload as { new?: unknown; old?: unknown };
  const candidate =
    record.new &&
    typeof record.new === "object" &&
    "message_id" in record.new &&
    (record.new as { message_id?: unknown }).message_id
      ? record.new
      : record.old;
  if (!candidate || typeof candidate !== "object" || !("message_id" in candidate)) {
    return undefined;
  }
  const messageId = (candidate as { message_id?: unknown }).message_id;
  return typeof messageId === "string" && messageId.length > 0 ? messageId : undefined;
}

export function hasLoadedMessage(pages: unknown, messageId: string | undefined): boolean {
  if (!messageId || !pages || typeof pages !== "object" || !("pages" in pages)) return false;
  const list = (pages as { pages?: unknown }).pages;
  if (!Array.isArray(list)) return false;
  return list.some((page) => {
    if (!page || typeof page !== "object" || !("rows" in page)) return false;
    const rows = (page as { rows?: unknown }).rows;
    return (
      Array.isArray(rows) &&
      rows.some(
        (message) =>
          Boolean(message) &&
          typeof message === "object" &&
          (message as { id?: unknown }).id === messageId,
      )
    );
  });
}

export interface ChatRealtimeCache {
  getQueryData(queryKey: readonly unknown[]): unknown;
}

export interface ChatRealtimeInvalidator {
  refresh: () => void;
  refreshVisible: (payload: unknown) => void;
  /** Re-enables a previously disposed invalidator for a StrictMode remount. */
  activate: () => void;
  dispose: () => void;
}

export function createChatRealtimeInvalidator(options: {
  userId: string;
  chatId: string;
  cache: ChatRealtimeCache;
  invalidate: (queryKey: readonly unknown[]) => void;
  schedule?: (fn: () => void, ms: number) => unknown;
  cancel?: (timer: unknown) => void;
}): ChatRealtimeInvalidator {
  const schedule =
    options.schedule ?? ((fn: () => void, ms: number) => setTimeout(fn, ms) as unknown);
  const cancel =
    options.cancel ?? ((timer: unknown) => clearTimeout(timer as ReturnType<typeof setTimeout>));
  let timer: unknown = null;
  let active = true;

  const refresh = () => {
    if (!active) return;
    if (timer !== null) cancel(timer);
    timer = schedule(() => {
      timer = null;
      if (!active) return;
      for (const key of chatRealtimeInvalidationKeys(options.userId, options.chatId)) {
        options.invalidate(key);
      }
    }, CHAT_REALTIME_REFRESH_DELAY_MS);
  };

  const refreshVisible = (payload: unknown) => {
    const messageId = messageIdFromRealtimePayload(payload);
    const loaded =
      messageId !== undefined &&
      hasLoadedMessage(
        options.cache.getQueryData(messageKey(options.userId, options.chatId)),
        messageId,
      );
    if (messageId !== undefined && !loaded) return;
    refresh();
  };

  return {
    refresh,
    refreshVisible,
    activate: () => {
      active = true;
    },
    dispose: () => {
      active = false;
      if (timer !== null) {
        cancel(timer);
        timer = null;
      }
    },
  };
}
