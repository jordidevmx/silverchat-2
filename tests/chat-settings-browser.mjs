// Real browser with mocked BFF, PostgREST, Storage and Phoenix boundaries.
import assert from "node:assert/strict";
import { launchBrowser } from "./lib/browser.mjs";

const browser = await launchBrowser({ args: ["--no-sandbox"] });
const uid = (n) => `${String(n).padStart(8, "0")}-2222-4222-8222-222222222222`;
const me = uid(1),
  other = uid(2),
  chatId = uid(100),
  groupId = uid(101),
  pendingId = uid(102),
  selfId = uid(103);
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
    avatar_url: null,
    scheduled_deletion_at: null,
  },
  {
    id: other,
    username: "sofia",
    display_name: "Sofia Reyes",
    avatar_url: null,
    last_seen_at: new Date().toISOString(),
  },
];
profiles.push(
  {
    id: uid(3),
    username: "carol",
    display_name: "Carol Chen",
    avatar_url: null,
    last_seen_at: null,
  },
  { id: uid(4), username: "dave", display_name: "Dave Park", avatar_url: null },
);
let groupName = "Weekend people",
  description = "Weekend plans",
  groupAvatar = null,
  onlyAdminsCanSend = false,
  memberMode = false,
  reports = [],
  mutedUntil = null,
  pinnedAt = null;
let groupMembers = [
  { user_id: me, role: "admin", joined_at: "2020-01-01" },
  { user_id: other, role: "member", joined_at: "2020-01-02" },
  { user_id: uid(3), role: "admin", joined_at: "2020-01-03" },
];
const hidden = new Set(),
  sharedQueries = [];
let failSettings = false;
let manuallyUnread = false;
let contactChatAvailable = true;
let createGate = null;
let failMemberPatch = false;
let memberPatchGate = null;
let addGate = null;
const workflowCalls = [];
const jwt = `${Buffer.from('{"alg":"HS256"}').toString("base64url")}.${Buffer.from(JSON.stringify({ sub: me, aal: "aal2", exp: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url")}.signature`;
const ago = (n) => new Date(Date.now() - n * 60000).toISOString();
const chat = (id = chatId, type = "direct") => ({
  id,
  type,
  name: type === "group" ? groupName : null,
  created_by: me,
  owner_id: type === "group" ? (memberMode ? other : me) : null,
  created_at: "2020-01-01T00:00:00Z",
  description,
  direct_pair_key: [me, other].sort().join("::"),
  status: "active",
  avatar_url: type === "group" ? groupAvatar : null,
  only_admins_can_send: type === "group" ? onlyAdminsCanSend : false,
  only_admins_can_edit_info: type === "group",
  only_admins_can_add_members: type === "group",
  only_admins_can_share_link: type === "group",
  require_admin_approval: false,
  community_id: null,
});
const member = (id = chatId, who = me) => ({
  chat_id: id,
  user_id: who,
  role: "member",
  muted_until: mutedUntil,
  pinned_at: pinnedAt,
  joined_at: "2020-01-01T00:00:00Z",
  manually_unread: manuallyUnread,
});
const message = (n, patch = {}) => ({
  id: uid(1000 + n),
  chat_id: chatId,
  sender_id: n % 3 ? other : me,
  type: "text",
  content: `Message ${n}: A quiet afternoon, coffee and catching up.`,
  created_at: ago(200 - n),
  deleted_for_everyone: false,
  file_upload_id: null,
  media_thumbnail_upload_id: null,
  mentions: null,
  ...patch,
});
const rows = Array.from({ length: 80 }, (_, i) => message(i));
const groupRows = [
  message(300, { chat_id: groupId, content: "Welcome to the weekend group", created_at: ago(10) }),
];
let receipts = rows
  .filter((m) => m.sender_id !== me)
  .map((m) => ({
    message_id: m.id,
    user_id: me,
    delivered_at: m.created_at,
    read_at: m.created_at,
  }));
let firstUnread = null,
  pageCalls = [],
  failSend = false,
  sendDelay = 0,
  uploads = [],
  uploadBytes = [],
  removed = [];
const slowUpload = false;
let accepted = false,
  removedMember = false;
const channels = new Map();
const response = (route, body, status = 200) =>
  route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
const errors = [];
async function setup(context) {
  await context.route("https://cdn.jsdelivr.net/npm/emojibase-data@*/**", (route) => route.abort());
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
    const req = route.request(),
      url = new URL(req.url()),
      s = url.searchParams,
      p = url.pathname,
      method = req.method();
    const object = req.headers().accept?.includes("object");
    const result = (data) => response(route, object ? (data[0] ?? null) : data);
    if (p.endsWith("/user")) return response(route, user);
    if (p.endsWith("/profiles")) return response(route, profiles[0]);
    if (p.endsWith("/user_settings"))
      return response(route, {
        user_id: me,
        theme: "light",
        accent: "blue",
        language: "en",
        read_receipts_enabled: true,
      });
    if (p.endsWith("/profiles_visible") || p.endsWith("/rpc/read_profiles_visible"))
      return result(profiles.filter((x) => !s.get("id") || s.get("id").includes(x.id)));
    if (p.endsWith("/reports")) {
      reports.push(req.postDataJSON());
      return response(route, null, 201);
    }
    if (p.endsWith("/user_blocks") || p.endsWith("/profiles_blocked")) return result([]);
    if (p.endsWith("/chats")) {
      if (s.has("direct_pair_key") && !contactChatAvailable) return result([]);
      const id = s.get("id")?.slice(3) ?? chatId;
      return result(
        (id === pendingId && !accepted) || removedMember
          ? []
          : [chat(id, id === groupId ? "group" : id === selfId ? "self" : "direct")],
      );
    }
    if (p.endsWith("/chat_members")) {
      const id = s.get("chat_id")?.slice(3) ?? chatId;
      if (method === "PATCH") {
        const patch = req.postDataJSON();
        workflowCalls.push({ kind: "member-patch", id, user: s.get("user_id"), patch });
        if (memberPatchGate) await memberPatchGate;
        if (failMemberPatch) return response(route, { message: "offline" }, 503);
        if ("muted_until" in patch) mutedUntil = patch.muted_until;
        if ("pinned_at" in patch) pinnedAt = patch.pinned_at;
        return result([{ chat_id: id }]);
      }
      if (method === "DELETE") {
        groupMembers = groupMembers.filter((m) => m.user_id !== me);
        return result([{ chat_id: id }]);
      }
      if (s.get("select") === "chat_id,chats!inner(type,status)")
        return result([{ chat_id: chatId, chats: { type: "direct", status: "active" } }]);
      if (s.get("select") === "user_id") return result([{ user_id: other }, { user_id: uid(4) }]);
      if (id === groupId && !s.get("select")?.includes("chat:chats"))
        return result(
          groupMembers.map((m) => ({
            ...member(id, m.user_id),
            ...m,
            role: m.user_id === me && memberMode ? "member" : m.role,
          })),
        );

      if (s.get("select")?.includes("chat:chats"))
        return result([
          {
            ...member(),
            chat: {
              ...chat(),
              last_message_id: rows.at(-1)?.id,
              last_message: rows.at(-1),
              last_message_at: ago(1),
              last_message_preview: "See you soon",
            },
          },
        ]);
      return result(
        (id === pendingId && !accepted) || removedMember
          ? []
          : [member(id), ...(id === selfId ? [] : [member(id, other)])],
      );
    }
    if (p.endsWith("/chat_requests")) {
      const id = s.get("chat_id")?.slice(3);
      return result(
        id === pendingId && !accepted
          ? [
              {
                id: uid(500),
                chat_id: pendingId,
                sender_id: other,
                recipient_id: me,
                status: "pending",
              },
            ]
          : [],
      );
    }
    if (p.endsWith("/message_receipts")) {
      if (s.get("select")?.includes("message:messages"))
        return result(
          firstUnread
            ? [{ message_id: firstUnread, message: { chat_id: chatId, created_at: ago(180) } }]
            : [],
        );
      if (s.has("message_id"))
        return result(receipts.filter((r) => s.get("message_id").includes(r.message_id)));
      return result([]);
    }
    if (p.endsWith("/message_reactions")) return result([]);
    if (p.endsWith("/message_deletions"))
      return result([...hidden].map((message_id) => ({ message_id })));
    if (p.endsWith("/file_uploads")) {
      if (method === "POST") {
        const body = req.postDataJSON();
        const upload = { ...body, status: "pending" };
        uploads.push(upload);
        return result([upload]);
      }
      const id = s.get("id")?.slice(3);
      if (method === "PATCH") {
        const upload = uploads.find((u) => u.id === id);
        Object.assign(upload, req.postDataJSON());
        return result([upload]);
      }
      if (method === "DELETE") {
        removed.push(id);
        uploads = uploads.filter((u) => u.id !== id);
        return result([]);
      }
      return result(uploads.filter((u) => !s.get("id") || s.get("id").includes(u.id)));
    }
    if (method === "POST" && p.includes("/storage/v1/object/sign/"))
      return response(route, { signedURL: "/object/sign/chat-media/test.png?token=signed" });
    if (p.includes("/storage/v1/object/")) {
      if (method === "POST") {
        assert.equal(req.headers().authorization, `Bearer ${jwt}`);
        assert.equal(req.headers().apikey, "test-anon");
        if (slowUpload) await new Promise((resolve) => setTimeout(resolve, 1500));
        uploadBytes.push({
          size: req.postDataBuffer()?.length,
          type: req.headers()["content-type"],
        });
        return response(route, { Key: "uploaded" });
      }
      if (method === "DELETE") return response(route, []);
      return route.fulfill({
        contentType: "image/png",
        body: Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jX1sAAAAASUVORK5CYII=",
          "base64",
        ),
      });
    }
    if (p.endsWith("/messages")) {
      if (s.has("is_pinned_in_chat")) return result([]);
      if (s.has("type")) {
        sharedQueries.push(s.get("type"));
        const media = s.get("type").includes("image");
        const data = media ? mediaRows : fileRows;
        const offset = Number(s.get("offset") ?? 0),
          limit = Number(s.get("limit") ?? 30);
        return result(data.slice(offset, offset + limit));
      }
      if (method === "POST") {
        const body = req.postDataJSON();
        if (sendDelay) await new Promise((r) => setTimeout(r, sendDelay));
        if (failSend) return response(route, { message: "Offline" }, 503);
        const data = message(400, { ...body, created_at: new Date().toISOString() });
        (body.chat_id === groupId ? groupRows : rows).push(data);
        return result([data]);
      }
      return result(
        [...rows, ...groupRows].filter((m) => !s.get("id") || s.get("id").includes(m.id)),
      );
    }
    if (p.includes("/rpc/")) {
      const body = req.postDataJSON() ?? {};
      if (p.endsWith("/update_group_info")) {
        if (failSettings) return response(route, { message: "Group admin required" }, 400);
        if (body.p_name !== undefined) groupName = body.p_name;
        if (body.p_description !== undefined) description = body.p_description;
        if (body.p_avatar_url !== undefined) groupAvatar = body.p_avatar_url || null;
        if (body.p_only_admins_can_send !== undefined)
          onlyAdminsCanSend = body.p_only_admins_can_send;
        return response(route, null);
      }
      if (p.endsWith("/promote_chat_admin") || p.endsWith("/demote_chat_admin")) {
        const member = groupMembers.find((m) => m.user_id === body.p_user_id);
        member.role = p.endsWith("/promote_chat_admin") ? "admin" : "member";
        return response(route, null);
      }
      if (p.endsWith("/remove_chat_member")) {
        groupMembers = groupMembers.filter((m) => m.user_id !== body.p_user_id);
        return response(route, null);
      }
      if (p.endsWith("/add_chat_members")) {
        workflowCalls.push({ kind: "add", ...body });
        if (addGate) await addGate;
        let added = 0;
        for (const id of body.p_user_ids) {
          if (!groupMembers.some((m) => m.user_id === id)) {
            groupMembers.push({ user_id: id, role: "member", joined_at: new Date().toISOString() });
            added++;
          }
        }
        return response(route, added);
      }
      if (p.endsWith("/clear_chat_for_me")) {
        workflowCalls.push({ kind: "clear", ...body });
        for (const m of rows) hidden.add(m.id);
        return response(route, rows.length);
      }
      if (p.endsWith("/get_chat_messages")) {
        pageCalls.push(body);
        const source =
          body.p_chat_id === groupId ? groupRows : body.p_chat_id === selfId ? [] : rows;
        const data = [...source]
          .filter((m) => !hidden.has(m.id))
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
      if (p.endsWith("/mark_chat_as_unread")) {
        manuallyUnread = true;
        workflowCalls.push({ kind: "unread", ...body });
        return response(route, null);
      }
      if (p.endsWith("/create_self_chat") || p.endsWith("/create_direct_chat_request")) {
        workflowCalls.push({ kind: p.endsWith("/create_self_chat") ? "self" : "direct", ...body });
        if (createGate) await createGate;
        return response(route, p.endsWith("/create_self_chat") ? selfId : chatId);
      }
      if (p.endsWith("/mark_chat_as_read")) {
        manuallyUnread = false;
        firstUnread = null;
        receipts = receipts.map((r) => ({ ...r, read_at: new Date().toISOString() }));
        return response(route, null);
      }
      if (p.endsWith("/own_upload_is_referenced")) return response(route, false);
      if (p.endsWith("/accept_chat_request")) {
        accepted = true;
        return response(route, null);
      }
      return response(route, null);
    }
    return result([]);
  });
  await context.routeWebSocket("**/realtime/v1/websocket**", (socket) =>
    socket.onMessage((raw) => {
      const [join, ref, topic, event, payload] = JSON.parse(String(raw));
      if (event === "phx_join") {
        const config = (payload.config.postgres_changes ?? []).map((c, i) => ({ ...c, id: i + 1 }));
        channels.set(topic, { socket, config });
        socket.send(
          JSON.stringify([
            join,
            ref,
            topic,
            "phx_reply",
            { status: "ok", response: { postgres_changes: config } },
          ]),
        );
      }
      if (event === "heartbeat")
        socket.send(
          JSON.stringify([join, ref, topic, "phx_reply", { status: "ok", response: {} }]),
        );
    }),
  );
}
function emit(table, record, type = "INSERT") {
  for (const [topic, { socket, config }] of channels) {
    const ids = config.filter((c) => c.table === table).map((c) => c.id);
    if (!ids.length) continue;
    socket.send(
      JSON.stringify([
        null,
        null,
        topic,
        "postgres_changes",
        {
          ids,
          data: {
            schema: "public",
            table,
            type,
            columns: Object.keys(record).map((name) => ({ name, type: "text" })),
            record,
            old_record: {},
            errors: null,
            commit_timestamp: new Date().toISOString(),
          },
        },
      ]),
    );
  }
}
const mediaRows = Array.from({ length: 35 }, (_, i) =>
  message(700 + i, {
    chat_id: groupId,
    type: i === 0 ? "video" : "image",
    file_upload_id: uid(800 + i),
    media_thumbnail_upload_id: i === 0 ? uid(800) : null,
  }),
);
const fileRows = [message(900, { chat_id: groupId, type: "file", file_upload_id: uid(900) })];
uploads.push(
  ...[...mediaRows, ...fileRows].map((m) => ({
    id: m.file_upload_id,
    bucket: "chat-media",
    path: `${groupId}/${m.id}/file`,
    original_filename: m.type === "file" ? "weekend-plans.pdf" : "photo.png",
    mime_type: m.type === "file" ? "application/pdf" : "image/png",
    size_bytes: 4096,
    status: "completed",
    uploader_id: me,
  })),
);
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
await setup(context);
const page = await context.newPage();
page.setDefaultTimeout(10000);
page.on("pageerror", (e) => errors.push(e.message));
const goto = async (id = chatId, suffix = "") => {
  await page.goto(`${process.env.UI_BASE_URL ?? "http://127.0.0.1:5173"}/chats/${id}${suffix}`);
  await page.locator(suffix ? ".chat-settings-screen > header" : ".conversation-header").waitFor();
  await page.waitForTimeout(400);
};
const options = async (action) => {
  await page.getByRole("button", { name: "Chat options", exact: true }).click();
  await page.getByRole("menuitem", { name: action, exact: true }).click();
};
const settle = () => page.waitForTimeout(350);
try {
  await goto(pendingId);
  await page.getByRole("button", { name: "Chat options", exact: true }).click();
  assert.equal(await page.getByRole("menuitem").count(), 3);
  assert.equal(await page.getByRole("menuitem", { name: /Report/ }).count(), 0);
  await page.keyboard.press("Escape");
  await page.locator("button.conversation-identity").click();
  assert.equal(
    await page.getByRole("button", { name: "Call", exact: true }).getAttribute("title"),
    "Accept the chat request first",
  );
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await goto(selfId);
  await page.getByRole("button", { name: "Chat options", exact: true }).click();
  assert.equal(await page.getByRole("menuitem").count(), 3);
  await page.keyboard.press("Escape");
  await goto();
  await page.locator("button.conversation-identity").click();
  await page.getByRole("dialog", { name: "Contact profile" }).waitFor();
  assert.ok(await page.getByRole("heading", { name: "Sofia Reyes", exact: true }).isVisible());
  assert.equal(
    await page.getByRole("button", { name: "Call", exact: true }).getAttribute("title"),
    "Start voice call",
  );
  await page.getByRole("button", { name: "Block", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Cancel", exact: true }).click();
  await page.locator("button.conversation-identity").click();
  const contactDialog = page.getByRole("dialog", { name: "Contact profile", exact: true });
  await contactDialog.getByRole("button", { name: "Block", exact: true }).waitFor();
  assert.equal(await contactDialog.getByRole("button", { name: "Report", exact: true }).count(), 0);
  const viewFullProfileBtn = contactDialog.getByRole("button", {
    name: "View full profile",
    exact: true,
  });
  assert.equal(await viewFullProfileBtn.count(), 1, "View full profile omits ugly arrow");
  assert.equal(
    await contactDialog.locator(".social-pills").count(),
    0,
    "Empty social-pills container is not rendered",
  );
  const [titleBox, closeBox, msgBox, callBox, fullProfileBox, blockBox] = await Promise.all([
    contactDialog.locator("> h2").boundingBox(),
    contactDialog.locator(".contact-close").boundingBox(),
    contactDialog.getByRole("button", { name: "Message", exact: true }).boundingBox(),
    contactDialog.getByRole("button", { name: "Call", exact: true }).boundingBox(),
    viewFullProfileBtn.boundingBox(),
    contactDialog.getByRole("button", { name: "Block", exact: true }).boundingBox(),
  ]);
  assert.ok(titleBox && closeBox && msgBox && callBox && fullProfileBox && blockBox);
  assert.ok(
    closeBox.x > titleBox.x &&
      Math.abs(closeBox.y + closeBox.height / 2 - (titleBox.y + titleBox.height / 2)) <= 4,
    "Close button is aligned to the right of Contact profile title",
  );
  assert.ok(
    Math.abs(msgBox.y - callBox.y) <= 2 && callBox.x > msgBox.x,
    "Message and Call share the primary action row on desktop",
  );
  assert.ok(
    fullProfileBox.y > msgBox.y + msgBox.height &&
      blockBox.y > fullProfileBox.y + fullProfileBox.height,
    "Actions follow tiered hierarchy: primary -> view full profile -> block",
  );
  const dialogBox = await contactDialog.boundingBox();
  assert.ok(dialogBox);
  // Clicking dialog padding does not close the modal.
  await page.mouse.click(dialogBox.x + 8, dialogBox.y + 8);
  assert.ok(await contactDialog.evaluate((el) => el.open));
  // Dragging from inside the dialog onto the backdrop does not close it.
  await page.mouse.move(dialogBox.x + dialogBox.width / 2, dialogBox.y + 24);
  await page.mouse.down();
  await page.mouse.move(10, 10);
  await page.mouse.up();
  assert.ok(await contactDialog.evaluate((el) => el.open));
  // Clicking outside the modal closes it cleanly.
  await page.mouse.click(10, 10);
  await contactDialog.waitFor({ state: "detached" });
  await page.locator("button.conversation-identity").click();
  await contactDialog.waitFor();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await options("Mute");
  let releasePatch;
  failMemberPatch = true;
  memberPatchGate = new Promise((resolve) => {
    releasePatch = resolve;
  });
  await page.getByRole("button", { name: "1 hour", exact: true }).click();
  const muteDialog = page.getByRole("dialog", { name: "Mute notifications", exact: true });
  assert.ok(await muteDialog.getByRole("button", { name: "Cancel", exact: true }).isDisabled());
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  assert.ok(await muteDialog.evaluate((el) => el.open));
  memberPatchGate = null;
  releasePatch();
  await page.getByRole("status").filter({ hasText: "Unable to update chat" }).waitFor();
  assert.equal(mutedUntil, null);
  failMemberPatch = false;
  await page.getByRole("button", { name: "8 hours", exact: true }).click();
  await settle();
  assert.ok(Date.parse(mutedUntil) > Date.now() + 7.9 * 3600000);
  await options("Unmute");
  await settle();
  assert.equal(mutedUntil, null);
  await options("Pin");
  await settle();
  assert.ok(pinnedAt);
  await page.locator(".conversation-identity [aria-label=Pinned]").waitFor();
  await options("Unpin");
  await settle();
  assert.equal(pinnedAt, null);
  assert.ok(
    workflowCalls
      .filter((c) => c.kind === "member-patch")
      .every((c) => c.id === chatId && c.user === `eq.${me}`),
  );
  await options("Mark as unread");
  await page.waitForURL("**/chats");
  await settle();
  assert.equal(manuallyUnread, true);
  assert.deepEqual(
    workflowCalls.find((c) => c.kind === "unread"),
    { kind: "unread", p_chat_id: chatId },
  );
  await goto();
  console.log(
    "PASS scoped mute/pin refresh, failure/busy protection and unread RPC → list navigation",
  );
  await page.getByRole("button", { name: "Chat options", exact: true }).click();
  assert.equal(await page.getByRole("menuitem").count(), 7);
  assert.equal(await page.getByRole("menuitem", { name: /Report/ }).count(), 0);
  await page.keyboard.press("Escape");
  await page.getByRole("menu").waitFor({ state: "hidden" });
  await options("Clear chat");
  await page.getByRole("dialog").getByRole("button", { name: "Clear chat", exact: true }).click();
  await settle();
  assert.equal(await page.locator("[data-message-id]").count(), 0);
  assert.equal(rows.length, 80);
  assert.deepEqual(
    workflowCalls.find((c) => c.kind === "clear"),
    { kind: "clear", p_chat_id: chatId },
  );
  await page.goto(`${process.env.UI_BASE_URL ?? "http://127.0.0.1:5173"}/chats`);
  await page.locator(".chat-list-item").first().waitFor();
  await settle();
  assert.equal(
    await page.getByText("See you soon", { exact: true }).count(),
    0,
    "Cleared preview is hidden in the chat list",
  );
  profiles[1].avatar_url = `${other}/avatar.webp`;
  await goto(groupId);
  assert.equal(
    await page.locator(".conversation-identity .group-avatar-placeholder").count(),
    1,
    "Group without photo does not borrow a member avatar",
  );
  await page.locator("button.conversation-identity").click();
  await page.getByRole("heading", { name: "Group info", exact: true }).waitFor();
  await page.getByRole("textbox", { name: "Group name", exact: true }).fill("Renamed weekend");
  await page.getByRole("textbox", { name: "Group name", exact: true }).press("Tab");
  await settle();
  assert.equal(groupName, "Renamed weekend");
  failSettings = true;
  await page.getByRole("textbox", { name: "Group name", exact: true }).fill("Unsaved name");
  await page.getByRole("textbox", { name: "Group name", exact: true }).press("Tab");
  await page.getByRole("alert").filter({ hasText: "Unable to save group details" }).waitFor();
  assert.equal(groupName, "Renamed weekend");
  failSettings = false;
  await page.getByRole("textbox", { name: "Group name", exact: true }).fill("Renamed weekend");
  await page.getByRole("button", { name: "Change photo", exact: true }).click();
  const png = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 120;
    canvas.height = 120;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#7048e8";
    ctx.fillRect(0, 0, 120, 120);
    return canvas.toDataURL().split(",")[1];
  });
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles({
      name: "group.png",
      mimeType: "image/png",
      buffer: Buffer.from(png, "base64"),
    });
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("dialog", { name: "Change photo" }).waitFor({ state: "hidden" });
  assert.match(groupAvatar, new RegExp(`^chat-${groupId}/group-.*\\.webp$`));
  assert.equal(uploadBytes.at(-1).type, "image/webp");
  await page.getByRole("link", { name: "View members", exact: true }).click();
  await page.getByRole("heading", { name: "3 members", exact: true }).waitFor();
  contactChatAvailable = false;
  await page.getByRole("button", { name: /Alice Rivera.*Owner/ }).click();
  await page.getByRole("button", { name: "Message", exact: true }).click();
  await page.waitForURL(`**/chats/${selfId}`);
  assert.equal(workflowCalls.filter((c) => c.kind === "self").length, 1);
  await goto(groupId, "/members");
  await page
    .locator(".chat-settings-screen")
    .getByRole("button", { name: /Sofia Reyes/ })
    .first()
    .click();
  let releaseCreate;
  createGate = new Promise((resolve) => {
    releaseCreate = resolve;
  });
  const messageButton = page.getByRole("button", { name: "Message", exact: true });
  const creating = page.waitForRequest((r) => r.url().includes("/create_direct_chat_request"));
  await messageButton.evaluate((el) => {
    el.click();
    el.click();
  });
  await creating;
  assert.ok(await messageButton.isDisabled());
  await page.keyboard.press("Escape");
  await page.mouse.click(10, 10);
  assert.ok(await page.getByRole("dialog", { name: "Contact profile" }).evaluate((el) => el.open));
  createGate = null;
  releaseCreate();
  await page.waitForURL(`**/chats/${chatId}`);
  assert.equal(workflowCalls.filter((c) => c.kind === "direct").length, 1);
  assert.deepEqual(
    workflowCalls.find((c) => c.kind === "direct"),
    { kind: "direct", p_target_user_id: other, p_initial_content: "👋" },
  );
  contactChatAvailable = true;
  await goto(groupId, "/members");
  await page
    .locator(".chat-settings-screen")
    .getByRole("button", { name: /Sofia Reyes/ })
    .first()
    .click();
  await page.getByRole("button", { name: "Message", exact: true }).click();
  await page.waitForURL(`**/chats/${chatId}`);
  assert.equal(
    workflowCalls.filter((c) => c.kind === "direct").length,
    1,
    "Existing active chat is reused",
  );
  await goto(groupId, "/members");
  console.log(
    "PASS self/direct contact creation, in-flight deduplication, busy focus lock and existing-chat reuse",
  );

  await page.getByRole("button", { name: "Member actions: Sofia Reyes" }).click();
  await page.getByRole("button", { name: "Promote to admin", exact: true }).click();
  await page.getByRole("button", { name: "Confirm", exact: true }).click();
  await settle();
  assert.equal(groupMembers.find((m) => m.user_id === other).role, "admin");
  await page.getByRole("button", { name: "Member actions: Sofia Reyes" }).click();
  await page.getByRole("button", { name: "Demote from admin", exact: true }).click();
  await page.getByRole("button", { name: "Confirm", exact: true }).click();
  await settle();
  assert.equal(groupMembers.find((m) => m.user_id === other).role, "member");
  assert.equal(await page.getByRole("button", { name: "Member actions: Alice Rivera" }).count(), 0);
  await page.getByRole("button", { name: "Member actions: Sofia Reyes" }).click();
  await page.getByRole("button", { name: "Remove from group", exact: true }).click();
  await page.getByRole("button", { name: "Confirm", exact: true }).click();
  await settle();
  assert.equal(groupMembers.length, 2);
  await page.getByRole("button", { name: "+ Add", exact: true }).click();
  await page.getByRole("dialog").getByRole("searchbox").fill("dave");
  await settle();
  await page.getByRole("checkbox", { name: /Dave Park/ }).check();
  let releaseAdd;
  addGate = new Promise((resolve) => {
    releaseAdd = resolve;
  });
  await page.getByRole("button", { name: "Add 1 members", exact: true }).click();
  await page.keyboard.press("Escape");
  assert.ok(
    await page.getByRole("dialog", { name: "Add members", exact: true }).evaluate((el) => el.open),
  );
  assert.ok(await page.getByRole("button", { name: "Cancel", exact: true }).isDisabled());
  addGate = null;
  releaseAdd();
  await settle();
  assert.ok(groupMembers.some((m) => m.user_id === uid(4)));
  assert.deepEqual(
    workflowCalls.find((c) => c.kind === "add"),
    { kind: "add", p_chat_id: groupId, p_user_ids: [uid(4)] },
  );
  await goto(groupId, "/media?tab=media");
  await page.getByRole("button", { name: "Open image", exact: true }).first().waitFor();
  assert.equal(await page.getByRole("button", { name: "Open image", exact: true }).count(), 29);
  assert.ok(!sharedQueries.some((q) => q === "in.(file)"));
  await page.getByRole("button", { name: "Load more" }).click();
  await settle();
  assert.equal(await page.locator(".shared-media-tile").count(), 35);
  await page.getByRole("button", { name: "Open image", exact: true }).first().click();
  await page.getByRole("dialog").waitFor();
  await page.keyboard.press("Escape");
  await page.getByRole("tab", { name: "Files", exact: true }).click();
  await page.getByText("weekend-plans.pdf", { exact: true }).waitFor();
  assert.match(page.url(), /tab=files/);
  await page.getByRole("tab", { name: "Files", exact: true }).press("ArrowLeft");
  await page.waitForURL("**/media?tab=media");
  assert.ok(
    await page
      .getByRole("tab", { name: "Media", exact: true })
      .evaluate((el) => el === document.activeElement),
  );
  await page.getByRole("tab", { name: "Media", exact: true }).press("ArrowRight");
  await page.waitForURL("**/media?tab=files");
  await page.getByText("weekend-plans.pdf", { exact: true }).waitFor();
  assert.equal(await page.locator('.shared-file-row [data-file-family="pdf"]').count(), 1);
  assert.match(await page.locator(".shared-file-row small").textContent(), /PDF Document/);
  const popupPromise = page.waitForEvent("popup");
  await page.getByRole("button", { name: "Download file" }).click();
  const popup = await popupPromise;
  await popup.waitForURL(/storage/);
  await popup.close();
  await goto(groupId, "/info");
  const infoActions = page.locator(".group-info-actions");
  assert.equal(await infoActions.getByRole("link").count(), 2);
  assert.equal(
    await infoActions.getByRole("button", { name: "Add members", exact: true }).count(),
    1,
  );
  await page.getByRole("link", { name: "View members", exact: true }).waitFor();
  await page.getByRole("link", { name: "Shared media", exact: true }).waitFor();
  assert.ok(
    (await infoActions.getByRole("link").first().boundingBox()).height >= 44,
    "Group info action rows keep a comfortable touch target",
  );
  const stack = page.locator(".group-settings-stack");
  assert.equal(
    await stack.evaluate((el) => getComputedStyle(el).rowGap),
    "20px",
    "Group info sections share one vertical gap",
  );
  const [inviteBox, permissionsBox, leaveBox] = await Promise.all([
    page.locator(".group-invite-card").boundingBox(),
    page.locator(".chat-permissions-card").boundingBox(),
    page.getByRole("button", { name: "Leave group", exact: true }).boundingBox(),
  ]);
  const verticalGap = (a, b) => b.y - (a.y + a.height);
  assert.ok(
    inviteBox &&
      permissionsBox &&
      leaveBox &&
      verticalGap(inviteBox, permissionsBox) >= 16 &&
      verticalGap(permissionsBox, leaveBox) >= 16,
    "Invite link, permissions and leave button are visually separated",
  );
  await infoActions.getByRole("button", { name: "Add members", exact: true }).click();
  await page.getByRole("dialog", { name: "Add members", exact: true }).waitFor();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  const adminToggle = page.getByRole("switch", { name: /Only admins can send messages/i });
  await adminToggle.waitFor();
  assert.equal(await adminToggle.getAttribute("aria-checked"), "false");
  await adminToggle.click();
  await settle();
  assert.equal(onlyAdminsCanSend, true);
  assert.equal(await adminToggle.getAttribute("aria-checked"), "true");
  memberMode = true;
  emit("chat_members", { ...member(groupId), role: "member" }, "UPDATE");
  await page
    .getByRole("textbox", { name: "Group name", exact: true })
    .waitFor({ state: "detached" });
  assert.equal(await page.getByRole("textbox", { name: "Group name", exact: true }).count(), 0);
  assert.equal(await page.getByRole("button", { name: "Change photo", exact: true }).count(), 0);
  assert.equal(
    await page.getByRole("switch", { name: /Only admins can send messages/i }).count(),
    0,
  );
  assert.equal(
    await page.getByRole("button", { name: "Add members", exact: true }).count(),
    0,
    "Members without permission do not see the add members row",
  );
  assert.equal(await page.getByRole("link", { name: "View members", exact: true }).count(), 1);
  await goto(groupId);
  await page.getByRole("button", { name: "Chat options", exact: true }).click();
  assert.equal(await page.getByRole("menuitem", { name: "Add members", exact: true }).count(), 0);
  assert.equal(await page.getByRole("menuitem", { name: /Report/ }).count(), 0);
  await page.keyboard.press("Escape");
  memberMode = false;
  await goto(groupId, "/info");
  for (const [width, height] of [
    [375, 844],
    [768, 1024],
    [1280, 900],
  ]) {
    await page.setViewportSize({ width, height });
    for (const suffix of ["/info", "/members", "/media?tab=files"]) {
      await goto(groupId, suffix);
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        suffix,
      );
    }
  }
  await goto(groupId, "/info");
  await page.getByRole("button", { name: "Leave group", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Leave group", exact: true }).click();
  await page.waitForURL("**/chats");
  assert.ok(!groupMembers.some((m) => m.user_id === me));
  await page.locator(".chat-settings-notice").filter({ hasText: "You left the group" }).waitFor();
  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  await setup(mobile);
  const mp = await mobile.newPage();
  await mp.goto(`${process.env.UI_BASE_URL ?? "http://127.0.0.1:5173"}/chats/${chatId}`);
  await mp.locator("button.conversation-identity").click();
  const mobileDialog = mp.getByRole("dialog", { name: "Contact profile" });
  await mobileDialog.waitFor();
  assert.equal(await mp.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  const [mTitleBox, mCloseBox] = await Promise.all([
    mobileDialog.locator("> h2").boundingBox(),
    mobileDialog.locator(".contact-close").boundingBox(),
  ]);
  assert.ok(
    mTitleBox &&
      mCloseBox &&
      mCloseBox.x > mTitleBox.x &&
      Math.abs(mCloseBox.y + mCloseBox.height / 2 - (mTitleBox.y + mTitleBox.height / 2)) <= 4,
    "Mobile close button stays aligned with Contact profile title",
  );
  await mp.setViewportSize({ width: 360, height: 740 });
  await mp.waitForTimeout(100);
  const [narrowCardBox, narrowAvatarBox, narrowMsgBox, narrowCallBox] = await Promise.all([
    mobileDialog.locator(".public-profile-card").boundingBox(),
    mobileDialog.locator(".public-profile-identity .avatar").boundingBox(),
    mobileDialog.getByRole("button", { name: "Message", exact: true }).boundingBox(),
    mobileDialog.getByRole("button", { name: "Call", exact: true }).boundingBox(),
  ]);
  assert.ok(
    narrowCardBox &&
      narrowAvatarBox &&
      narrowAvatarBox.x < narrowCardBox.x + narrowCardBox.width / 3,
    "Mobile avatar stays left-aligned inside profile card",
  );
  assert.ok(
    narrowMsgBox && narrowCallBox && narrowCallBox.y > narrowMsgBox.y,
    "Primary actions stack cleanly below 380px",
  );
  assert.equal(await mp.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await mobile.close();
  assert.deepEqual(errors, []);
  console.log(
    "PASS: contact modal (no private report), direct menu/mute/pin, clear history, group fields/avatar crop+upload, member promote/demote/remove/add, creator protection UI, shared media lazy tabs/paging/lightbox/download, member-only views, leave, mobile layout.",
  );
} finally {
  await browser.close();
}
