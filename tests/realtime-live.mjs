// Live two-account Realtime probe against Staging. Run with:
//   node tests/realtime-live.mjs
// It creates disposable users/fixtures and removes them in finally.
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { createStagingTestUser, resolveAuthorizedStagingConfig } from "./lib/staging-live.mjs";

const config = resolveAuthorizedStagingConfig(process.cwd());
const admin = createClient(config.url, config.secretKey, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});
const registeredUserIds = [];
const chatId = crypto.randomUUID();
const userIds = [];

function expectEvent(client, { label, bindings, action, predicate = () => true }) {
  return new Promise((resolve, reject) => {
    const channel = client.channel(`live:${label}:${crypto.randomUUID()}`);
    let done = false;
    const finish = (fn, value) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      void client.removeChannel(channel);
      fn(value);
    };
    const timer = setTimeout(
      () => finish(reject, new Error(`${label}: no event after 10s`)),
      10_000,
    );
    for (const binding of bindings) {
      channel.on("postgres_changes", binding.filter, (payload) => {
        if (predicate(payload)) finish(resolve, payload);
      });
    }
    channel.subscribe((status, error) => {
      if (status === "SUBSCRIBED") {
        Promise.resolve()
          .then(action)
          .catch((cause) => finish(reject, cause));
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        finish(reject, error ?? new Error(`${label}: ${status}`));
      }
    });
  });
}

// The exact binding set of `useRealtimeMessages`. A single table missing from
// the `supabase_realtime` publication makes the whole channel join and deliver
// nothing, so this probe must open all of them at once.
function chatViewBindings(userId, chatId) {
  return [
    {
      filter: { event: "*", schema: "public", table: "messages", filter: `chat_id=eq.${chatId}` },
    },
    { filter: { event: "*", schema: "public", table: "message_receipts" } },
    { filter: { event: "*", schema: "public", table: "message_reactions" } },
    {
      filter: {
        event: "*",
        schema: "public",
        table: "chat_members",
        filter: `chat_id=eq.${chatId}`,
      },
    },
    {
      filter: { event: "UPDATE", schema: "public", table: "chats", filter: `id=eq.${chatId}` },
    },
    {
      filter: {
        event: "*",
        schema: "public",
        table: "chat_requests",
        filter: `chat_id=eq.${chatId}`,
      },
    },
    {
      filter: {
        event: "INSERT",
        schema: "public",
        table: "message_deletions",
        filter: `user_id=eq.${userId}`,
      },
    },
    {
      filter: {
        event: "*",
        schema: "public",
        table: "group_join_requests",
        filter: `chat_id=eq.${chatId}`,
      },
    },
    {
      filter: {
        event: "*",
        schema: "public",
        table: "chat_invite_links",
        filter: `chat_id=eq.${chatId}`,
      },
    },
  ];
}

// Every table any client module binds, opened in one channel: the union the
// publication has to cover so no channel can go silently dead.
function allClientBindings(userId, chatId) {
  return [
    ...chatViewBindings(userId, chatId),
    {
      filter: {
        event: "*",
        schema: "public",
        table: "devices",
        filter: `user_id=eq.${userId}`,
      },
    },
    {
      filter: {
        event: "*",
        schema: "public",
        table: "user_events",
        filter: `user_id=eq.${userId}`,
      },
    },
    { filter: { event: "INSERT", schema: "public", table: "stories" } },
    { filter: { event: "INSERT", schema: "public", table: "channel_feed_events" } },
    { filter: { event: "INSERT", schema: "public", table: "channel_events" } },
    { filter: { event: "INSERT", schema: "public", table: "calls" } },
    { filter: { event: "*", schema: "public", table: "communities" } },
    { filter: { event: "*", schema: "public", table: "community_members" } },
    {
      filter: {
        event: "*",
        schema: "public",
        table: "user_blocks",
        filter: `blocked_id=eq.${userId}`,
      },
    },
    { filter: { event: "*", schema: "public", table: "call_participants" } },
  ];
}

async function main() {
  const alice = await createStagingTestUser({
    url: config.url,
    publishableKey: config.publishableKey,
    admin,
    prefix: "realtime",
    tag: "alice",
    registeredUserIds,
    createClientFn: createClient,
  });
  const bob = await createStagingTestUser({
    url: config.url,
    publishableKey: config.publishableKey,
    admin,
    prefix: "realtime",
    tag: "bob",
    registeredUserIds,
    createClientFn: createClient,
  });
  userIds.push(alice.user.id, bob.user.id);

  for (const account of [alice, bob]) {
    account.client.realtime.accessToken = async () => account.token;
    await account.client.realtime.setAuth(account.token);
  }

  const chat = await admin.from("chats").insert({
    id: chatId,
    type: "direct",
    status: "active",
    direct_pair_key: [alice.user.id, bob.user.id].sort().join("::"),
    created_by: alice.user.id,
  });
  assert.ifError(chat.error);
  const members = await admin.from("chat_members").insert([
    { chat_id: chatId, user_id: alice.user.id, role: "member" },
    { chat_id: chatId, user_id: bob.user.id, role: "member" },
  ]);
  assert.ifError(members.error);

  console.log("probe messages...");
  await expectEvent(alice.client, {
    label: "messages",
    bindings: [
      {
        filter: {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `chat_id=eq.${chatId}`,
        },
      },
    ],
    action: async () => {
      const result = await admin.from("messages").insert({
        chat_id: chatId,
        sender_id: bob.user.id,
        content: "live probe",
        type: "text",
      });
      assert.ifError(result.error);
    },
    predicate: (payload) => payload.new?.content === "live probe",
  });

  console.log("probe chat_members delete...");
  await expectEvent(alice.client, {
    label: "chat-members",
    bindings: [
      {
        filter: {
          event: "DELETE",
          schema: "public",
          table: "chat_members",
          filter: `chat_id=eq.${chatId}`,
        },
      },
    ],
    action: async () => {
      const result = await admin
        .from("chat_members")
        .delete()
        .eq("chat_id", chatId)
        .eq("user_id", bob.user.id);
      assert.ifError(result.error);
    },
    predicate: (payload) => payload.old?.user_id === bob.user.id,
  });

  const restored = await admin
    .from("chat_members")
    .insert({ chat_id: chatId, user_id: bob.user.id, role: "member" });
  assert.ifError(restored.error);

  console.log("probe user_blocks...");
  await expectEvent(bob.client, {
    label: "user-blocks",
    bindings: [
      {
        filter: {
          event: "INSERT",
          schema: "public",
          table: "user_blocks",
          filter: `blocked_id=eq.${bob.user.id}`,
        },
      },
    ],
    action: async () => {
      const result = await admin
        .from("user_blocks")
        .insert({ blocker_id: alice.user.id, blocked_id: bob.user.id });
      assert.ifError(result.error);
    },
    predicate: (payload) => payload.new?.blocker_id === alice.user.id,
  });

  console.log("probe block removal...");
  await expectEvent(bob.client, {
    label: "block-removed",
    bindings: [
      {
        filter: {
          event: "DELETE",
          schema: "public",
          table: "user_blocks",
          filter: `blocked_id=eq.${bob.user.id}`,
        },
      },
    ],
    action: async () => {
      const result = await admin
        .from("user_blocks")
        .delete()
        .eq("blocker_id", alice.user.id)
        .eq("blocked_id", bob.user.id);
      assert.ifError(result.error);
    },
    predicate: (payload) => payload.old?.blocker_id === alice.user.id,
  });

  console.log("probe stories...");
  const storyId = crypto.randomUUID();
  await expectEvent(alice.client, {
    label: "story-created",
    bindings: [{ filter: { event: "INSERT", schema: "public", table: "stories" } }],
    action: async () => {
      const result = await admin.from("stories").insert({
        id: storyId,
        user_id: bob.user.id,
        media_type: "text",
        text_content: "live story",
      });
      assert.ifError(result.error);
    },
    predicate: (payload) => payload.new?.id === storyId,
  });
  await expectEvent(alice.client, {
    label: "story-deleted",
    bindings: [{ filter: { event: "DELETE", schema: "public", table: "stories" } }],
    action: async () => {
      const result = await admin.from("stories").delete().eq("id", storyId);
      assert.ifError(result.error);
    },
    predicate: (payload) => payload.old?.id === storyId,
  });

  console.log("probe devices revocation...");
  const deviceFingerprint = crypto.randomUUID();
  const device = await admin.from("devices").insert({
    user_id: bob.user.id,
    device_fingerprint: deviceFingerprint,
    device_name: "Live realtime probe",
    device_type: "web",
  });
  assert.ifError(device.error);
  await expectEvent(bob.client, {
    label: "devices",
    bindings: [
      {
        filter: {
          event: "UPDATE",
          schema: "public",
          table: "devices",
          filter: `user_id=eq.${bob.user.id}`,
        },
      },
    ],
    action: async () => {
      const result = await admin
        .from("devices")
        .update({ revoked_at: new Date().toISOString() })
        .eq("user_id", bob.user.id)
        .eq("device_fingerprint", deviceFingerprint);
      assert.ifError(result.error);
    },
    predicate: (payload) => payload.new?.device_fingerprint === deviceFingerprint,
  });

  console.log("probe device revocation event...");
  await expectEvent(bob.client, {
    label: "device-revoked-event",
    bindings: [
      {
        filter: {
          event: "INSERT",
          schema: "public",
          table: "user_events",
          filter: `user_id=eq.${bob.user.id}`,
        },
      },
    ],
    action: async () => {
      const result = await admin
        .from("devices")
        .delete()
        .eq("user_id", bob.user.id)
        .eq("device_fingerprint", deviceFingerprint);
      assert.ifError(result.error);
    },
    predicate: (payload) =>
      payload.new?.kind === "device_revoked" &&
      payload.new?.payload?.device_fingerprint === deviceFingerprint,
  });

  console.log("probe user_events...");
  const eventUserId = alice.user.id;
  await expectEvent(alice.client, {
    label: "user-events",
    bindings: [
      {
        filter: {
          event: "INSERT",
          schema: "public",
          table: "user_events",
          filter: `user_id=eq.${eventUserId}`,
        },
      },
    ],
    action: async () => {
      const result = await admin.from("user_events").insert({
        user_id: eventUserId,
        kind: "live_probe",
        payload: { probe: true },
      });
      assert.ifError(result.error);
    },
    predicate: (payload) => payload.new?.kind === "live_probe",
  });

  console.log("probe channel_events...");
  const eventChannelId = crypto.randomUUID();
  await expectEvent(alice.client, {
    label: "channel-events",
    bindings: [
      {
        filter: { event: "INSERT", schema: "public", table: "channel_events" },
      },
    ],
    action: async () => {
      const result = await admin
        .from("channel_events")
        .insert({ channel_id: eventChannelId, kind: "live_probe" });
      assert.ifError(result.error);
    },
    predicate: (payload) => payload.new?.channel_id === eventChannelId,
  });

  console.log("probe direct call end...");
  const started = await alice.client.rpc("start_call", {
    p_chat_id: chatId,
    p_type: "voice",
    p_user_ids: null,
  });
  assert.ifError(started.error);
  const callId = started.data;
  assert.ok(callId);
  console.log("probe call participants...");
  await expectEvent(bob.client, {
    label: "call-participants",
    bindings: [
      {
        filter: {
          event: "*",
          schema: "public",
          table: "call_participants",
          filter: `call_id=eq.${callId}`,
        },
      },
    ],
    action: async () => {
      const joined = await bob.client.rpc("join_call", { p_call_id: callId });
      assert.ifError(joined.error);
    },
    predicate: (payload) => payload.new?.user_id === bob.user.id && payload.new?.state === "joined",
  });
  await expectEvent(bob.client, {
    label: "call-ended",
    bindings: [
      {
        filter: {
          event: "UPDATE",
          schema: "public",
          table: "calls",
          filter: `id=eq.${callId}`,
        },
      },
    ],
    action: async () => {
      const result = await alice.client.rpc("leave_call", {
        p_call_id: callId,
        p_reason: "hangup",
      });
      assert.ifError(result.error);
    },
    predicate: (payload) => payload.new?.status === "ended",
  });

  console.log("probe chat view binding set...");
  await expectEvent(alice.client, {
    label: "chat-view-bindings",
    bindings: chatViewBindings(alice.user.id, chatId),
    action: async () => {
      const result = await admin.from("messages").insert({
        chat_id: chatId,
        sender_id: bob.user.id,
        content: "chat view probe",
        type: "text",
      });
      assert.ifError(result.error);
    },
    predicate: (payload) => payload.new?.content === "chat view probe",
  });

  console.log("probe every client binding set...");
  await expectEvent(alice.client, {
    label: "all-client-bindings",
    bindings: allClientBindings(alice.user.id, chatId),
    action: async () => {
      const result = await admin.from("messages").insert({
        chat_id: chatId,
        sender_id: bob.user.id,
        content: "all bindings probe",
        type: "text",
      });
      assert.ifError(result.error);
    },
    predicate: (payload) => payload.new?.content === "all bindings probe",
  });

  console.log("REALTIME LIVE PASSED");
}

let failure = null;
try {
  await main();
} catch (error) {
  failure = error;
  console.error("REALTIME LIVE FAILED", error);
} finally {
  try {
    await admin.from("messages").delete().eq("chat_id", chatId);
    await admin.from("stories").delete().in("user_id", userIds);
    await admin.from("chat_members").delete().eq("chat_id", chatId);
    await admin.from("chats").delete().eq("id", chatId);
    if (userIds[0] && userIds[1]) {
      await admin
        .from("user_blocks")
        .delete()
        .eq("blocker_id", userIds[0])
        .eq("blocked_id", userIds[1]);
    }
    for (const id of userIds) await admin.from("devices").delete().eq("user_id", id);
    await admin.from("channel_events").delete().eq("kind", "live_probe");
    for (const id of registeredUserIds) {
      await admin.auth.admin.deleteUser(id).catch(() => undefined);
    }
  } catch (cleanupError) {
    console.error("cleanup failed", cleanupError);
    failure ??= cleanupError;
  }
}
if (failure) process.exitCode = 1;
