// Avatar viewer behavior against mocked BFF/PostgREST/Storage boundaries.
import assert from "node:assert/strict";
import { launchBrowser } from "./lib/browser.mjs";

const browser = await launchBrowser({ args: ["--no-sandbox"] });
const baseUrl = process.env.TEST_BASE_URL ?? "http://127.0.0.1:5176";
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const uid = (n) => `${String(n).padStart(8, "0")}-6666-4666-8666-666666666666`;

const me = uid(1);
const sofia = uid(2);
const carol = uid(3);
const directId = uid(300);
const groupId = uid(301);
const groupNoPhotoId = uid(302);
const selfId = uid(303);
const communityChatId = uid(401);
const communityId = uid(400);

const community = {
  id: communityId,
  name: "Silver Community",
  description: null,
  avatar_url: "community/community.svg",
  owner_id: me,
  created_at: new Date().toISOString(),
  member_count: 3,
};

const now = () => new Date().toISOString();
const user = {
  id: me,
  email: "alice@example.test",
  aud: "authenticated",
  role: "authenticated",
  user_metadata: {},
  app_metadata: {},
  factors: [],
};
const jwt = `${Buffer.from('{"alg":"HS256"}').toString("base64url")}.${Buffer.from(
  JSON.stringify({ sub: me, aal: "aal2", exp: Math.floor(Date.now() / 1000) + 3600 }),
).toString("base64url")}.signature`;

const profiles = [
  {
    id: me,
    username: "alice",
    display_name: "Alice Rivera",
    avatar_url: null,
    bio: null,
    last_seen_at: now(),
  },
  {
    id: sofia,
    username: "sofia",
    display_name: "Sofia Reyes",
    avatar_url: "avatars/sofia.svg",
    bio: null,
    last_seen_at: now(),
  },
  {
    id: carol,
    username: "carol",
    display_name: "Carol Chen",
    avatar_url: "avatars/carol.svg",
    bio: null,
    last_seen_at: now(),
  },
];

const message = (id, chatId, senderId, content) => ({
  id,
  chat_id: chatId,
  sender_id: senderId,
  content,
  type: "text",
  deleted_for_everyone: false,
  created_at: now(),
  edited_at: null,
  reply_to_message_id: null,
});

const chats = [
  {
    id: directId,
    type: "direct",
    status: "active",
    name: null,
    avatar_url: null,
    direct_pair_key: `${me}::${sofia}`,
    community_id: null,
    last_message_at: now(),
    last_message_preview: "Coffee tomorrow?",
    last_message_id: uid(500),
    last_message: {
      id: uid(500),
      sender_id: sofia,
      type: "text",
      deleted_for_everyone: false,
    },
  },
  {
    id: groupId,
    type: "group",
    status: "active",
    name: "Design crew",
    avatar_url: "chat-group/group.svg",
    direct_pair_key: null,
    community_id: null,
    last_message_at: now(),
    last_message_preview: "Hello team",
    last_message_id: uid(501),
    last_message: {
      id: uid(501),
      sender_id: carol,
      type: "text",
      deleted_for_everyone: false,
    },
  },
  {
    id: groupNoPhotoId,
    type: "group",
    status: "active",
    name: "No photo group",
    avatar_url: null,
    direct_pair_key: null,
    community_id: null,
    last_message_at: now(),
    last_message_preview: "Plain group",
    last_message_id: uid(502),
    last_message: {
      id: uid(502),
      sender_id: me,
      type: "text",
      deleted_for_everyone: false,
    },
  },
  {
    id: selfId,
    type: "self",
    status: "active",
    name: "Notes",
    avatar_url: null,
    direct_pair_key: null,
    community_id: null,
    last_message_at: null,
    last_message_preview: null,
    last_message_id: null,
    last_message: null,
  },
  {
    id: communityChatId,
    type: "community_chat",
    status: "active",
    name: "General",
    avatar_url: "chat-group/community.svg",
    direct_pair_key: null,
    community_id: communityId,
    last_message_at: now(),
    last_message_preview: "Welcome",
    last_message_id: uid(503),
    last_message: {
      id: uid(503),
      sender_id: sofia,
      type: "text",
      deleted_for_everyone: false,
    },
  },
];

const members = [
  { chat_id: directId, user_id: me, role: "member" },
  { chat_id: directId, user_id: sofia, role: "member" },
  { chat_id: groupId, user_id: me, role: "admin" },
  { chat_id: groupId, user_id: sofia, role: "member" },
  { chat_id: groupId, user_id: carol, role: "member" },
  { chat_id: groupNoPhotoId, user_id: me, role: "admin" },
  { chat_id: groupNoPhotoId, user_id: sofia, role: "member" },
  { chat_id: selfId, user_id: me, role: "member" },
  { chat_id: communityChatId, user_id: me, role: "member" },
  { chat_id: communityChatId, user_id: sofia, role: "member" },
];

const messages = [
  message(uid(500), directId, sofia, "Coffee tomorrow?"),
  message(uid(501), groupId, carol, "Hello team"),
  message(uid(502), groupNoPhotoId, me, "Plain group"),
  message(uid(503), communityChatId, sofia, "Welcome"),
];

const membership = (chat) => {
  const member = members.find((m) => m.chat_id === chat.id && m.user_id === me);
  return {
    chat_id: chat.id,
    user_id: me,
    role: member?.role ?? "member",
    joined_at: now(),
    last_read_at: now(),
    muted_until: null,
    pinned_at: null,
    archived_at: null,
    favorited_at: null,
    manually_unread: false,
    chat,
  };
};

const avatarBytes = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><rect width="512" height="512" fill="#0ea5e9"/><circle cx="256" cy="256" r="120" fill="#f8fafc"/></svg>',
);
const landscapeAvatarBytes = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="512"><rect width="1024" height="512" fill="#0ea5e9"/><circle cx="512" cy="256" r="180" fill="#f8fafc"/></svg>',
);

const fulfill = (route, body, status = 200) =>
  route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });

async function mockContext(browserContext) {
  await browserContext.route("**/api/auth/**", (route) =>
    fulfill(route, {
      accessToken: jwt,
      expiresAt: Math.floor(Date.now() / 1000) + 3600,
      user,
      aal: "aal2",
      mfaRequired: false,
      factorId: null,
    }),
  );

  await browserContext.route("https://supabase.test/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    const method = req.method();
    const search = url.searchParams;
    const result = (rows) =>
      fulfill(route, req.headers().accept?.includes("object") ? (rows[0] ?? null) : rows);

    if (path.endsWith("/user")) return fulfill(route, user);
    if (path.endsWith("/profiles")) return fulfill(route, profiles[0]);
    if (path.endsWith("/profiles_visible") || path.endsWith("/rpc/read_profiles_visible"))
      return result(profiles);
    if (path.endsWith("/user_settings"))
      return fulfill(route, {
        user_id: me,
        theme: "light",
        accent: "blue",
        language: "en",
        read_receipts_enabled: true,
      });
    if (path.endsWith("/app_config"))
      return result([{ key: "avatar_gradient_palette", value: [] }]);
    if (path.endsWith("/user_blocks")) return result([]);
    if (path.endsWith("/stories") || path.endsWith("/story_views")) return result([]);
    if (
      path.endsWith("/message_receipts") ||
      path.endsWith("/message_reactions") ||
      path.endsWith("/message_deletions")
    )
      return result([]);
    if (path.endsWith("/file_uploads")) return result([]);
    if (path.endsWith("/chat_requests")) return result([]);
    if (path.endsWith("/communities")) {
      if (search.get("id")?.startsWith("eq.")) return fulfill(route, community);
      return result([community]);
    }
    if (path.endsWith("/community_members")) {
      if (search.get("select")?.includes("community:communities"))
        return fulfill(route, { role: "admin", joined_at: now(), community });
      return result([
        { user_id: me, role: "admin", silenced_until: null },
        { user_id: sofia, role: "member", silenced_until: null },
      ]);
    }

    if (path.includes("/storage/v1/object/sign/")) {
      const key = decodeURIComponent(path.split("/object/sign/")[1]);
      if (method === "POST") return fulfill(route, { signedURL: `/object/sign/${key}?token=fake` });
      return route.fulfill({
        status: 200,
        contentType: "image/svg+xml",
        body: key.includes("chat-group/group.svg") ? landscapeAvatarBytes : avatarBytes,
      });
    }

    if (path.endsWith("/chats")) {
      const id = search.get("id")?.replace("eq.", "");
      if (id) {
        const chat = chats.find((c) => c.id === id);
        return fulfill(route, chat ?? null);
      }
      return result(chats);
    }

    if (path.endsWith("/chat_members")) {
      if (search.get("select")?.includes("chat:chats")) {
        const communityFilter = search.get("chat.community_id")?.replace("eq.", "");
        const typeFilter = search.get("chat.type")?.replace("eq.", "");
        return result(
          chats
            .filter(
              (chat) =>
                (!communityFilter || chat.community_id === communityFilter) &&
                (!typeFilter || chat.type === typeFilter),
            )
            .map(membership),
        );
      }
      const chatId = search.get("chat_id")?.replace("eq.", "");
      const rows = members
        .filter((m) => !chatId || m.chat_id === chatId)
        .map((m) => ({
          ...m,
          joined_at: now(),
          last_read_at: now(),
          muted_until: null,
          pinned_at: null,
          archived_at: null,
          favorited_at: null,
          manually_unread: false,
        }));
      return result(rows);
    }

    if (path.endsWith("/messages")) {
      const chatId = search.get("chat_id")?.replace("eq.", "");
      return result(messages.filter((m) => !chatId || m.chat_id === chatId));
    }

    if (path.includes("/rpc/")) {
      const action = path.split("/").pop();
      const body = req.postDataJSON() ?? {};
      if (action === "get_chat_messages")
        return fulfill(
          route,
          messages.filter((m) => m.chat_id === body.p_chat_id),
        );
      if (action === "read_profiles_visible") return fulfill(route, profiles);
      if (action === "mark_chat_as_read") return fulfill(route, null);
      if (action === "get_community") {
        return fulfill(route, {
          id: communityId,
          name: "Silver Community",
          description: null,
          avatar_url: "community/community.svg",
          owner_id: me,
          created_at: now(),
          member_count: 3,
          role: "admin",
        });
      }
      return fulfill(route, null);
    }

    return result([]);
  });

  await browserContext.routeWebSocket("**/realtime/v1/websocket**", (socket) => {
    socket.onMessage((raw) => {
      const decoded = JSON.parse(String(raw));
      const msg = Array.isArray(decoded)
        ? {
            join_ref: decoded[0],
            ref: decoded[1],
            topic: decoded[2],
            event: decoded[3],
            payload: decoded[4],
          }
        : decoded;
      if (msg.event === "phx_join") {
        const changes = (msg.payload?.config?.postgres_changes ?? []).map((c, i) => ({
          ...c,
          id: i + 1,
        }));
        socket.send(
          JSON.stringify([
            msg.join_ref ?? null,
            msg.ref ?? null,
            msg.topic,
            "phx_reply",
            { status: "ok", response: { postgres_changes: changes } },
          ]),
        );
      } else if (msg.event === "heartbeat") {
        socket.send(
          JSON.stringify([
            msg.join_ref ?? null,
            msg.ref ?? null,
            msg.topic,
            "phx_reply",
            { status: "ok", response: {} },
          ]),
        );
      }
    });
  });
}

await mockContext(context);
const page = await context.newPage();
page.setDefaultTimeout(10000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));

const row = (id) => page.locator(`[data-chat-id="${id}"]`);
const viewer = () => page.locator("dialog.avatar-viewer");
const image = () => page.locator("dialog.avatar-viewer .avatar-viewer-image");
const overlay = (id) => row(id).locator(".chat-avatar-view-overlay");

async function openChats() {
  await page.goto(`${baseUrl}/chats`);
  await row(directId).waitFor();
  await overlay(directId).waitFor();
}

async function closeViewerWithEscape() {
  await page.keyboard.press("Escape");
  await viewer().waitFor({ state: "hidden" });
}

try {
  await openChats();

  // 1. Main list avatar -> enlarged -> full screen -> enlarged -> close.
  await overlay(directId).click();
  await viewer().waitFor();
  await page.waitForFunction(
    () => document.querySelector("dialog.avatar-viewer")?.dataset.stage === "1",
  );
  await page.waitForTimeout(400);
  const stageOne = await image().boundingBox();
  assert.ok(stageOne, "stage one image is laid out");
  const centerX = stageOne.x + stageOne.width / 2;
  const centerY = stageOne.y + stageOne.height / 2;
  assert.ok(Math.abs(centerX - 1440 / 2) <= 40, "stage one is horizontally centered");
  assert.ok(Math.abs(centerY - 1000 / 2) <= 60, "stage one is vertically centered");
  assert.equal(
    await row(directId)
      .locator(".chat-avatar")
      .evaluate((el) => getComputedStyle(el).visibility),
    "hidden",
    "the source avatar is hidden while the viewer is open",
  );

  await image().click();
  await page.waitForFunction(
    () => document.querySelector("dialog.avatar-viewer")?.dataset.stage === "2",
  );
  await page.waitForTimeout(400);
  const stageTwo = await image().boundingBox();
  assert.ok(stageTwo, "stage two image is laid out");
  const expected = Math.min(1440, 1000);
  assert.ok(Math.abs(stageTwo.width - expected) <= 2, "full screen fills the short viewport side");
  assert.ok(Math.abs(stageTwo.height - expected) <= 2, "full screen keeps the square image");

  await image().click();
  await page.waitForFunction(
    () => document.querySelector("dialog.avatar-viewer")?.dataset.stage === "1",
  );
  await closeViewerWithEscape();
  assert.equal(
    await page.evaluate(() =>
      document.activeElement?.classList.contains("chat-avatar-view-overlay"),
    ),
    true,
    "focus returns to the avatar trigger",
  );
  assert.equal(new URL(page.url()).pathname, "/chats", "the row did not navigate");

  // Landscape group photos keep their aspect ratio in full screen.
  await row(groupId).locator(".chat-avatar-view-overlay").waitFor();
  await row(groupId).locator(".chat-avatar-view-overlay").click();
  await viewer().waitFor();
  await page.waitForTimeout(400);
  await image().click();
  await page.waitForFunction(
    () => document.querySelector("dialog.avatar-viewer")?.dataset.stage === "2",
  );
  await page.waitForTimeout(400);
  const landscape = await image().boundingBox();
  assert.ok(landscape, "landscape image is laid out");
  assert.ok(
    Math.abs(landscape.width / landscape.height - 2) <= 0.05,
    "landscape photo keeps its 2:1 aspect ratio",
  );
  assert.ok(landscape.width <= 1441 && landscape.height <= 1001, "landscape fits the viewport");
  assert.ok(landscape.width >= 1439, "landscape uses the full viewport width");
  await closeViewerWithEscape();

  // 2. Row body still opens the chat and multiselect removes the viewer trigger.
  await row(directId).locator(".chat-row-main").click();
  await page.waitForURL(`**/chats/${directId}`);
  await page.locator(".conversation-page").waitFor();
  await page.goBack();
  await row(directId).waitFor();
  await row(directId).locator(".chat-row-main").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Select", exact: true }).click();
  await page.locator(".chat-selection-bar").waitFor();
  assert.equal(await overlay(directId).count(), 0, "multiselect has no avatar viewer trigger");
  await page.getByRole("button", { name: "Exit selection", exact: true }).click();
  await overlay(directId).waitFor();

  // 3. Long-press on the avatar opens the chat menu, not the viewer.
  const box = await overlay(directId).boundingBox();
  assert.ok(box, "avatar overlay is laid out");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.getByRole("menu").waitFor();
  await page.mouse.up();
  assert.equal(await viewer().count(), 0, "long-press does not open the viewer");
  await page.keyboard.press("Escape");
  await page.getByRole("menu").waitFor({ state: "hidden" });

  // 4. Header photo opens the viewer; name and empty header space open chat info.
  await row(directId).locator(".chat-row-main").click();
  await page.waitForURL(`**/chats/${directId}`);
  await page.locator(".conversation-header").waitFor();

  await page.locator(".conversation-avatar-view-overlay").click();
  await viewer().waitFor();
  await closeViewerWithEscape();

  await page.locator("button.conversation-identity").click();
  await page.locator(".contact-profile-dialog").waitFor();
  await page.keyboard.press("Escape");
  await page.locator(".contact-profile-dialog").waitFor({ state: "hidden" });

  await page.locator(".conversation-header").click({ position: { x: 420, y: 30 } });
  await page.locator(".contact-profile-dialog").waitFor();
  await page.keyboard.press("Escape");
  await page.locator(".contact-profile-dialog").waitFor({ state: "hidden" });

  // The options menu consumes the header click instead of opening info.
  await page.getByRole("button", { name: "Chat options", exact: true }).click();
  await page.getByRole("menu").waitFor();
  assert.equal(await page.locator(".contact-profile-dialog").count(), 0);
  await page.locator(".conversation-header").click({ position: { x: 300, y: 30 } });
  await page.getByRole("menu").waitFor({ state: "hidden" });
  assert.equal(await page.locator(".contact-profile-dialog").count(), 0);

  // Group headers open the group info route from empty header space.
  await page.goto(`${baseUrl}/chats/${groupId}`);
  await page.locator(".conversation-header").waitFor();
  await page.locator(".conversation-header").click({ position: { x: 420, y: 30 } });
  await page.waitForURL(`**/chats/${groupId}/info`);

  // Reduced motion: the first header click only dismisses the options menu.
  await page.goto(`${baseUrl}/chats/${groupId}`);
  await page.locator(".conversation-header").waitFor();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByRole("button", { name: "Chat options", exact: true }).click();
  await page.getByRole("menu").waitFor();
  await page.locator(".conversation-header").click({ position: { x: 420, y: 30 } });
  await page.waitForTimeout(150);
  assert.equal(await page.getByRole("menu").count(), 0, "the options menu is dismissed");
  assert.equal(
    new URL(page.url()).pathname,
    `/chats/${groupId}`,
    "dismissing the menu must not open chat info",
  );
  await page.emulateMedia({ reducedMotion: "no-preference" });

  // Self chat has no expanded info destination.
  await page.goto(`${baseUrl}/chats/${selfId}`);
  await page.locator(".conversation-header").waitFor();
  assert.equal(await page.locator(".conversation-header").getAttribute("data-clickable"), null);
  await page.locator(".conversation-header").click({ position: { x: 420, y: 30 } });
  await page.waitForTimeout(250);
  assert.equal(await page.locator(".contact-profile-dialog").count(), 0);
  assert.equal(new URL(page.url()).pathname, `/chats/${selfId}`);

  // 5. A group sender avatar opens the viewer without opening message actions.
  await page.goto(`${baseUrl}/chats/${groupId}`);
  await page.locator(".message-row .avatar-view-trigger").first().waitFor();
  await page.locator(".message-row .avatar-view-trigger").first().click();
  await viewer().waitFor();
  await closeViewerWithEscape();
  assert.equal(
    await page.getByRole("menu").count(),
    0,
    "sender avatar does not open message actions",
  );

  // 6. The community sidebar avatar opens the viewer; the row still navigates.
  await page.goto(`${baseUrl}/communities/${communityId}/info`);
  await page.locator(".community-chat-view-overlay").waitFor();
  await page.locator(".community-chat-view-overlay").click();
  await viewer().waitFor();
  await closeViewerWithEscape();
  await page.locator(".community-chat-row").click({ position: { x: 200, y: 20 } });
  await page.waitForURL(`**/communities/${communityId}/chats/${communityChatId}`);

  // 7. Reduced motion opens and closes without the zoom animation.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`${baseUrl}/chats`);
  await overlay(directId).waitFor();
  await overlay(directId).click();
  await viewer().waitFor();
  assert.equal(
    await image().evaluate((el) => el.getAnimations().length),
    0,
    "reduced motion skips the FLIP animation",
  );
  const reducedBox = await image().boundingBox();
  const reducedWidth = await page.evaluate(() => innerWidth);
  assert.ok(reducedBox, "reduced motion image is laid out immediately");
  assert.ok(
    Math.abs(reducedBox.x + reducedBox.width / 2 - reducedWidth / 2) <= 60,
    "reduced motion opens directly in the enlarged state",
  );
  await page.keyboard.press("Escape");
  await viewer().waitFor({ state: "hidden" });
  await page.emulateMedia({ reducedMotion: "no-preference" });

  // 8. Responsive viewer at the required widths.
  for (const [width, height] of [
    [375, 800],
    [768, 900],
    [1280, 900],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto(`${baseUrl}/chats`);
    await overlay(directId).waitFor();
    await overlay(directId).click();
    await viewer().waitFor();
    await page.waitForTimeout(350);
    const box = await image().boundingBox();
    assert.ok(box, `viewer image is laid out at ${width}px`);
    assert.ok(box.x >= 0 && box.y >= 0, `viewer is not clipped at ${width}px`);
    assert.ok(box.x + box.width <= width + 1, `viewer fits horizontally at ${width}px`);
    assert.ok(box.y + box.height <= height + 1, `viewer fits vertically at ${width}px`);
    const close = await page.locator(".avatar-viewer-close").boundingBox();
    assert.ok(close, `close control is laid out at ${width}px`);
    assert.ok(close.width >= 44 && close.height >= 44, `close control hit target at ${width}px`);
    assert.ok(close.x >= 0 && close.y >= 0, `close control is reachable at ${width}px`);
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true,
      `no horizontal overflow at ${width}px`,
    );
    await closeViewerWithEscape();
  }

  // 9. Viewer chrome resolves theme tokens in light, dark and all six accents.
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${baseUrl}/chats`);
  await overlay(directId).waitFor();
  await overlay(directId).click();
  await viewer().waitFor();
  const accents = [
    "theme-blue",
    "theme-purple",
    "theme-red",
    "theme-orange",
    "theme-yellow",
    "theme-green",
  ];
  for (const theme of ["light", "dark"]) {
    for (const accent of accents) {
      await page.evaluate(
        ([theme, accent]) => {
          const root = document.documentElement;
          if (theme === "dark") root.dataset.theme = "dark";
          else delete root.dataset.theme;
          root.classList.remove(
            ...[
              "theme-blue",
              "theme-purple",
              "theme-red",
              "theme-orange",
              "theme-yellow",
              "theme-green",
            ],
          );
          root.classList.add(accent);
        },
        [theme, accent],
      );
      const chrome = await page.locator(".avatar-viewer-close").evaluate((el) => {
        const style = getComputedStyle(el);
        const root = getComputedStyle(document.documentElement);
        return {
          background: style.backgroundColor,
          color: style.color,
          ring: root.getPropertyValue("--ring").trim(),
          scrim: root.getPropertyValue("--photo-viewer-scrim").trim(),
        };
      });
      assert.notEqual(chrome.background, "rgba(0, 0, 0, 0)", `close background ${theme} ${accent}`);
      assert.notEqual(chrome.color, "rgba(0, 0, 0, 0)", `close foreground ${theme} ${accent}`);
      assert.ok(chrome.ring, `accent ring ${theme} ${accent}`);
      assert.ok(chrome.scrim, `scrim token ${theme} ${accent}`);
    }
  }
  await page.evaluate(() => {
    const root = document.documentElement;
    delete root.dataset.theme;
    root.classList.remove(
      "theme-blue",
      "theme-purple",
      "theme-red",
      "theme-orange",
      "theme-yellow",
      "theme-green",
    );
  });
  await closeViewerWithEscape();

  // 10. Touch swipe still works with the avatar overlay present.
  const mobileContext = await browser.newContext({
    viewport: { width: 375, height: 800 },
    isMobile: true,
    hasTouch: true,
  });
  await mockContext(mobileContext);
  const mobilePage = await mobileContext.newPage();
  mobilePage.setDefaultTimeout(10000);
  await mobilePage.goto(`${baseUrl}/chats`);
  const mobileRow = mobilePage.locator(`[data-chat-id="${directId}"]`);
  await mobileRow.waitFor();
  const swipeBox = await mobileRow.locator(".chat-row-main").boundingBox();
  assert.ok(swipeBox, "mobile row is laid out");
  const cdp = await mobileContext.newCDPSession(mobilePage);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: 320, y: swipeBox.y + 30 }],
  });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: [{ x: 180, y: swipeBox.y + 30 }],
  });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await mobilePage.waitForFunction((id) => {
    const element = document.querySelector(`[data-chat-id="${id}"] .chat-swipe-content`);
    return element && new DOMMatrix(getComputedStyle(element).transform).m41 <= -159;
  }, directId);
  await mobilePage
    .locator(`[data-chat-id="${directId}"] .chat-swipe`)
    .getByRole("button", { name: "Archive", exact: true })
    .waitFor();
  assert.equal(
    await mobilePage.locator("dialog.avatar-viewer").count(),
    0,
    "a swipe does not open the viewer",
  );
  await mobileContext.close();

  assert.deepEqual(errors, [], "no page errors");
  console.log(
    "PASS avatar viewer on list, header, sender and community sidebar; row/header interactions preserved",
  );
} finally {
  await browser.close();
}
