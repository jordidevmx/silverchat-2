import assert from "node:assert/strict";
import test from "node:test";
import {
  CHAT_REALTIME_REFRESH_DELAY_MS,
  chatRealtimeBindings,
  chatRealtimeInvalidationKeys,
  createChatRealtimeInvalidator,
  hasLoadedMessage,
  messageIdFromRealtimePayload,
} from "../src/features/messages/lib/realtime.ts";

const userId = "user-1";
const chatId = "chat-1";

test("the in-chat channel invalidates the same eight query keys", () => {
  assert.deepEqual(chatRealtimeInvalidationKeys(userId, chatId), [
    ["messages", userId, chatId],
    ["chat-detail", userId, chatId],
    ["chats", userId],
    ["pinned", userId, chatId],
    ["shared-media", userId, chatId],
    ["reply-draft", userId, chatId],
    ["group-invite", userId, chatId],
    ["group-join-requests", userId, chatId],
  ]);
});

test("the in-chat channel binds all nine filters in order", () => {
  let refreshes = 0;
  const visible: unknown[] = [];
  const bindings = chatRealtimeBindings({
    userId,
    chatId,
    onRefresh: () => {
      refreshes += 1;
    },
    onVisibleRefresh: (payload) => {
      visible.push(payload);
    },
  });

  assert.deepEqual(
    bindings.map((binding) => binding.filter),
    [
      { event: "*", schema: "public", table: "messages", filter: `chat_id=eq.${chatId}` },
      { event: "*", schema: "public", table: "message_receipts" },
      { event: "*", schema: "public", table: "message_reactions" },
      { event: "*", schema: "public", table: "chat_members", filter: `chat_id=eq.${chatId}` },
      { event: "UPDATE", schema: "public", table: "chats", filter: `id=eq.${chatId}` },
      { event: "*", schema: "public", table: "chat_requests", filter: `chat_id=eq.${chatId}` },
      {
        event: "INSERT",
        schema: "public",
        table: "message_deletions",
        filter: `user_id=eq.${userId}`,
      },
      {
        event: "*",
        schema: "public",
        table: "group_join_requests",
        filter: `chat_id=eq.${chatId}`,
      },
      {
        event: "*",
        schema: "public",
        table: "chat_invite_links",
        filter: `chat_id=eq.${chatId}`,
      },
    ],
  );
  for (const [index, binding] of bindings.entries()) {
    binding.handler({ eventType: "INSERT", new: { id: `${index}` } });
  }
  assert.equal(refreshes, 7);
  assert.equal(visible.length, 2);
});

test("a receipt or reaction message id is read from the new row first, then the old row", () => {
  assert.equal(messageIdFromRealtimePayload({ new: { message_id: "m1" }, old: {} }), "m1");
  assert.equal(
    messageIdFromRealtimePayload({ new: { message_id: null }, old: { message_id: "m2" } }),
    "m2",
  );
  assert.equal(messageIdFromRealtimePayload({ new: { id: "x" } }), undefined);
  assert.equal(messageIdFromRealtimePayload(null), undefined);
  assert.equal(messageIdFromRealtimePayload("nope"), undefined);
});

test("a loaded message is detected across pages", () => {
  const pages = {
    pages: [{ rows: [{ id: "m1" }] }, { rows: [{ id: "m2" }, { id: "m3" }] }],
  };
  assert.equal(hasLoadedMessage(pages, "m2"), true);
  assert.equal(hasLoadedMessage(pages, "m9"), false);
  assert.equal(hasLoadedMessage(pages, undefined), false);
  assert.equal(hasLoadedMessage(undefined, "m1"), false);
});

test("the invalidator coalesces bursts for 100 ms", () => {
  const scheduled: Array<{ fn: () => void; ms: number; id: number }> = [];
  const cancelled: number[] = [];
  const invalidated: unknown[] = [];
  let nextId = 1;
  const invalidator = createChatRealtimeInvalidator({
    userId,
    chatId,
    cache: { getQueryData: () => undefined },
    invalidate: (queryKey) => invalidated.push(queryKey),
    schedule: (fn, ms) => {
      const entry = { fn, ms, id: nextId++ };
      scheduled.push(entry);
      return entry.id;
    },
    cancel: (timer) => cancelled.push(timer as number),
  });

  invalidator.refresh();
  invalidator.refresh();
  invalidator.refresh();
  assert.equal(scheduled.length, 3);
  assert.equal(cancelled.length, 2);
  assert.equal(scheduled[0]?.ms, CHAT_REALTIME_REFRESH_DELAY_MS);
  assert.equal(CHAT_REALTIME_REFRESH_DELAY_MS, 100);
  assert.equal(invalidated.length, 0);

  scheduled.at(-1)?.fn();
  assert.deepEqual(invalidated, chatRealtimeInvalidationKeys(userId, chatId));

  invalidator.refresh();
  const pending = scheduled.at(-1);
  if (!pending) throw new Error("expected a pending refresh");
  invalidator.dispose();
  assert.equal(cancelled.includes(pending.id), true);
  pending.fn();
  assert.equal(invalidated.length, 8);
});

test("receipt and reaction events refresh when the message is loaded or has no id", () => {
  const scheduled: Array<() => void> = [];
  const invalidated: unknown[] = [];
  let pages: unknown = { pages: [{ rows: [{ id: "m1" }] }] };
  const invalidator = createChatRealtimeInvalidator({
    userId,
    chatId,
    cache: { getQueryData: () => pages },
    invalidate: (queryKey) => invalidated.push(queryKey),
    schedule: (fn) => {
      scheduled.push(fn);
      return scheduled.length;
    },
    cancel: () => undefined,
  });

  invalidator.refreshVisible({ new: { message_id: "m1" } });
  assert.equal(scheduled.length, 1);
  scheduled.at(-1)?.();
  assert.equal(invalidated.length, 8);

  invalidator.refreshVisible({ new: { message_id: "m2" } });
  assert.equal(scheduled.length, 1);

  pages = undefined;
  invalidator.refreshVisible({ new: { message_id: "m1" } });
  assert.equal(scheduled.length, 1);

  invalidator.refreshVisible({ new: {} });
  assert.equal(scheduled.length, 2);
  invalidator.dispose();
});

test("an invalidator reactivated after dispose keeps refreshing (StrictMode remount)", () => {
  const scheduled: Array<() => void> = [];
  const invalidated: unknown[] = [];
  let nextId = 1;
  const invalidator = createChatRealtimeInvalidator({
    userId,
    chatId,
    cache: { getQueryData: () => undefined },
    invalidate: (queryKey) => invalidated.push(queryKey),
    schedule: (fn) => {
      scheduled.push(fn);
      return nextId++;
    },
    cancel: () => undefined,
  });

  invalidator.activate();
  invalidator.dispose();
  invalidator.activate();
  invalidator.refresh();
  assert.equal(scheduled.length, 1);
  scheduled.at(-1)?.();
  assert.equal(invalidated.length, 8);
  invalidator.dispose();
});
