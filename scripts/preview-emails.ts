import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { renderAuthEmail } from "../server/email/templates/index.ts";
import {
  AUTH_EMAIL_TEMPLATES,
  type AuthEmailTemplateId,
  type Locale,
} from "../server/email/types.ts";

interface PreviewEntry {
  id: AuthEmailTemplateId;
  locale: Locale;
  subject: string;
  html: string;
  text: string;
}

const SAMPLE_VARS: Record<AuthEmailTemplateId, Record<string, string>> = {
  magic_link: {
    actionUrl:
      "https://silverchat.online/api/auth/callback?token_hash=sample_magic_hash_0123456789abcdef&type=magiclink",
  },
  signup_link: {
    actionUrl:
      "https://silverchat.online/api/auth/callback?token_hash=sample_signup_hash_0123456789abcdef&type=signup",
  },
  email_change_current: {
    actionUrl:
      "https://silverchat.online/api/auth/callback?token_hash=sample_current_hash_0123456789abcdef&type=email_change&next=%2Fsettings%2Faccount",
    currentEmail: "alex@silverchat.online",
    newEmail: "alex.new@silverchat.online",
  },
  email_change_new: {
    actionUrl:
      "https://silverchat.online/api/auth/callback?token_hash=sample_new_hash_0123456789abcdef&type=email_change&next=%2Fsettings%2Faccount",
    currentEmail: "alex@silverchat.online",
    newEmail: "alex.new@silverchat.online",
  },
  reauthentication: {
    code: "482910",
  },
  security_email_changed: {
    actionUrl: "https://silverchat.online/settings/account",
    currentEmail: "alex@silverchat.online",
    newEmail: "alex.new@silverchat.online",
  },
  security_mfa_enrolled: {
    actionUrl: "https://silverchat.online/settings/security",
  },
  security_mfa_unenrolled: {
    actionUrl: "https://silverchat.online/settings/security",
  },
  security_notice: {
    actionUrl: "https://silverchat.online/settings/security",
    actionName: "session_revoked_notification",
  },
};

function buildGalleryHtml(entries: PreviewEntry[]): string {
  const serialized = JSON.stringify(entries).replace(/</g, "\\u003c");
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <title>SilverChat Auth Emails Preview</title>
  <style>
    :root {
      color-scheme: light dark;
      --bg-light: #eef2f7;
      --bg-dark: #070b12;
      --surface-light: #ffffff;
      --surface-dark: #0f1623;
      --border-light: #cbd5e1;
      --border-dark: #1e293b;
      --text-light: #0f172a;
      --text-dark: #f8fafc;
      --muted-light: #475569;
      --muted-dark: #94a3b8;
      --accent-light: #0066cc;
      --accent-dark: #38bdf8;
      --accent-fg-light: #ffffff;
      --accent-fg-dark: #070b12;
      --target-size: 32px;

      --bg: var(--bg-light);
      --surface: var(--surface-light);
      --border: var(--border-light);
      --text: var(--text-light);
      --muted: var(--muted-light);
      --accent: var(--accent-light);
      --accent-fg: var(--accent-fg-light);
    }
    @media (prefers-color-scheme: dark) {
      :root {
        --bg: var(--bg-dark);
        --surface: var(--surface-dark);
        --border: var(--border-dark);
        --text: var(--text-dark);
        --muted: var(--muted-dark);
        --accent: var(--accent-dark);
        --accent-fg: var(--accent-fg-dark);
      }
    }
    @supports (color: light-dark(white, black)) {
      :root {
        --bg: light-dark(var(--bg-light), var(--bg-dark));
        --surface: light-dark(var(--surface-light), var(--surface-dark));
        --border: light-dark(var(--border-light), var(--border-dark));
        --text: light-dark(var(--text-light), var(--text-dark));
        --muted: light-dark(var(--muted-light), var(--muted-dark));
        --accent: light-dark(var(--accent-light), var(--accent-dark));
        --accent-fg: light-dark(var(--accent-fg-light), var(--accent-fg-dark));
      }
    }
    :root[data-theme="light"] {
      color-scheme: light;
      --bg: var(--bg-light);
      --surface: var(--surface-light);
      --border: var(--border-light);
      --text: var(--text-light);
      --muted: var(--muted-light);
      --accent: var(--accent-light);
      --accent-fg: var(--accent-fg-light);
    }
    :root[data-theme="dark"] {
      color-scheme: dark;
      --bg: var(--bg-dark);
      --surface: var(--surface-dark);
      --border: var(--border-dark);
      --text: var(--text-dark);
      --muted: var(--muted-dark);
      --accent: var(--accent-dark);
      --accent-fg: var(--accent-fg-dark);
    }
    @media (pointer: coarse) {
      :root {
        --target-size: 44px;
      }
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-block-size: 100dvh;
      font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
      line-height: 1.5;
      background: var(--bg);
      color: var(--text);
      overflow-wrap: break-word;
    }
    .shell {
      display: grid;
      grid-template-columns: minmax(220px, 270px) minmax(0, 1fr);
      min-block-size: 100dvh;
    }
    header {
      grid-column: 1 / -1;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      padding: 0.875rem 1.25rem;
      background: var(--surface);
      border-bottom: 1px solid var(--border);
    }
    h1 {
      margin: 0;
      font-size: clamp(1rem, 0.9rem + 0.6vw, 1.25rem);
      letter-spacing: -0.02em;
    }
    .controls {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      align-items: center;
    }
    .seg {
      display: inline-flex;
      flex-wrap: wrap;
      gap: 0.25rem;
      padding: 0.2rem;
      border-radius: 10px;
      border: 1px solid var(--border);
      background: var(--bg);
    }
    button {
      min-block-size: var(--target-size);
      min-inline-size: var(--target-size);
      padding: 0.35rem 0.75rem;
      border: 1px solid transparent;
      border-radius: 8px;
      background: transparent;
      color: var(--text);
      font: inherit;
      font-size: 0.875rem;
      font-weight: 600;
      cursor: pointer;
    }
    button[aria-pressed="true"] {
      background: var(--accent);
      color: var(--accent-fg);
    }
    button:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }
    nav {
      padding: 1rem;
      background: var(--surface);
      border-inline-end: 1px solid var(--border);
      display: flex;
      flex-direction: column;
      gap: 0.35rem;
    }
    nav button {
      text-align: start;
      justify-content: flex-start;
      inline-size: 100%;
    }
    main {
      padding: 1.25rem;
      display: flex;
      flex-direction: column;
      gap: 1rem;
      min-inline-size: 0;
    }
    .meta {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 0.9rem 1.1rem;
    }
    .meta h2 {
      margin: 0 0 0.25rem 0;
      font-size: clamp(1rem, 0.95rem + 0.4vw, 1.15rem);
    }
    .meta p {
      margin: 0;
      color: var(--muted);
      font-size: 0.9rem;
    }
    .stage {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 1rem;
      align-items: start;
    }
    .stage.split {
      grid-template-columns: minmax(0, 1fr) minmax(260px, 380px);
    }
    .frame-wrap {
      display: flex;
      justify-content: center;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 1rem;
      overflow-x: auto;
    }
    iframe {
      border: 1px solid var(--border);
      border-radius: 12px;
      block-size: min(72dvh, 720px);
      inline-size: 100%;
      max-inline-size: var(--frame-width, 620px);
      background: transparent;
    }
    pre {
      margin: 0;
      padding: 1rem;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 14px;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
      font-size: 0.85rem;
      line-height: 1.55;
    }
    @media (max-width: 900px) {
      .shell {
        grid-template-columns: minmax(0, 1fr);
      }
      nav {
        border-inline-end: none;
        border-bottom: 1px solid var(--border);
        flex-direction: row;
        flex-wrap: wrap;
      }
      nav button {
        inline-size: auto;
      }
      .stage.split {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  </style>
</head>
<body>
  <div class="shell">
    <header>
      <h1>SilverChat Auth Email Gallery</h1>
      <div class="controls">
        <div class="seg" role="group" aria-label="Language">
          <button type="button" data-locale="en" aria-pressed="true">EN</button>
          <button type="button" data-locale="es" aria-pressed="false">ES</button>
        </div>
        <div class="seg" role="group" aria-label="Viewport width">
          <button type="button" data-width="620px" aria-pressed="true">Desktop</button>
          <button type="button" data-width="320px" aria-pressed="false">320px</button>
        </div>
        <div class="seg" role="group" aria-label="Theme">
          <button type="button" data-theme-choice="light" aria-pressed="true">Light</button>
          <button type="button" data-theme-choice="dark" aria-pressed="false">Dark</button>
        </div>
        <div class="seg" role="group" aria-label="View mode">
          <button type="button" data-view="split" aria-pressed="true">HTML + Text</button>
          <button type="button" data-view="html" aria-pressed="false">HTML</button>
          <button type="button" data-view="text" aria-pressed="false">Text</button>
        </div>
      </div>
    </header>
    <nav aria-label="Auth email templates" id="template-nav"></nav>
    <main id="main">
      <div class="meta">
        <h2 id="subject"></h2>
        <p id="template-id"></p>
      </div>
      <div class="stage split" id="stage">
        <div class="frame-wrap" id="frame-wrap">
          <iframe id="preview-frame" title="Rendered email HTML preview"></iframe>
        </div>
        <pre id="text-preview"></pre>
      </div>
    </main>
  </div>
  <script>
    const ENTRIES = ${serialized};
    const DARK_OVERRIDE = \`<style data-preview-override>
      html, body, .sc-canvas { background-color: #070B12 !important; color: #F8FAFC !important; }
      .sc-card { background-color: #0F1623 !important; border-color: #1E293B !important; }
      .sc-wordmark, .sc-heading, .sc-strong, .sc-otp { color: #F8FAFC !important; }
      .sc-wordmark-accent, .sc-link { color: #38BDF8 !important; }
      .sc-body { color: #CBD5E1 !important; }
      .sc-muted, .sc-footer { color: #94A3B8 !important; }
      .sc-panel { background-color: #162033 !important; border-color: #27354D !important; }
      .sc-fallback { background-color: #162033 !important; background-image: none !important; border-color: #27354D !important; }
      .sc-fallback-icon { background-color: #0C2340 !important; color: #7DD3FC !important; }
      .sc-safety { background-color: #131C2D !important; border-color: #334155 !important; color: #CBD5E1 !important; }
      .sc-safety-warning { background-color: #291D0B !important; border-color: #D97706 !important; color: #FDE68A !important; }
      .sc-badge-default { background-color: #0C2340 !important; border-color: #1D4ED8 !important; color: #7DD3FC !important; }
      .sc-badge-warning { background-color: #2C1B07 !important; border-color: #D97706 !important; color: #FCD34D !important; }
      .sc-badge-success { background-color: #052E23 !important; border-color: #059669 !important; color: #6EE7B7 !important; }
    </style>\`;
    const LIGHT_OVERRIDE = \`<style data-preview-override>
      @media (prefers-color-scheme: dark) {
        html, body, .sc-canvas { background-color: #EEF2F7 !important; color: #0F172A !important; }
        .sc-card { background-color: #FFFFFF !important; border-color: #D5DEE9 !important; }
        .sc-wordmark, .sc-heading, .sc-strong, .sc-otp { color: #0F172A !important; }
        .sc-wordmark-accent { color: #0084FF !important; }
        .sc-link { color: #0369A1 !important; }
        .sc-body { color: #334155 !important; }
        .sc-muted { color: #64748B !important; }
        .sc-footer { color: #475569 !important; }
        .sc-panel { background-color: #F8FAFC !important; border-color: #E2E8F0 !important; }
        .sc-fallback { background-color: #F8FAFC !important; background-image: linear-gradient(135deg,#F8FAFC 0%,#EFF6FF 100%) !important; border-color: #DBEAFE !important; }
        .sc-fallback-icon { background-color: #E0F2FE !important; color: #0284C7 !important; }
        .sc-safety { background-color: #F8FAFC !important; border-color: #CBD5E1 !important; color: #475569 !important; }
        .sc-safety-warning { background-color: #FFFBEB !important; border-color: #F59E0B !important; color: #92400E !important; }
        .sc-badge-default { background-color: #EFF6FF !important; border-color: #BFDBFE !important; color: #0369A1 !important; }
        .sc-badge-warning { background-color: #FFFBEB !important; border-color: #FDE68A !important; color: #B45309 !important; }
        .sc-badge-success { background-color: #ECFDF5 !important; border-color: #A7F3D0 !important; color: #047857 !important; }
      }
    </style>\`;

    const state = {
      id: ENTRIES[0].id,
      locale: "en",
      width: "620px",
      theme: "light",
      view: "split",
    };

    const nav = document.getElementById("template-nav");
    const uniqueIds = [...new Set(ENTRIES.map((e) => e.id))];
    for (const id of uniqueIds) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = id;
      btn.dataset.template = id;
      btn.addEventListener("click", () => {
        state.id = id;
        render();
      });
      nav.appendChild(btn);
    }

    document.querySelectorAll("[data-locale]").forEach((btn) =>
      btn.addEventListener("click", () => {
        state.locale = btn.dataset.locale;
        render();
      }),
    );
    document.querySelectorAll("[data-width]").forEach((btn) =>
      btn.addEventListener("click", () => {
        state.width = btn.dataset.width;
        render();
      }),
    );
    document.querySelectorAll("[data-theme-choice]").forEach((btn) =>
      btn.addEventListener("click", () => {
        state.theme = btn.dataset.themeChoice;
        render();
      }),
    );
    document.querySelectorAll("[data-view]").forEach((btn) =>
      btn.addEventListener("click", () => {
        state.view = btn.dataset.view;
        render();
      }),
    );

    function render() {
      document.documentElement.dataset.theme = state.theme;
      const entry = ENTRIES.find((e) => e.id === state.id && e.locale === state.locale);
      document.getElementById("subject").textContent = entry.subject;
      document.getElementById("template-id").textContent = \`Template: \${entry.id} · Locale: \${entry.locale}\`;

      const frame = document.getElementById("preview-frame");
      frame.style.setProperty("--frame-width", state.width);
      const override = state.theme === "dark" ? DARK_OVERRIDE : LIGHT_OVERRIDE;
      frame.srcdoc = entry.html.replace("</head>", override + "</head>");

      const textPreview = document.getElementById("text-preview");
      textPreview.textContent = entry.text;

      const frameWrap = document.getElementById("frame-wrap");
      const stage = document.getElementById("stage");
      frameWrap.hidden = state.view === "text";
      textPreview.hidden = state.view === "html";
      stage.classList.toggle("split", state.view === "split");

      document.querySelectorAll("[data-template]").forEach((b) =>
        b.setAttribute("aria-pressed", String(b.dataset.template === state.id)),
      );
      document.querySelectorAll("[data-locale]").forEach((b) =>
        b.setAttribute("aria-pressed", String(b.dataset.locale === state.locale)),
      );
      document.querySelectorAll("[data-width]").forEach((b) =>
        b.setAttribute("aria-pressed", String(b.dataset.width === state.width)),
      );
      document.querySelectorAll("[data-theme-choice]").forEach((b) =>
        b.setAttribute("aria-pressed", String(b.dataset.themeChoice === state.theme)),
      );
      document.querySelectorAll("[data-view]").forEach((b) =>
        b.setAttribute("aria-pressed", String(b.dataset.view === state.view)),
      );
    }

    render();
  </script>
</body>
</html>`;
}

async function main() {
  const entries: PreviewEntry[] = [];
  for (const id of AUTH_EMAIL_TEMPLATES) {
    for (const locale of ["en", "es"] as const) {
      const rendered = renderAuthEmail({
        template: id,
        locale,
        variables: SAMPLE_VARS[id],
      });
      entries.push({
        id,
        locale,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
      });
    }
  }

  const outPath = resolve(".tmp/email-preview/index.html");
  await mkdir(dirname(outPath), { recursive: true });
  await writeFile(outPath, buildGalleryHtml(entries), "utf8");
  console.log(`Generated ${entries.length} email previews at ${outPath}`);
}

await main();
