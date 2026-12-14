// Real browser verification of the consent-first media recovery flow:
// - A prompt/unknown permission opens the friendly consent card BEFORE any
//   getUserMedia; one click on "Use microphone" asks the browser (fake media
//   UI auto-allows) and the call resumes to outgoing ringing, no second click.
// - The combo button asks for both devices in ONE getUserMedia call and the
//   resumed start_call RPC carries p_type "video".
// - An Android UA emulated on a desktop platform still shows Windows/desktop
//   guidance (navigator.platform wins over the emulated UA).
// - The guide renders without horizontal overflow at 375/768/1280, in light
//   and dark themes with accents, and keeps heading focus + keyboard reach.
import assert from "node:assert/strict";
import { launchBrowser } from "./lib/browser.mjs";

const baseUrl = process.env.UI_BASE_URL ?? process.env.TEST_BASE_URL ?? "http://127.0.0.1:5175";
const uid = (n) => `${String(n).padStart(8, "0")}-3333-4333-8333-333333333333`;
const me = uid(1);
const angie = uid(2);
const directChatId = uid(100);
const callId = uid(500);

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
    id: angie,
    username: "angie",
    display_name: "Angie",
    avatar_url: null,
    last_seen_at: new Date().toISOString(),
  },
];

const jwt = `${Buffer.from('{"alg":"HS256"}').toString("base64url")}.${Buffer.from(
  JSON.stringify({ sub: me, aal: "aal2", exp: Math.floor(Date.now() / 1000) + 3600 }),
).toString("base64url")}.signature`;

const nowIso = new Date().toISOString();
const chatRow = {
  id: directChatId,
  type: "direct",
  name: null,
  direct_pair_key: `${me}::${angie}`,
  status: "active",
  avatar_url: null,
  only_admins_can_send: false,
  community_id: null,
  created_by: me,
  created_at: "2020-01-01T00:00:00Z",
  description: null,
  last_message_id: null,
  last_message_at: nowIso,
  last_message_preview: "Hello!",
};

const callRow = {
  id: callId,
  chat_id: directChatId,
  type: "voice",
  livekit_room_name: `call_${callId}`,
  initiator_id: me,
  status: "ringing",
  decline_reason: null,
};

const ANDROID_UA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Mobile Safari/537.36";

const response = (route, body, status = 200) =>
  route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });

const startCallBodies = [];

async function setupContext(context) {
  // Count and record real getUserMedia calls (fake device flag below makes
  // the browser answer with a synthetic capture stream). The fake permission
  // UI flag pre-grants the permission state, so the Permissions API is stubbed
  // to "prompt" until the first successful getUserMedia flips it to "granted"
  // — the same transition a real browser makes when the user clicks Allow.
  await context.addInitScript(() => {
    window.__gumCalls = [];
    let mediaState = "prompt";
    const media = navigator.mediaDevices;
    const original = media.getUserMedia.bind(media);
    media.getUserMedia = async (constraints) => {
      window.__gumCalls.push(constraints);
      const stream = await original(constraints);
      mediaState = "granted";
      return stream;
    };
    const originalQuery = navigator.permissions.query.bind(navigator.permissions);
    navigator.permissions.query = async (descriptor) => {
      if (descriptor.name === "microphone" || descriptor.name === "camera") {
        return { state: mediaState, addEventListener() {}, removeEventListener() {} };
      }
      return originalQuery(descriptor);
    };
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
    const single = req.headers().accept?.includes("vnd.pgrst.object+json");
    const reply = (rows) =>
      single
        ? response(route, Array.isArray(rows) ? (rows[0] ?? null) : rows)
        : response(route, rows);

    if (p.endsWith("/user")) return response(route, user);
    if (p.endsWith("/rpc/get_chat_messages")) return response(route, []);
    if (p.endsWith("/rpc/answerable_incoming_calls")) return response(route, []);
    if (p.endsWith("/rpc/mark_chat_as_read")) return response(route, null);
    if (p.endsWith("/rpc/list_calls") || p.endsWith("/calls")) {
      const idParam = url.searchParams.get("id");
      if (idParam?.startsWith("eq.")) return reply(idParam.slice(3) === callId ? [callRow] : []);
      return reply([]);
    }
    if (p.endsWith("/rpc/start_call")) {
      startCallBodies.push(req.postDataJSON());
      return response(route, callId);
    }
    if (p.endsWith("/user_settings")) {
      return response(route, {
        user_id: me,
        language: "en",
        theme: "dark",
        accent: "green",
        read_receipts_enabled: true,
        notifications_enabled: true,
        notification_sound_enabled: false,
        notification_previews_enabled: true,
      });
    }
    if (
      p.endsWith("/user_devices") ||
      p.endsWith("/devices") ||
      p.endsWith("/stories") ||
      p.endsWith("/channel_follows") ||
      p.endsWith("/user_blocks") ||
      p.endsWith("/communities") ||
      p.endsWith("/community_members")
    ) {
      return reply([]);
    }
    if (p.endsWith("/profiles")) return response(route, profiles[0]);
    if (p.endsWith("/profiles_visible") || p.endsWith("/rpc/read_profiles_visible")) {
      return reply(profiles);
    }
    if (p.endsWith("/chats")) {
      const idParam = url.searchParams.get("id");
      if (idParam?.startsWith("eq.")) {
        return reply(idParam.slice(3) === directChatId ? [chatRow] : []);
      }
      return reply([chatRow]);
    }
    if (p.endsWith("/chat_members")) {
      return reply([
        {
          chat_id: directChatId,
          user_id: me,
          role: "member",
          joined_at: "2020-01-01T00:00:00Z",
          manually_unread: false,
        },
        {
          chat_id: directChatId,
          user_id: angie,
          role: "member",
          joined_at: "2020-01-01T00:00:00Z",
          manually_unread: false,
        },
      ]);
    }
    return reply([]);
  });
}

async function openChat(page) {
  await page.goto(`${baseUrl}/chats/${directChatId}`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".conversation-header", { timeout: 20_000 });
}

async function startVoiceCall(page) {
  await page.locator('button[aria-label="Start voice call"]').first().click();
}

const browser = await launchBrowser({
  args: [
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
    "--autoplay-policy=no-user-gesture-required",
  ],
});
const consoleErrors = [];
try {
  // Scenario A: consent card first, one click, call resumes on its own.
  const contextA = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await setupContext(contextA);
  const pageA = await contextA.newPage();
  pageA.on("pageerror", (error) => consoleErrors.push(`A: ${error.message}`));
  await openChat(pageA);
  await startVoiceCall(pageA);
  await pageA.waitForSelector('h2:has-text("Do you want people to hear you in the call?")', {
    timeout: 10_000,
  });
  assert.equal(
    await pageA.evaluate(() => window.__gumCalls.length),
    0,
    "The consent card must appear before any getUserMedia call",
  );
  assert.ok(
    (await pageA.locator('button:has-text("Use microphone and camera")').count()) >= 1,
    "The combo option must be offered",
  );
  await pageA.locator('.call-media-guide-primary:has-text("Use microphone")').click();
  // Fake permission UI auto-allows; the repair succeeds and the pending call
  // resumes without a second click (sound check 3s + success pause 2s).
  await pageA.waitForSelector('text="Calling…"', { timeout: 20_000 });
  assert.ok(
    await pageA.evaluate(() => window.__gumCalls.length >= 1),
    "The consent click must call getUserMedia",
  );
  assert.equal(startCallBodies.length, 1);
  assert.equal(startCallBodies[0].p_type, "voice");
  await contextA.close();

  // Scenario B: combo asks once for both devices and resumes as video.
  const contextB = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await setupContext(contextB);
  const pageB = await contextB.newPage();
  pageB.on("pageerror", (error) => consoleErrors.push(`B: ${error.message}`));
  await openChat(pageB);
  await startVoiceCall(pageB);
  await pageB.waitForSelector('h2:has-text("Do you want people to hear you in the call?")', {
    timeout: 10_000,
  });
  await pageB.locator('button:has-text("Use microphone and camera")').click();
  await pageB.waitForSelector('text="Calling…"', { timeout: 20_000 });
  const gumB = await pageB.evaluate(() => window.__gumCalls);
  assert.deepEqual(gumB[0], { audio: true, video: true });
  assert.equal(startCallBodies.length, 2);
  assert.equal(startCallBodies[1].p_type, "video");
  await contextB.close();

  // Scenario C: emulated Android UA on a desktop platform keeps Windows steps.
  const contextC = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    userAgent: ANDROID_UA,
  });
  await setupContext(contextC);
  await contextC.addInitScript(() => {
    const original = navigator.permissions.query.bind(navigator.permissions);
    navigator.permissions.query = async (descriptor) => {
      if (descriptor.name === "microphone") {
        return { state: "denied", addEventListener() {}, removeEventListener() {} };
      }
      return original(descriptor);
    };
  });
  const pageC = await contextC.newPage();
  pageC.on("pageerror", (error) => consoleErrors.push(`C: ${error.message}`));
  await openChat(pageC);
  await startVoiceCall(pageC);
  await pageC.waitForSelector('h2:has-text("Your microphone is blocked")', { timeout: 10_000 });
  const focusedTag = await pageC.evaluate(() => document.activeElement?.tagName);
  assert.equal(focusedTag, "H2", "The guide heading keeps focus for screen readers");
  const guidanceC = await pageC.locator(".call-media-guide-guidance").textContent();
  assert.ok(
    guidanceC.includes("Select the lock icon next to the address."),
    `Desktop steps must win over the emulated Android UA, got: ${guidanceC}`,
  );
  await pageC.locator(".call-media-guide-more summary").click();
  const detailsC = await pageC.locator(".call-media-guide-details").textContent();
  assert.ok(detailsC.includes("windows"), `System row must report windows, got: ${detailsC}`);

  // Scenario D: responsive widths, themes and keyboard reach on the open guide.
  for (const width of [375, 768, 1280]) {
    await pageC.setViewportSize({ width, height: 800 });
    const metrics = await pageC.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      guide: document.querySelector(".call-media-guide")?.getBoundingClientRect().width ?? 0,
    }));
    assert.ok(
      metrics.scrollWidth <= metrics.innerWidth + 1,
      `No horizontal overflow at ${width}px (${metrics.scrollWidth} > ${metrics.innerWidth})`,
    );
    assert.ok(metrics.guide > 0 && metrics.guide <= width, `Guide fits ${width}px`);
  }
  for (const theme of ["dark", "light"]) {
    await pageC.evaluate((t) => {
      document.documentElement.dataset.theme = t;
      document.documentElement.classList.remove("theme-green", "theme-purple", "theme-yellow");
      document.documentElement.classList.add(t === "dark" ? "theme-purple" : "theme-yellow");
    }, theme);
    const colors = await pageC.evaluate(() => {
      const title = document.querySelector(".call-media-guide-title");
      const card = document.querySelector(".call-media-guide");
      return {
        title: getComputedStyle(title).color,
        card: getComputedStyle(card).backgroundColor,
      };
    });
    assert.ok(colors.title.length > 0 && colors.card.length > 0, `${theme} colors resolve`);
  }
  let reachable = false;
  for (let i = 0; i < 12 && !reachable; i++) {
    await pageC.keyboard.press("Tab");
    reachable = await pageC.evaluate(() =>
      Boolean(document.activeElement?.closest(".call-media-guide-actions")),
    );
  }
  assert.ok(reachable, "Keyboard Tab reaches the guide actions");
  await contextC.close();

  assert.deepEqual(consoleErrors, [], `Unexpected page errors: ${consoleErrors.join("; ")}`);
  console.log("ALL CALL MEDIA RECOVERY BROWSER ASSERTIONS PASSED");
} finally {
  await browser.close();
}
