// Real browser verification of call timeline events, single voice-call entry
// point, two-person eligibility, readable labels/search, timeline callbacks,
// and header call-icon parity across light and dark themes with keyboard focus.
import assert from "node:assert/strict";
import { launchBrowser } from "./lib/browser.mjs";

const baseUrl = process.env.UI_BASE_URL ?? process.env.TEST_BASE_URL ?? "http://127.0.0.1:5173";
const uid = (n) => `${String(n).padStart(8, "0")}-2222-4222-8222-222222222222`;
const me = uid(1);
const sofia = uid(2);
const blockedUser = uid(3);
const pendingUser = uid(4);
const directChatId = uid(100);
const groupChatId = uid(101);
const pendingChatId = uid(102);
const selfChatId = uid(103);
const blockedChatId = uid(104);

const user = {
  id: me,
  email: "alice@example.test",
  aud: "authenticated",
  role: "authenticated",
  user_metadata: {},
  app_metadata: {},
  factors: [],
};

const profiles = [
  {
    id: me,
    username: "alice",
    display_name: "Alice Rivera",
    avatar_url: `${me}/alice.svg`,
    scheduled_deletion_at: null,
  },
  {
    id: sofia,
    username: "sofia",
    display_name: "Sofia Reyes",
    avatar_url: `${sofia}/sofia.svg`,
    last_seen_at: new Date().toISOString(),
  },
  {
    id: blockedUser,
    username: "carlos",
    display_name: "Carlos Vega",
    avatar_url: null,
    last_seen_at: null,
  },
  {
    id: pendingUser,
    username: "nina",
    display_name: "Nina Cruz",
    avatar_url: null,
    last_seen_at: null,
  },
];

const jwt = `${Buffer.from('{"alg":"HS256"}').toString("base64url")}.${Buffer.from(
  JSON.stringify({ sub: me, aal: "aal2", exp: Math.floor(Date.now() / 1000) + 3600 }),
).toString("base64url")}.signature`;

const encodeEvent = (payload) => `call:v1:${JSON.stringify(payload)}`;
const nowIso = (offsetMinutes = 0) => new Date(Date.now() - offsetMinutes * 60_000).toISOString();

const voiceEventContent = encodeEvent({
  callId: uid(501),
  type: "voice",
  status: "ended",
  declineReason: null,
  endedReason: "hangup",
  startedAt: nowIso(8),
  endedAt: nowIso(7),
  durationSeconds: 65,
  initiatorId: me,
  initiatorName: "Alice Rivera",
});

const busyEventContent = encodeEvent({
  callId: uid(502),
  type: "voice",
  status: "missed",
  declineReason: "busy",
  endedReason: null,
  startedAt: nowIso(5),
  endedAt: nowIso(5),
  durationSeconds: null,
  initiatorId: sofia,
  initiatorName: "Sofia Reyes",
});

const videoEventContent = encodeEvent({
  callId: uid(503),
  type: "video",
  status: "ended",
  declineReason: null,
  endedReason: "hangup",
  startedAt: nowIso(3),
  endedAt: nowIso(2),
  durationSeconds: 120,
  initiatorId: sofia,
  initiatorName: "Sofia Reyes",
});

const groupCallId = uid(504);
const groupCallEventContent = encodeEvent({
  callId: groupCallId,
  type: "voice",
  status: "ended",
  declineReason: null,
  endedReason: "hangup",
  startedAt: nowIso(10),
  endedAt: nowIso(5),
  durationSeconds: 300,
  initiatorId: me,
  initiatorName: "Alice Rivera",
  chatType: "group",
  joinedCount: 2,
});

// Only two of the four group members ever joined this call.
const callParticipants = [
  {
    call_id: groupCallId,
    user_id: me,
    state: "joined",
    joined_at: nowIso(10),
  },
  {
    call_id: groupCallId,
    user_id: sofia,
    state: "joined",
    joined_at: nowIso(9),
  },
];

const chatsById = {
  [directChatId]: {
    id: directChatId,
    type: "direct",
    name: null,
    direct_pair_key: `${me}::${sofia}`,
    status: "active",
    avatar_url: null,
    only_admins_can_send: false,
    community_id: null,
    created_by: me,
    created_at: "2020-01-01T00:00:00Z",
    description: null,
    last_message_id: uid(901),
    last_message_at: nowIso(2),
    last_message_preview: voiceEventContent,
  },
  [groupChatId]: {
    id: groupChatId,
    type: "group",
    name: "Weekend people",
    direct_pair_key: null,
    status: "active",
    avatar_url: null,
    only_admins_can_send: false,
    community_id: null,
    created_by: me,
    created_at: "2020-01-01T00:00:00Z",
    description: null,
    last_message_id: null,
    last_message_at: nowIso(20),
    last_message_preview: "Hello group",
  },
  [pendingChatId]: {
    id: pendingChatId,
    type: "direct",
    name: null,
    direct_pair_key: `${me}::${pendingUser}`,
    status: "pending_request",
    avatar_url: null,
    only_admins_can_send: false,
    community_id: null,
    created_by: pendingUser,
    created_at: "2020-01-01T00:00:00Z",
    description: null,
    last_message_id: null,
    last_message_at: nowIso(30),
    last_message_preview: "Hi there",
  },
  [selfChatId]: {
    id: selfChatId,
    type: "self",
    name: null,
    direct_pair_key: `${me}::${me}`,
    status: "active",
    avatar_url: null,
    only_admins_can_send: false,
    community_id: null,
    created_by: me,
    created_at: "2020-01-01T00:00:00Z",
    description: null,
    last_message_id: null,
    last_message_at: nowIso(40),
    last_message_preview: "Saved note",
  },
  [blockedChatId]: {
    id: blockedChatId,
    type: "direct",
    name: null,
    direct_pair_key: `${me}::${blockedUser}`,
    status: "active",
    avatar_url: null,
    only_admins_can_send: false,
    community_id: null,
    created_by: me,
    created_at: "2020-01-01T00:00:00Z",
    description: null,
    last_message_id: uid(910),
    last_message_at: nowIso(12),
    last_message_preview: busyEventContent,
  },
};

const membersByChat = {
  [directChatId]: [
    {
      chat_id: directChatId,
      user_id: me,
      role: "member",
      joined_at: "2020-01-01T00:00:00Z",
      manually_unread: false,
    },
    {
      chat_id: directChatId,
      user_id: sofia,
      role: "member",
      joined_at: "2020-01-01T00:00:00Z",
      manually_unread: false,
    },
  ],
  [groupChatId]: [
    {
      chat_id: groupChatId,
      user_id: me,
      role: "admin",
      joined_at: "2020-01-01T00:00:00Z",
      manually_unread: false,
    },
    {
      chat_id: groupChatId,
      user_id: sofia,
      role: "member",
      joined_at: "2020-01-01T00:00:00Z",
      manually_unread: false,
    },
    {
      chat_id: groupChatId,
      user_id: blockedUser,
      role: "member",
      joined_at: "2020-01-01T00:00:00Z",
      manually_unread: false,
    },
    {
      chat_id: groupChatId,
      user_id: pendingUser,
      role: "member",
      joined_at: "2020-01-01T00:00:00Z",
      manually_unread: false,
    },
  ],
  [pendingChatId]: [
    {
      chat_id: pendingChatId,
      user_id: me,
      role: "member",
      joined_at: "2020-01-01T00:00:00Z",
      manually_unread: false,
    },
    {
      chat_id: pendingChatId,
      user_id: pendingUser,
      role: "member",
      joined_at: "2020-01-01T00:00:00Z",
      manually_unread: false,
    },
  ],
  [selfChatId]: [
    {
      chat_id: selfChatId,
      user_id: me,
      role: "member",
      joined_at: "2020-01-01T00:00:00Z",
      manually_unread: false,
    },
  ],
  [blockedChatId]: [
    {
      chat_id: blockedChatId,
      user_id: me,
      role: "member",
      joined_at: "2020-01-01T00:00:00Z",
      manually_unread: false,
    },
    {
      chat_id: blockedChatId,
      user_id: blockedUser,
      role: "member",
      joined_at: "2020-01-01T00:00:00Z",
      manually_unread: false,
    },
  ],
};

const messagesByChat = {
  [directChatId]: [
    {
      id: uid(901),
      chat_id: directChatId,
      sender_id: null,
      type: "system",
      content: voiceEventContent,
      created_at: nowIso(7),
      deleted_for_everyone: false,
      file_upload_id: null,
      media_thumbnail_upload_id: null,
      mentions: null,
    },
    {
      id: uid(902),
      chat_id: directChatId,
      sender_id: null,
      type: "system",
      content: busyEventContent,
      created_at: nowIso(5),
      deleted_for_everyone: false,
      file_upload_id: null,
      media_thumbnail_upload_id: null,
      mentions: null,
    },
    {
      id: uid(903),
      chat_id: directChatId,
      sender_id: null,
      type: "system",
      content: videoEventContent,
      created_at: nowIso(2),
      deleted_for_everyone: false,
      file_upload_id: null,
      media_thumbnail_upload_id: null,
      mentions: null,
    },
    {
      id: uid(904),
      chat_id: directChatId,
      sender_id: null,
      type: "system",
      content: "call:v1:{broken",
      created_at: nowIso(1),
      deleted_for_everyone: false,
      file_upload_id: null,
      media_thumbnail_upload_id: null,
      mentions: null,
    },
    {
      id: uid(905),
      chat_id: directChatId,
      sender_id: sofia,
      type: "text",
      content: "First normal message",
      created_at: nowIso(0.6),
      deleted_for_everyone: false,
      file_upload_id: null,
      media_thumbnail_upload_id: null,
      mentions: null,
    },
    {
      id: uid(906),
      chat_id: directChatId,
      sender_id: sofia,
      type: "text",
      content: "Second normal message",
      created_at: nowIso(0.4),
      deleted_for_everyone: false,
      file_upload_id: null,
      media_thumbnail_upload_id: null,
      mentions: null,
    },
  ],
  [blockedChatId]: [
    {
      id: uid(910),
      chat_id: blockedChatId,
      sender_id: null,
      type: "system",
      content: busyEventContent,
      created_at: nowIso(12),
      deleted_for_everyone: false,
      file_upload_id: null,
      media_thumbnail_upload_id: null,
      mentions: null,
    },
  ],
  [groupChatId]: [
    {
      id: uid(920),
      chat_id: groupChatId,
      sender_id: null,
      type: "system",
      content: groupCallEventContent,
      created_at: nowIso(5),
      deleted_for_everyone: false,
      file_upload_id: null,
      media_thumbnail_upload_id: null,
      mentions: null,
    },
  ],
  [pendingChatId]: [],
  [selfChatId]: [],
};

const startCallInvocations = [];
let callSeq = 700;
const callsStore = new Map();

const todayAt = (hours, minutes = 0) => {
  const date = new Date();
  date.setHours(hours, minutes, 0, 0);
  return date.toISOString();
};
const yesterdayAt = (hours) => {
  const date = new Date();
  date.setDate(date.getDate() - 1);
  date.setHours(hours, 0, 0, 0);
  return date.toISOString();
};

// Terminal call history used by the /calls page layout checks (four calls in a
// single day so the fluid grid has enough items to distribute).
const callsLog = [
  {
    id: uid(601),
    chat_id: directChatId,
    type: "voice",
    status: "ended",
    started_at: todayAt(8, 15),
    answered_at: todayAt(8, 15),
    ended_at: todayAt(8, 17),
    duration_seconds: 120,
    decline_reason: null,
    ended_reason: "hangup",
    initiator_id: me,
    chat: {
      id: directChatId,
      type: "direct",
      status: "active",
      direct_pair_key: `${me}::${sofia}`,
    },
  },
  {
    id: uid(602),
    chat_id: directChatId,
    type: "video",
    status: "ended",
    started_at: todayAt(9, 40),
    answered_at: todayAt(9, 40),
    ended_at: todayAt(9, 41),
    duration_seconds: 42,
    decline_reason: null,
    ended_reason: "hangup",
    initiator_id: sofia,
    chat: {
      id: directChatId,
      type: "direct",
      status: "active",
      direct_pair_key: `${me}::${sofia}`,
    },
  },
  {
    id: uid(603),
    chat_id: directChatId,
    type: "voice",
    status: "missed",
    started_at: todayAt(11, 5),
    answered_at: null,
    ended_at: todayAt(11, 6),
    duration_seconds: null,
    decline_reason: null,
    ended_reason: "timeout",
    initiator_id: sofia,
    chat: {
      id: directChatId,
      type: "direct",
      status: "active",
      direct_pair_key: `${me}::${sofia}`,
    },
  },
  {
    id: uid(604),
    chat_id: directChatId,
    type: "voice",
    status: "declined",
    started_at: todayAt(13, 30),
    answered_at: null,
    ended_at: todayAt(13, 30),
    duration_seconds: null,
    decline_reason: "declined",
    ended_reason: null,
    initiator_id: me,
    chat: {
      id: directChatId,
      type: "direct",
      status: "active",
      direct_pair_key: `${me}::${sofia}`,
    },
  },
  {
    id: uid(605),
    chat_id: directChatId,
    type: "video",
    status: "ended",
    started_at: yesterdayAt(17),
    answered_at: yesterdayAt(17),
    ended_at: yesterdayAt(17),
    duration_seconds: 300,
    decline_reason: null,
    ended_reason: "hangup",
    initiator_id: me,
    chat: {
      id: directChatId,
      type: "direct",
      status: "active",
      direct_pair_key: `${me}::${sofia}`,
    },
  },
];

const response = (route, body, status = 200) =>
  route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });

async function setupContext(context) {
  await context.addInitScript(() => {
    const fakeStream = { getTracks: () => [{ stop() {} }] };
    const permissions = navigator.permissions;
    if (permissions?.query) {
      const query = permissions.query.bind(permissions);
      permissions.query = (descriptor) =>
        descriptor?.name === "microphone" || descriptor?.name === "camera"
          ? Promise.resolve({ state: "granted" })
          : query(descriptor);
    }
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: async () => fakeStream,
      },
    });
  });

  await context.route("https://cdn.jsdelivr.net/npm/emojibase-data@*/**", (r) => r.abort());
  await context.route("**/api/auth/**", (r) =>
    response(r, {
      accessToken: jwt,
      expiresAt: Math.floor(Date.now() / 1000) + 3600,
      user,
      aal: "aal2",
      mfaRequired: false,
    }),
  );

  await context.route("https://supabase.test/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const p = url.pathname;
    const method = req.method();
    const single = req.headers().accept?.includes("vnd.pgrst.object+json");
    const reply = (rows) =>
      single
        ? response(route, Array.isArray(rows) ? (rows[0] ?? null) : rows)
        : response(route, rows);

    if (p.endsWith("/user")) return response(route, user);
    if (p.includes("/storage/v1/object/sign/")) {
      const key = decodeURIComponent(p.split("/object/sign/")[1]);
      if (method === "POST")
        return response(route, { signedURL: `/object/sign/${key}?token=fake` });
      return route.fulfill({
        status: 200,
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#0ea5e9"/></svg>',
      });
    }
    if (p.endsWith("/rpc/start_call")) {
      const body = req.postDataJSON();
      startCallInvocations.push(body);
      const id = uid(++callSeq);
      callsStore.set(id, {
        id,
        chat_id: body.p_chat_id,
        type: body.p_type,
        livekit_room_name: `call_${id}`,
        initiator_id: me,
        status: "missed",
        decline_reason: "busy",
      });
      return response(route, id);
    }
    if (p.endsWith("/rpc/get_chat_messages")) {
      const body = req.postDataJSON() ?? {};
      const source = messagesByChat[body.p_chat_id] ?? [];
      const data = [...source]
        .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id))
        .filter(
          (m) =>
            !body.p_before_at ||
            m.created_at < body.p_before_at ||
            (m.created_at === body.p_before_at && m.id < body.p_before_id),
        )
        .slice(0, 50);
      return response(route, data);
    }
    if (p.endsWith("/rpc/answerable_incoming_calls")) return response(route, []);
    if (p.endsWith("/rpc/mark_chat_as_read")) return response(route, null);
    if (p.endsWith("/user_settings")) {
      return response(route, {
        user_id: me,
        language: "en",
        theme: "light",
        accent: "blue",
        read_receipts_enabled: true,
        notifications_enabled: true,
        notification_sound_enabled: false,
        notification_previews_enabled: true,
      });
    }
    if (p.endsWith("/user_devices") || p.endsWith("/stories") || p.endsWith("/channel_follows")) {
      return reply([]);
    }
    if (p.endsWith("/user_blocks")) {
      const blockedParam = url.searchParams.get("blocked_id");
      const all = [{ blocker_id: me, blocked_id: blockedUser }];
      const filtered = blockedParam
        ? all.filter((b) => b.blocked_id === blockedParam.replace("eq.", ""))
        : all;
      return reply(filtered);
    }
    if (p.endsWith("/profiles")) return response(route, profiles[0]);
    if (p.endsWith("/profiles_visible") || p.endsWith("/rpc/read_profiles_visible")) {
      if (req.postData()) {
        const ids = req.postDataJSON()?.p_ids;
        if (Array.isArray(ids)) {
          const set = new Set(ids);
          return reply(profiles.filter((pr) => set.has(pr.id)));
        }
      }
      const idParam = url.searchParams.get("id");
      if (idParam?.startsWith("eq.")) {
        const target = idParam.slice(3);
        return reply(profiles.filter((pr) => pr.id === target));
      }
      if (idParam?.startsWith("in.(")) {
        const set = new Set(idParam.slice(4, -1).split(","));
        return reply(profiles.filter((pr) => set.has(pr.id)));
      }
      return reply(profiles);
    }
    if (p.endsWith("/chats")) {
      const idParam = url.searchParams.get("id");
      if (idParam?.startsWith("eq.")) {
        const row = chatsById[idParam.slice(3)];
        return reply(row ? [row] : []);
      }
      return reply(Object.values(chatsById));
    }
    if (p.endsWith("/chat_members")) {
      const chatParam = url.searchParams.get("chat_id");
      const select = url.searchParams.get("select") ?? "";
      if (chatParam?.startsWith("eq.")) {
        return reply(membersByChat[chatParam.slice(3)] ?? []);
      }
      if (chatParam?.startsWith("in.(")) {
        const ids = chatParam.slice(4, -1).split(",");
        return reply(ids.flatMap((id) => membersByChat[id] ?? []));
      }
      if (select.includes("chat:chats")) {
        const activeChats = Object.values(chatsById).filter((c) => c.status === "active");
        return reply(
          activeChats.map((c) => ({
            chat_id: c.id,
            user_id: me,
            joined_at: "2020-01-01T00:00:00Z",
            last_read_at: "2020-01-01T00:00:00Z",
            pinned_at: null,
            favorited_at: null,
            archived_at: null,
            muted_until: null,
            manually_unread: false,
            chat: {
              ...c,
              last_message: c.last_message_id
                ? {
                    id: c.last_message_id,
                    sender_id: null,
                    type: "system",
                    deleted_for_everyone: false,
                  }
                : null,
            },
          })),
        );
      }
      return reply(
        Object.values(membersByChat)
          .flat()
          .filter((m) => m.user_id === me),
      );
    }
    if (p.endsWith("/chat_requests")) {
      const chatParam = url.searchParams.get("chat_id");
      if (chatParam === `eq.${pendingChatId}`) {
        return reply([
          {
            id: uid(601),
            chat_id: pendingChatId,
            sender_id: pendingUser,
            recipient_id: me,
            status: "pending",
          },
        ]);
      }
      return reply([]);
    }
    if (p.endsWith("/messages")) {
      if (url.searchParams.has("is_pinned_in_chat")) return reply([]);
      const chatParam = url.searchParams.get("chat_id");
      if (chatParam?.startsWith("eq.")) {
        return reply(messagesByChat[chatParam.slice(3)] ?? []);
      }
      return reply([]);
    }
    if (p.endsWith("/calls")) {
      const idParam = url.searchParams.get("id");
      if (idParam?.startsWith("eq.")) {
        const row = callsStore.get(idParam.slice(3));
        return reply(row ? [row] : []);
      }
      return reply(callsLog);
    }
    if (p.endsWith("/call_participants")) {
      const callParam = url.searchParams.get("call_id");
      if (callParam?.startsWith("in.(")) {
        const ids = new Set(callParam.slice(4, -1).split(","));
        return reply(callParticipants.filter((row) => ids.has(row.call_id)));
      }
      return reply(callParticipants);
    }
    if (
      p.endsWith("/message_reactions") ||
      p.endsWith("/message_receipts") ||
      p.endsWith("/message_deletions") ||
      p.endsWith("/pinned_messages") ||
      p.endsWith("/file_uploads")
    ) {
      return reply([]);
    }
    return reply([]);
  });
}

const browser = await launchBrowser({ args: ["--no-sandbox"] });
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await setupContext(context);
  const page = await context.newPage();

  // 1. Direct active chat: timeline labels, no direct avatars, callback, search, and icon parity
  await page.goto(`${baseUrl}/chats/${directChatId}`, { waitUntil: "networkidle" });
  await page.locator(".conversation-header").waitFor({ state: "visible" });

  // Single voice entry point (no separate video button)
  const callTrigger = page.locator(".conversation-call-trigger");
  assert.equal(await callTrigger.count(), 1, "Direct chat renders a single call trigger");
  assert.equal(await callTrigger.isDisabled(), false, "Active direct chat call trigger is enabled");
  assert.equal(
    await page.locator('.conversation-actions button[aria-label*="video" i]').count(),
    0,
    "No separate video call button in header",
  );

  // Timeline cards render readable labels, safe fallback for malformed payload, and no direct avatars
  const cards = page.locator(".call-event-card");
  await cards.first().waitFor({ state: "visible" });
  assert.equal(await cards.count(), 3, "Three valid call event cards render in timeline");
  const timelineText = await page.locator(".message-list").textContent();
  assert.match(timelineText, /Voice call/);
  assert.match(timelineText, /Busy/);
  assert.match(timelineText, /Video call/);
  assert.doesNotMatch(timelineText, /call:v1:|callId|declineReason/);
  assert.equal(
    await page.locator(".call-event-avatars").count(),
    0,
    "Direct chat timeline cards do not render group participant avatar rows",
  );
  assert.equal(
    await page.locator(".call-event-callback").count(),
    3,
    "Eligible direct chat timeline cards offer a callback button",
  );

  // Every direct child of the timeline uses the same vertical gap.
  const assertUniformTimelineGap = async (widthLabel) => {
    const gaps = await page.locator(".message-list").evaluate((list) => {
      const children = [...list.children].filter(
        (child) => child.getBoundingClientRect().height > 0,
      );
      return children.slice(1).map((child, index) => {
        const previous = children[index].getBoundingClientRect();
        const current = child.getBoundingClientRect();
        return Math.round((current.top - previous.bottom) * 100) / 100;
      });
    });
    assert.ok(gaps.length >= 3, `${widthLabel}: timeline should have consecutive entries`);
    for (const gap of gaps) {
      assert.ok(
        Math.abs(gap - 12) <= 0.5,
        `${widthLabel}: timeline entries should share a 12px gap (got ${gap}px)`,
      );
    }
  };
  await assertUniformTimelineGap("1280");
  for (const [width, height] of [
    [768, 900],
    [375, 800],
  ]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(100);
    await assertUniformTimelineGap(String(width));
  }
  await page.setViewportSize({ width: 1280, height: 800 });

  // Header icon parity in LIGHT and DARK themes + keyboard :focus-visible
  const inspectHeaderIcons = async (theme) => {
    await page.mouse.move(0, 0);
    await page.evaluate((nextTheme) => {
      document.documentElement.dataset.theme = nextTheme;
    }, theme);

    const searchBtn = page.locator(".conversation-search-trigger");
    const optionsBtn = page.locator('.conversation-actions button[aria-label="Chat options"]');

    const readStyles = (locator) =>
      locator.evaluate((el) => {
        const s = getComputedStyle(el);
        return {
          color: s.color,
          backgroundColor: s.backgroundColor,
          width: s.width,
          height: s.height,
          borderRadius: s.borderRadius,
          borderWidth: s.borderWidth,
          outlineStyle: s.outlineStyle,
          outlineWidth: s.outlineWidth,
          outlineColor: s.outlineColor,
          outlineOffset: s.outlineOffset,
        };
      });

    const baseSearch = await readStyles(searchBtn);
    const baseCall = await readStyles(callTrigger);
    const baseOptions = await readStyles(optionsBtn);

    assert.equal(baseCall.color, baseSearch.color, `${theme}: call icon color matches search icon`);
    assert.equal(
      baseCall.color,
      baseOptions.color,
      `${theme}: call icon color matches options icon`,
    );
    assert.equal(
      baseCall.backgroundColor,
      baseSearch.backgroundColor,
      `${theme}: call icon background matches search icon`,
    );
    assert.equal(baseCall.width, baseSearch.width, `${theme}: call icon width matches search icon`);
    assert.equal(
      baseCall.height,
      baseSearch.height,
      `${theme}: call icon height matches search icon`,
    );
    assert.equal(
      baseCall.borderRadius,
      baseSearch.borderRadius,
      `${theme}: call icon radius matches search icon`,
    );

    // Hover parity
    await searchBtn.hover();
    const hoverSearch = await readStyles(searchBtn);
    await callTrigger.hover();
    const hoverCall = await readStyles(callTrigger);
    assert.equal(
      hoverCall.backgroundColor,
      hoverSearch.backgroundColor,
      `${theme}: call icon hover background matches search icon`,
    );

    // Keyboard focus-visible parity: Tab from search button onto call button, then onto options button
    await searchBtn.focus();
    await page.keyboard.press("Tab");
    const callFocused = await callTrigger.evaluate((el) => document.activeElement === el);
    assert.equal(callFocused, true, `${theme}: Tab moves keyboard focus to call button`);
    const focusCall = await readStyles(callTrigger);
    assert.notEqual(
      focusCall.outlineStyle,
      "none",
      `${theme}: keyboard focus outline remains visible on call button`,
    );

    await page.keyboard.press("Tab");
    const optionsFocused = await optionsBtn.evaluate((el) => document.activeElement === el);
    assert.equal(optionsFocused, true, `${theme}: Tab moves keyboard focus to options button`);
    const focusOptions = await readStyles(optionsBtn);
    assert.equal(
      focusCall.outlineColor,
      focusOptions.outlineColor,
      `${theme}: call icon focus outline color matches options icon`,
    );
    assert.equal(
      focusCall.outlineWidth,
      focusOptions.outlineWidth,
      `${theme}: call icon focus outline width matches options icon`,
    );
    assert.equal(
      focusCall.outlineOffset,
      focusOptions.outlineOffset,
      `${theme}: call icon focus outline offset matches options icon`,
    );
  };

  await inspectHeaderIcons("light");
  await inspectHeaderIcons("dark");
  await page.evaluate(() => {
    document.documentElement.dataset.theme = "light";
  });

  // Triggering voice call from header and from timeline callback both call start_call(type="voice")
  await callTrigger.click();
  await page.locator('button:has-text("Close")').waitFor({ state: "visible" });
  await page.locator('button:has-text("Close")').click();
  assert.equal(startCallInvocations.length, 1);
  assert.deepEqual(startCallInvocations[0], {
    p_chat_id: directChatId,
    p_type: "voice",
    p_user_ids: null,
  });

  await page.locator(".call-event-callback").first().click();
  await page.locator('button:has-text("Close")').waitFor({ state: "visible" });
  await page.locator('button:has-text("Close")').click();
  assert.equal(startCallInvocations.length, 2);
  assert.deepEqual(startCallInvocations[1], {
    p_chat_id: directChatId,
    p_type: "voice",
    p_user_ids: null,
  });

  // In-chat search matches readable label ("Busy") and ignores internal JSON ("callId")
  await page.locator(".conversation-search-trigger").click();
  const searchInput = page.locator('input[aria-label="Search in conversation"]');
  await searchInput.fill("Busy");
  await page.waitForTimeout(250);
  assert.equal(await page.locator(".in-chat-search-status").textContent(), "1/1");
  await searchInput.fill("callId");
  await page.waitForTimeout(250);
  assert.equal(await page.locator(".in-chat-search-status").textContent(), "No results");

  // 2. Group chats keep the start-group-call trigger, self chats omit it, and
  // the group call card shows only real attendees
  await page.goto(`${baseUrl}/chats/${groupChatId}`, { waitUntil: "networkidle" });
  await page.locator(".conversation-header").waitFor({ state: "visible" });
  assert.equal(
    await page.locator(".conversation-call-trigger").count(),
    1,
    "Group chat renders a start group call trigger",
  );
  const groupCard = page.locator(".call-event-card").first();
  await groupCard.waitFor({ state: "visible" });
  const groupAvatars = groupCard.locator(".call-event-avatars [data-slot='avatar']");
  await groupAvatars.first().waitFor({ state: "visible" });
  assert.equal(await groupAvatars.count(), 2, "Group call card shows only the two real attendees");
  const groupAvatarImages = groupAvatars.locator("img");
  await groupAvatarImages.first().waitFor({ state: "visible" });
  assert.deepEqual(
    await groupAvatarImages.evaluateAll((images) =>
      images.map((image) => image.getAttribute("src") ?? ""),
    ),
    [
      `https://supabase.test/storage/v1/object/sign/avatars/${me}/alice.svg?token=fake`,
      `https://supabase.test/storage/v1/object/sign/avatars/${sofia}/sofia.svg?token=fake`,
    ],
    "Group call avatars resolve signed URLs for the real profile photos",
  );
  assert.equal(
    await groupCard.locator(".call-event-extra").count(),
    0,
    "Group call card shows no +N when every real attendee is visible",
  );
  assert.equal(
    (await groupCard.locator(".call-event-count").textContent())?.trim(),
    "2 participants",
    "Group call card keeps the real participant count",
  );

  await page.goto(`${baseUrl}/chats/${selfChatId}`, { waitUntil: "networkidle" });
  await page.locator(".conversation-header").waitFor({ state: "visible" });
  assert.equal(
    await page.locator(".conversation-call-trigger").count(),
    0,
    "Self chat omits call button",
  );

  // 3. Pending direct chat disables header call button
  await page.goto(`${baseUrl}/chats/${pendingChatId}`, { waitUntil: "networkidle" });
  await page.locator(".conversation-header").waitFor({ state: "visible" });
  assert.equal(
    await page.locator(".conversation-call-trigger").isDisabled(),
    true,
    "Pending direct chat disables header call button",
  );

  // 4. Blocked direct chat disables header call button and omits timeline callback
  await page.goto(`${baseUrl}/chats/${blockedChatId}`, { waitUntil: "networkidle" });
  await page.locator(".conversation-header").waitFor({ state: "visible" });
  assert.equal(
    await page.locator(".conversation-call-trigger").isDisabled(),
    true,
    "Blocked direct chat disables header call button",
  );
  assert.equal(
    await page.locator(".call-event-callback").count(),
    0,
    "Blocked direct chat timeline card omits callback button",
  );

  // 5. Chat list preview renders readable call label & searches readable label (never raw JSON)
  await page.goto(`${baseUrl}/chats`, { waitUntil: "networkidle" });
  await page
    .locator(`.chat-list-item[data-chat-id="${directChatId}"]`)
    .waitFor({ state: "visible" });
  const previewText = await page
    .locator(`.chat-list-item[data-chat-id="${directChatId}"]`)
    .textContent();
  assert.match(previewText, /Voice call/);
  assert.doesNotMatch(previewText, /call:v1:|callId/);

  const chatSearch = page.locator('input[type="search"]').first();
  await chatSearch.fill("Voice call");
  await page.waitForTimeout(200);
  assert.equal(
    await page.locator(`.chat-list-item[data-chat-id="${directChatId}"]`).count(),
    1,
    "Chat list search finds chat by readable call label",
  );
  await chatSearch.fill("callId");
  await page.waitForTimeout(200);
  assert.equal(
    await page.locator(`.chat-list-item[data-chat-id="${directChatId}"]`).count(),
    0,
    "Chat list search does not match internal callId JSON key",
  );

  // 6. NewCallModal lists active unblocked callable chats (direct + group;
  // excludes self and blocked chats)
  await page.goto(`${baseUrl}/calls`, { waitUntil: "networkidle" });
  await page.locator('button[aria-label="New call"]').click();
  await page.locator('input[aria-label="Search chats…"]').waitFor({ state: "visible" });
  const modalButtons = page.locator('button[aria-label^="Start voice call"]');
  assert.equal(
    await modalButtons.count(),
    3,
    "NewCallModal lists the eligible direct and group chats",
  );
  const modalText = await page.locator("dialog, [role='dialog']").last().textContent();
  assert.match(modalText, /Sofia Reyes/);
  assert.match(modalText, /Weekend people/);
  assert.doesNotMatch(modalText, /Carlos Vega/);

  // 7. Calls history fills its parent container and adapts to the parent's real
  // inline size, including resizes that do not change the viewport.
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${baseUrl}/calls`, { waitUntil: "networkidle" });
  await page.locator(".calls-grid .call-event-card").first().waitFor({ state: "visible" });

  const readCallsLayout = () =>
    page.evaluate(() => {
      const rect = (element) => {
        if (!element) return null;
        const box = element.getBoundingClientRect();
        return {
          left: box.left,
          top: box.top,
          width: box.width,
          height: box.height,
          bottom: box.bottom,
        };
      };
      const pageEl = document.querySelector(".calls-page");
      const parentEl = document.querySelector(".authenticated-content");
      const grid = document.querySelector(".calls-grid");
      const pageStyle = pageEl ? getComputedStyle(pageEl) : null;
      const items = [...document.querySelectorAll(".calls-grid > .call-log-row")];
      const cards = [...document.querySelectorAll(".calls-grid .call-event-card")];
      const fab = document.querySelector('button[aria-label="New call"]');
      return {
        page: rect(pageEl),
        parent: rect(parentEl),
        grid: rect(grid),
        pageContentWidth: pageEl
          ? pageEl.clientWidth -
            Number.parseFloat(pageStyle.paddingLeft) -
            Number.parseFloat(pageStyle.paddingRight)
          : null,
        items: items.map((item) => rect(item)),
        cards: cards.map((card) => rect(card)),
        columns: new Set(items.map((item) => Math.round(item.getBoundingClientRect().left))).size,
        search: rect(document.querySelector(".calls-search")),
        tabs: rect(document.querySelector(".calls-tabs")),
        fab: rect(fab),
        fabPosition: fab ? getComputedStyle(fab).position : null,
        viewportHeight: window.innerHeight,
        overflow: document.documentElement.scrollWidth - window.innerWidth,
      };
    });

  const nextFrame = () =>
    page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );

  const assertCallsLayout = async (label, { columns, minColumns } = {}) => {
    await nextFrame();
    const layout = await readCallsLayout();
    assert.ok(layout.page && layout.parent && layout.grid, `${label}: calls layout is present`);
    assert.ok(
      Math.abs(layout.page.width - layout.parent.width) <= 1,
      `${label}: calls page fills its parent width (${layout.page.width} vs ${layout.parent.width})`,
    );
    assert.ok(
      Math.abs(layout.grid.width - layout.pageContentWidth) <= 1,
      `${label}: calls grid fills the page content box`,
    );
    assert.ok(
      layout.items.length > 0 && layout.cards.length === layout.items.length,
      `${label}: every call row renders one card`,
    );
    layout.items.forEach((item, index) => {
      assert.ok(
        Math.abs(layout.cards[index].width - item.width) <= 1,
        `${label}: call card ${index} fills its grid track`,
      );
    });
    if (columns != null) {
      assert.equal(layout.columns, columns, `${label}: expected ${columns} grid columns`);
    }
    if (minColumns != null) {
      assert.ok(
        layout.columns >= minColumns,
        `${label}: expected at least ${minColumns} grid columns, got ${layout.columns}`,
      );
    }
    assert.ok(layout.overflow <= 1, `${label}: no horizontal overflow (${layout.overflow}px)`);
    return layout;
  };

  const desktop = await assertCallsLayout("1280", { minColumns: 3 });
  assert.ok(desktop.page.width > 900, "1280: calls page is not capped at 672px");
  assert.ok(
    Math.abs(
      desktop.search.top + desktop.search.height / 2 - (desktop.tabs.top + desktop.tabs.height / 2),
    ) <= 1,
    "1280: search and filter tabs share the toolbar row",
  );
  assert.equal(desktop.fabPosition, "fixed", "1280: new-call FAB stays fixed");
  assert.ok(
    desktop.fab.top >= 0 && desktop.fab.bottom <= desktop.viewportHeight + 1,
    "1280: new-call FAB stays inside the viewport (no page containment)",
  );

  // Container-reactive: shrink the parent without touching the viewport.
  await page.evaluate(() => {
    document.querySelector(".authenticated-content").style.maxInlineSize = "700px";
  });
  await page.waitForFunction(
    () =>
      new Set(
        [...document.querySelectorAll(".calls-grid > .call-log-row")].map((item) =>
          Math.round(item.getBoundingClientRect().left),
        ),
      ).size === 1,
    null,
    { timeout: 2000 },
  );
  const narrowed = await assertCallsLayout("narrowed parent", { columns: 1 });
  assert.ok(narrowed.page.width <= 701, "narrowed parent: calls page follows the parent width");
  await page.evaluate(() => {
    document.querySelector(".authenticated-content").style.maxInlineSize = "";
  });

  for (const [width, height, minColumns] of [
    [360, 800, 1],
    [768, 900, 2],
    [1920, 1080, 4],
  ]) {
    await page.setViewportSize({ width, height });
    const layout = await assertCallsLayout(`${width}px`, { minColumns });
    if (width === 360) {
      assert.ok(
        layout.tabs.top > layout.search.top + layout.search.height - 1,
        "360px: filter tabs wrap below the search input",
      );
    }
  }

  // Chat timeline keeps its compact, centered call card.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`${baseUrl}/chats/${directChatId}`, { waitUntil: "networkidle" });
  const timelineCard = page.locator(".call-event-card").first();
  await timelineCard.waitFor({ state: "visible" });
  const timelineBox = await timelineCard.boundingBox();
  assert.ok(
    timelineBox.width <= 352.5,
    `chat timeline: call card keeps its 22rem cap (${timelineBox.width}px)`,
  );
  const timelineRowBox = await page.locator(".call-event-row").first().boundingBox();
  assert.ok(
    Math.abs(
      timelineRowBox.x + timelineRowBox.width / 2 - (timelineBox.x + timelineBox.width / 2),
    ) <= 1,
    "chat timeline: call card stays centered",
  );

  console.log("ALL CALL-EVENTS BROWSER CHECKS PASSED");
} finally {
  await browser.close();
}
