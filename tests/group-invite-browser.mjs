// Group invite card behavior against mocked BFF/PostgREST/edge boundaries.
import assert from "node:assert/strict";
import { launchBrowser } from "./lib/browser.mjs";

const browser = await launchBrowser({ args: ["--no-sandbox"] });
const baseUrl = process.env.TEST_BASE_URL ?? "http://127.0.0.1:5177";
const uid = (n) => `${String(n).padStart(8, "0")}-5555-4555-8555-555555555555`;

const me = uid(1);
const chatId = uid(900);
const photoToken = "a".repeat(64);
const shortToken = "b".repeat(64);
const noAvatarToken = "c".repeat(64);
const invalidToken = "d".repeat(64);
const retryToken = "e".repeat(64);
const signFailToken = "f".repeat(64);
const imageFailToken = "1".repeat(64);
const revokedJoinToken = "2".repeat(64);
const genericJoinToken = "3".repeat(64);
const longNameToken = "4".repeat(64);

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
const profile = {
  id: me,
  username: "alice",
  display_name: "Alice Rivera",
  avatar_url: null,
  bio: null,
  last_seen_at: now(),
};
const jwt = `${Buffer.from('{"alg":"HS256"}').toString("base64url")}.${Buffer.from(
  JSON.stringify({ sub: me, aal: "aal2", exp: Math.floor(Date.now() / 1000) + 3600 }),
).toString("base64url")}.signature`;

const unbrokenWord = "x".repeat(120);
const longDescription = `Grupo para compartir planes, avisos del barrio y quedadas de fin de semana. Si buscas gente para salir a caminar, organizar una merienda o simplemente charlar un rato, este es tu sitio. También resolvemos dudas sobre el portal vecinal en https://silverchat.online/grupos/amigos-del-barrio/invitacion y mantenemos un tono respetuoso. ${unbrokenWord}`;
const helperText = "Únete a este grupo de SilverChat con el enlace de invitación.";
const invalidText = "Este enlace de invitación no es válido o ha sido revocado.";
const loadErrorText = "No se pudo cargar la invitación al grupo.";
const genericJoinErrorText = "No se pudo unir al grupo. Inténtalo de nuevo.";

const previews = {
  [photoToken]: {
    name: "Amigos del Barrio — Grupo oficial de actividades y planes",
    description: longDescription,
    has_avatar: true,
  },
  [shortToken]: { name: "Grupo corto", description: "Solo una línea.", has_avatar: false },
  [noAvatarToken]: { name: "Sin foto ni descripción", description: "   ", has_avatar: false },
  [signFailToken]: { name: "Foto sin firma", description: null, has_avatar: true },
  [imageFailToken]: { name: "Foto rota", description: null, has_avatar: true },
  [revokedJoinToken]: {
    name: "Invitación revocada al unirse",
    description: null,
    has_avatar: false,
  },
  [genericJoinToken]: { name: "Error genérico al unirse", description: null, has_avatar: false },
  [longNameToken]: { name: `Grupo${"y".repeat(96)}`, description: null, has_avatar: false },
};
const retryPreview = { name: "Grupo de reintento", description: null, has_avatar: false };
const groupPhotoSvg = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#2563eb"/><circle cx="128" cy="128" r="72" fill="#f8fafc"/></svg>',
);

let settings = {
  user_id: me,
  theme: "light",
  accent: "blue",
  language: "es",
  read_receipts_enabled: true,
};
let retryCalls = 0;
const signRequests = [];
const joinRequests = [];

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
    const result = (rows) =>
      fulfill(route, req.headers().accept?.includes("object") ? (rows[0] ?? null) : rows);

    if (path.endsWith("/mock/group-photo.svg")) {
      return route.fulfill({ status: 200, contentType: "image/svg+xml", body: groupPhotoSvg });
    }
    if (path.endsWith("/mock/missing-avatar.svg")) {
      return route.fulfill({ status: 404, contentType: "text/plain", body: "not found" });
    }
    if (path.endsWith("/user")) return fulfill(route, user);
    if (path.endsWith("/profiles")) return fulfill(route, profile);
    if (path.endsWith("/profiles_visible") || path.endsWith("/rpc/read_profiles_visible")) {
      return result([profile]);
    }
    if (path.endsWith("/user_settings")) {
      if (method === "PATCH") return fulfill(route, settings);
      return fulfill(route, settings);
    }
    if (path.endsWith("/app_config"))
      return result([{ key: "avatar_gradient_palette", value: [] }]);
    if (path.endsWith("/chats")) return result([]);
    if (path.endsWith("/user_blocks")) return result([]);

    if (path.endsWith("/functions/v1/sign-channel-media")) {
      const body = req.postDataJSON() ?? {};
      signRequests.push(body);
      if (body.kind === "group_invite_avatar" && body.token === photoToken) {
        return fulfill(route, {
          signedUrl: "https://supabase.test/mock/group-photo.svg",
          expiresIn: 900,
        });
      }
      if (body.kind === "group_invite_avatar" && body.token === imageFailToken) {
        return fulfill(route, {
          signedUrl: "https://supabase.test/mock/missing-avatar.svg",
          expiresIn: 900,
        });
      }
      return fulfill(route, { error: "forbidden" }, 403);
    }

    if (path.includes("/rpc/")) {
      const action = path.split("/").pop();
      const body = req.postDataJSON() ?? {};
      if (action === "get_group_invite_preview") {
        if (body.p_token === retryToken) {
          retryCalls += 1;
          if (retryCalls === 1) {
            return route.fulfill({
              status: 500,
              contentType: "application/json",
              body: JSON.stringify({ message: "preview unavailable" }),
            });
          }
          return fulfill(route, retryPreview);
        }
        return fulfill(route, previews[body.p_token] ?? null);
      }
      if (action === "join_group_via_invite") {
        joinRequests.push(body.p_token);
        if (body.p_token === revokedJoinToken) {
          return fulfill(route, { message: "Invite link is invalid or revoked" }, 400);
        }
        if (body.p_token === genericJoinToken) {
          return fulfill(route, { message: "unexpected failure" }, 400);
        }
        return fulfill(route, chatId);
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
        socket.send(
          JSON.stringify([
            msg.join_ref ?? null,
            msg.ref ?? null,
            msg.topic,
            "phx_reply",
            { status: "ok", response: { postgres_changes: [] } },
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

const context = await browser.newContext({ viewport: { width: 375, height: 812 } });
await mockContext(context);
const page = await context.newPage();
page.setDefaultTimeout(12000);
const pageErrors = [];
page.on("pageerror", (error) => pageErrors.push(error.message));

const card = () => page.locator('[data-slot="card-surface"]');
const heading = () => page.locator("h1");
const description = () => page.locator('[data-slot="group-invite-description"]');
const avatar = () => page.locator('[data-slot="group-invite-avatar"]');
const showMore = () => page.getByRole("button", { name: "Ver más", exact: true });
const showLess = () => page.getByRole("button", { name: "Ver menos", exact: true });
const joinButton = () => page.getByRole("button", { name: "Unirse al grupo", exact: true });
const backButton = () => page.getByRole("button", { name: "Volver a chats", exact: true });

async function gotoInvite(token, expectedHeading) {
  await page.goto(`${baseUrl}/chats/join/${token}`);
  await card().waitFor();
  if (expectedHeading) await heading().filter({ hasText: expectedHeading }).waitFor();
}

async function waitForAvatarFallback(label) {
  await page.waitForFunction(() => {
    const root = document.querySelector('[data-slot="group-invite-avatar"]');
    return !!(root && !root.querySelector("img") && root.querySelector("svg"));
  });
  assert.ok(await avatar().locator("svg").isVisible(), label);
}

async function lineCount(locator) {
  return locator.evaluate((el) => {
    const style = getComputedStyle(el);
    const lineHeight = Number.parseFloat(style.lineHeight);
    return Math.round(el.clientHeight / lineHeight);
  });
}

async function assertNoOverflow(label) {
  const overflow = await page.evaluate(() => ({
    doc: document.documentElement.scrollWidth - window.innerWidth,
    body: document.body.scrollWidth - window.innerWidth,
  }));
  assert.ok(overflow.doc <= 1 && overflow.body <= 1, `${label} has no horizontal overflow`);
}

try {
  // 1. Photo group at phone width: order, image, 3-line clamp, disclosure, copy.
  await gotoInvite(photoToken, "Amigos del Barrio");
  assert.equal(await page.getByText("Invitación al grupo", { exact: true }).count(), 1);
  assert.equal(
    await heading().textContent(),
    "Amigos del Barrio — Grupo oficial de actividades y planes",
  );
  await page.waitForFunction(() => {
    const img = document.querySelector('[data-slot="group-invite-avatar"] img');
    return img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0;
  });
  assert.ok(signRequests.some((b) => b.kind === "group_invite_avatar" && b.token === photoToken));

  const avatarBox = await avatar().boundingBox();
  const headingBox = await heading().boundingBox();
  const descriptionBox = await description().boundingBox();
  const helperBox = await page.getByText(helperText, { exact: true }).boundingBox();
  const actionsBox = await joinButton().boundingBox();
  assert.ok(avatarBox && headingBox && descriptionBox && helperBox && actionsBox);
  assert.ok(avatarBox.y < headingBox.y, "avatar is above the group name");
  assert.ok(headingBox.y < descriptionBox.y, "name is above the description");
  assert.ok(descriptionBox.y < helperBox.y, "description is above helper text");
  assert.ok(helperBox.y < actionsBox.y, "helper text is above actions");
  assert.ok(
    Math.abs(avatarBox.x + avatarBox.width / 2 - 375 / 2) <= 2,
    "avatar is horizontally centered",
  );

  assert.equal(await description().textContent(), longDescription, "full description stays in DOM");
  assert.equal(await lineCount(description()), 3, "phone clamps description to 3 lines");
  const collapsedHeight = await description().evaluate((el) => el.clientHeight);
  assert.ok(
    await description().evaluate((el) => el.scrollHeight > el.clientHeight),
    "remote description is visually clipped",
  );
  assert.equal(await showMore().getAttribute("aria-expanded"), "false");
  const controls = await showMore().getAttribute("aria-controls");
  assert.ok(controls, "disclosure declares the controlled element");
  assert.equal(await description().getAttribute("id"), controls);
  await showMore().focus();
  await page.keyboard.press("Enter");
  assert.equal(await showLess().getAttribute("aria-expanded"), "true");
  assert.ok((await description().evaluate((el) => el.clientHeight)) > collapsedHeight);
  assert.equal(await description().textContent(), longDescription);
  await showLess().click();
  assert.equal(await lineCount(description()), 3, "collapsing restores 3 lines");
  assert.equal(await showMore().getAttribute("aria-expanded"), "false");
  assert.ok(await backButton().isVisible());
  assert.ok(await joinButton().isVisible());
  await assertNoOverflow("375 px photo invite");

  // 2. Line clamp changes by authored width: 768 stays at 3, 1280 drops to 2.
  await page.setViewportSize({ width: 768, height: 900 });
  await page.waitForFunction(() => {
    const el = document.querySelector('[data-slot="group-invite-description"]');
    return (
      el && Math.round(el.clientHeight / Number.parseFloat(getComputedStyle(el).lineHeight)) === 3
    );
  });
  await assertNoOverflow("768 px photo invite");

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.waitForFunction(() => {
    const el = document.querySelector('[data-slot="group-invite-description"]');
    return (
      el && Math.round(el.clientHeight / Number.parseFloat(getComputedStyle(el).lineHeight)) === 2
    );
  });
  assert.equal(await showMore().isVisible(), true);
  await assertNoOverflow("1280 px photo invite");
  await page.setViewportSize({ width: 375, height: 812 });

  // 3. Short description has no toggle; empty description renders no block.
  await gotoInvite(shortToken, "Grupo corto");
  assert.equal(await description().textContent(), "Solo una línea.");
  assert.equal(await showMore().count(), 0, "short description has no disclosure");
  await gotoInvite(noAvatarToken, "Sin foto ni descripción");
  assert.equal(await description().count(), 0, "blank description is omitted");
  assert.equal(await showMore().count(), 0);
  assert.equal(await avatar().locator("img").count(), 0, "no broken image without a photo");
  assert.ok(await avatar().locator("svg").isVisible(), "group icon fallback is visible");
  assert.equal(await page.getByText(helperText, { exact: true }).count(), 1);

  // Long unbroken group name must wrap inside the card at phone width.
  await gotoInvite(longNameToken, "Grupo");
  await assertNoOverflow("375 px unbroken group name");

  // Signing failure and broken signed image both degrade to the group icon.
  const signFailResponse = page.waitForResponse(
    (res) =>
      res.url().endsWith("/functions/v1/sign-channel-media") &&
      (res.request().postData() ?? "").includes(signFailToken) &&
      res.status() === 403,
  );
  await gotoInvite(signFailToken, "Foto sin firma");
  await signFailResponse;
  await waitForAvatarFallback("signing failure keeps the group icon fallback");

  const brokenImageResponse = page.waitForResponse(
    (res) => res.url().endsWith("/mock/missing-avatar.svg") && res.status() === 404,
  );
  await gotoInvite(imageFailToken, "Foto rota");
  await brokenImageResponse;
  await waitForAvatarFallback("broken signed image falls back to the group icon");

  // 4. Invalid link hides join and keeps the way back.
  await gotoInvite(invalidToken);
  assert.equal(await heading().textContent(), "Invitación al grupo");
  assert.ok(await page.getByRole("alert").filter({ hasText: invalidText }).isVisible());
  assert.equal(await joinButton().count(), 0, "invalid link does not offer join");
  assert.ok(await backButton().isVisible());

  // 5. Transport failure shows retry, then recovers without accusing the link.
  await gotoInvite(retryToken);
  const retryAlert = page.getByRole("alert").filter({ hasText: loadErrorText });
  await retryAlert.waitFor();
  assert.equal(await joinButton().count(), 0, "failed preview does not offer join");
  await page.getByRole("button", { name: "Reintentar", exact: true }).click();
  await heading().filter({ hasText: "Grupo de reintento" }).waitFor();
  assert.equal(await joinButton().isVisible(), true);
  assert.ok(await avatar().locator("svg").isVisible(), "fallback remains for a no-photo group");

  // Recognized revocation during join stays translated and removes the join action.
  await gotoInvite(revokedJoinToken, "Invitación revocada");
  await joinButton().click();
  await page.getByRole("alert").filter({ hasText: invalidText }).waitFor();
  assert.equal(await joinButton().count(), 0, "revoked join hides the join action");
  assert.ok(await backButton().isVisible());

  // Unknown join failures show translated generic copy and keep join retryable.
  await gotoInvite(genericJoinToken, "Error genérico");
  await joinButton().click();
  await page.getByRole("alert").filter({ hasText: genericJoinErrorText }).waitFor();
  assert.equal(await joinButton().isVisible(), true, "generic join failure stays retryable");
  assert.equal(await page.getByText("unexpected failure", { exact: true }).count(), 0);

  // 6. Join navigates with the token-scoped chat id.
  await gotoInvite(photoToken, "Amigos del Barrio");
  await joinButton().click();
  await page.waitForURL(`**/chats/${chatId}`);
  assert.ok(joinRequests.includes(photoToken));

  // 7. Light/dark and all six accents keep the card visible without overflow.
  for (const theme of ["light", "dark"]) {
    for (const accent of ["blue", "purple", "red", "orange", "yellow", "green"]) {
      settings = { ...settings, theme, accent };
      await page.setViewportSize({ width: 768, height: 900 });
      await gotoInvite(photoToken, "Amigos del Barrio");
      await page.waitForFunction(
        ({ expectedTheme, expectedAccent }) => {
          const root = document.documentElement;
          const dark = root.getAttribute("data-theme") === "dark";
          return (
            dark === (expectedTheme === "dark") &&
            root.classList.contains(`theme-${expectedAccent}`)
          );
        },
        { expectedTheme: theme, expectedAccent: accent },
      );
      assert.ok(await card().isVisible(), `${theme}/${accent} card is visible`);
      assert.ok(await heading().isVisible(), `${theme}/${accent} heading is visible`);
      await assertNoOverflow(`${theme}/${accent} 768 px`);
    }
  }

  assert.deepEqual(pageErrors, [], "no page errors during invite flows");
  console.log("PASS group-invite-browser");
} finally {
  await browser.close();
}
