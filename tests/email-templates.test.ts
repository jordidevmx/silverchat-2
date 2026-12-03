import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, test } from "node:test";
import { renderEmailLayout } from "../server/email/brand.ts";
import { escapeHtml, sanitizeHttpUrl } from "../server/email/escape.ts";
import { EMAIL_COPY } from "../server/email/i18n.ts";
import { createEmailProvider } from "../server/email/providers/index.ts";
import { renderAuthEmail } from "../server/email/templates/index.ts";
import { AUTH_EMAIL_TEMPLATES } from "../server/email/types.ts";

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});

test("escapeHtml encodes all HTML-sensitive characters", () => {
  assert.equal(
    escapeHtml(`<script>"alert('xss')" & test</script>`),
    "&lt;script&gt;&quot;alert(&#39;xss&#39;)&quot; &amp; test&lt;/script&gt;",
  );
});

test("sanitizeHttpUrl accepts http/https URLs and rejects unsafe schemes or control chars", () => {
  assert.equal(
    sanitizeHttpUrl("https://silverchat.online/api/auth/callback?token_hash=abc&type=magiclink"),
    "https://silverchat.online/api/auth/callback?token_hash=abc&type=magiclink",
  );
  assert.throws(() => sanitizeHttpUrl("javascript:alert(1)"));
  assert.throws(() => sanitizeHttpUrl("data:text/html,<script>alert(1)</script>"));
  assert.throws(() => sanitizeHttpUrl("https://silverchat.online/a\nb"));
  assert.throws(() => sanitizeHttpUrl("https://silverchat.online/a\tb"));
  assert.throws(() => sanitizeHttpUrl("https://silverchat.online/a\u0000b"));
  assert.throws(() => sanitizeHttpUrl("not a url"));
});

test("renderEmailLayout builds responsive, dark-mode and forced-colors compliant HTML without SVG", () => {
  const html = renderEmailLayout({
    locale: "es",
    title: "Inicia sesión en SilverChat",
    preheader: "Tu enlace mágico expira en 10 minutos.",
    badge: "INICIO DE SESIÓN",
    tone: "default",
    heading: "Inicia sesión en SilverChat",
    paragraphs: ["Haz clic en el botón para continuar."],
    cta: {
      label: "Continuar a SilverChat",
      url: "https://silverchat.online/api/auth/callback?token_hash=xyz&type=magiclink",
      fallbackText: "También puedes abrir {link} en tu navegador.",
      fallbackLinkText: "este enlace de confirmación",
    },
    expiryNote: "Este enlace expira en 10 minutos.",
    safetyNote: "Si no solicitaste esto, puedes ignorar este correo.",
    footer: "SilverChat · Mensajería con privacidad primero",
  });

  assert.ok(html.includes('<html lang="es"'));
  assert.ok(html.includes('<meta name="color-scheme" content="light dark">'));
  assert.ok(html.includes("@media (prefers-color-scheme: dark)"));
  assert.ok(html.includes("@media (forced-colors: active)"));
  assert.ok(html.includes("@media only screen and (max-width: 480px)"));
  assert.ok(html.includes("overflow-wrap:break-word"));
  assert.ok(html.includes("min-height: 44px"));
  assert.ok(html.includes("color:#0369A1;"), "fallback link uses >= 4.5:1 light-mode contrast");
  assert.ok(html.includes("color:#475569;"), "footer uses >= 4.5:1 light-mode contrast");
  assert.ok(html.includes("sc-fallback"), "fallback panel is rendered");
  assert.ok(html.includes("También puedes abrir "), "fallback keeps the explanatory sentence");
  assert.ok(
    html.includes(">este enlace de confirmación</a>"),
    "fallback shows a short link label instead of the raw URL",
  );
  assert.ok(
    html.includes(
      'href="https://silverchat.online/api/auth/callback?token_hash=xyz&amp;type=magiclink"',
    ),
    "fallback link keeps the real target",
  );
  assert.ok(
    !html.includes(">https://silverchat.online/api/auth/callback?token_hash=xyz"),
    "raw URL is not visible",
  );
  assert.ok(!html.includes("<svg"));
  assert.ok(html.includes("Silver") && html.includes("Chat"));
});

test("renderEmailLayout rejects CTA fallback copy without a {link} placeholder", () => {
  assert.throws(
    () =>
      renderEmailLayout({
        locale: "en",
        title: "Test",
        preheader: "Test",
        badge: "Test",
        tone: "default",
        heading: "Test",
        paragraphs: ["Test"],
        cta: {
          label: "Continue",
          url: "https://silverchat.online/test",
          fallbackText: "Open the link.",
          fallbackLinkText: "this link",
        },
        safetyNote: "Test",
        footer: "Test",
      }),
    /\{link\}/,
  );
});

test("EMAIL_COPY covers every template id in both en and es", () => {
  for (const locale of ["en", "es"] as const) {
    for (const templateId of AUTH_EMAIL_TEMPLATES) {
      const entry = EMAIL_COPY[locale][templateId];
      assert.ok(entry.subject.length > 0, `${locale}.${templateId}.subject`);
      assert.ok(entry.heading.length > 0, `${locale}.${templateId}.heading`);
      assert.ok(entry.badge.length > 0, `${locale}.${templateId}.badge`);
      assert.ok(entry.safetyNote.length > 0, `${locale}.${templateId}.safetyNote`);
      if (entry.ctaLabel) {
        assert.ok(entry.fallbackText?.includes("{link}"), `${locale}.${templateId}.fallbackText`);
        assert.ok(entry.fallbackLinkText, `${locale}.${templateId}.fallbackLinkText`);
      }
    }
  }
});

test("renderAuthEmail renders every template in en and es with HTML, plain text, and XSS escaping", () => {
  const sampleUrl = "https://silverchat.online/api/auth/callback?token_hash=tok123&type=magiclink";
  for (const locale of ["en", "es"] as const) {
    for (const template of AUTH_EMAIL_TEMPLATES) {
      const rendered = renderAuthEmail({
        template,
        locale,
        variables: {
          actionUrl: sampleUrl,
          code: "482910",
          currentEmail: "old+<script>@example.test",
          newEmail: 'new+"boss"@example.test',
          actionName: "email_changed_notification",
        },
      });
      assert.ok(rendered.subject.length > 0, `${locale}.${template} subject`);
      assert.ok(rendered.html.includes(`<html lang="${locale}"`), `${locale}.${template} lang`);
      assert.ok(rendered.text.length > 20, `${locale}.${template} text`);
      assert.ok(!rendered.html.includes("<script>"), `${locale}.${template} escaped script`);

      if (template !== "reauthentication") {
        assert.ok(rendered.html.includes("sc-fallback"), `${locale}.${template} fallback panel`);
        assert.ok(
          rendered.html.includes(locale === "es" ? ">este enlace" : ">this "),
          `${locale}.${template} fallback link text`,
        );
        assert.ok(
          !rendered.html.includes(`>${sampleUrl}</a>`),
          `${locale}.${template} raw URL is not visible`,
        );
      }

      if (
        template === "magic_link" ||
        template === "signup_link" ||
        template === "email_change_current" ||
        template === "email_change_new"
      ) {
        assert.ok(rendered.html.includes("https://silverchat.online/api/auth/callback"));
        assert.ok(rendered.text.includes("https://silverchat.online/api/auth/callback"));
        assert.ok(
          rendered.text.includes(locale === "es" ? "10 minutos" : "10 minutes"),
          `${locale}.${template} expiry`,
        );
      }
      if (template === "reauthentication") {
        assert.ok(rendered.html.includes("482910"));
        assert.ok(rendered.text.includes("482910"));
      }
      if (template === "email_change_current" || template === "email_change_new") {
        assert.ok(rendered.html.includes("new+&quot;boss&quot;@example.test"));
      }
    }
  }
});

test("renderAuthEmail rejects missing required actionUrl or code", () => {
  assert.throws(() => renderAuthEmail({ template: "magic_link", locale: "en", variables: {} }));
  assert.throws(() =>
    renderAuthEmail({ template: "reauthentication", locale: "es", variables: {} }),
  );
});

test("createEmailProvider defaults to console and writes outbox files when configured as file", async () => {
  const consoleProvider = createEmailProvider({});
  assert.equal(consoleProvider.name, "console");
  const consoleResult = await consoleProvider.send({
    to: "user@example.test",
    subject: "Test",
    html: "<p>Hello</p>",
    text: "Hello",
  });
  assert.equal(consoleResult.provider, "console");
  assert.ok(consoleResult.id.length > 0);

  const outboxDir = await mkdtemp(join(tmpdir(), "silverchat-outbox-"));
  try {
    const fileProvider = createEmailProvider({
      EMAIL_PROVIDER: "file",
      EMAIL_OUTBOX_DIR: outboxDir,
    });
    assert.equal(fileProvider.name, "file");
    const result = await fileProvider.send({
      to: "user@example.test",
      subject: "Magic Link",
      html: "<html><body>Link</body></html>",
      text: "Link",
    });
    assert.equal(result.provider, "file");
    const entries = await readdir(outboxDir);
    assert.ok(entries.some((name) => name.endsWith(".html")));
    assert.ok(entries.some((name) => name.endsWith(".json")));
    const jsonName = entries.find((name) => name.endsWith(".json"));
    assert.ok(jsonName);
    const meta = JSON.parse(await readFile(join(outboxDir, jsonName), "utf8"));
    assert.equal(meta.to, "user@example.test");
    assert.equal(meta.subject, "Magic Link");
  } finally {
    await rm(outboxDir, { recursive: true, force: true });
  }
});

test("resend adapter posts standard payload and propagates non-2xx failure", async () => {
  assert.throws(() => createEmailProvider({ EMAIL_PROVIDER: "resend" }), /RESEND_API_KEY/);

  let capturedAuth = "";
  let capturedBody: Record<string, unknown> = {};
  globalThis.fetch = async (input, init) => {
    assert.equal(String(input), "https://api.resend.com/emails");
    capturedAuth = new Headers(init?.headers).get("authorization") ?? "";
    capturedBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return new Response(JSON.stringify({ id: "re_123" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  const provider = createEmailProvider({
    EMAIL_PROVIDER: "resend",
    RESEND_API_KEY: "re_test_secret",
    EMAIL_FROM: "SilverChat <no-reply@silverchat.online>",
    EMAIL_REPLY_TO: "support@silverchat.online",
  });
  const sent = await provider.send({
    to: "person@example.test",
    subject: "Welcome",
    html: "<p>Hi</p>",
    text: "Hi",
    tags: [{ name: "template", value: "signup_link" }],
  });
  assert.equal(capturedAuth, "Bearer re_test_secret");
  assert.equal(capturedBody.from, "SilverChat <no-reply@silverchat.online>");
  assert.equal(capturedBody.reply_to, "support@silverchat.online");
  assert.deepEqual(capturedBody.to, ["person@example.test"]);
  assert.equal(sent.id, "re_123");
  assert.equal(sent.provider, "resend");

  globalThis.fetch = async () => new Response("rate limited", { status: 429 });
  await assert.rejects(
    provider.send({ to: "person@example.test", subject: "Welcome", html: "<p>Hi</p>", text: "Hi" }),
    /429/,
  );
});
