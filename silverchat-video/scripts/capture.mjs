// Captures the real SilverChat UI against the in-process mock backend.
// Usage: node silverchat-video/scripts/capture.mjs [--only name1,name2] [--orientation desktop|mobile]
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launchBrowser } from "../../tests/lib/browser.mjs";
import { installMockBackend } from "./mock/backend.mjs";
import { FIXED_DEVICE_ID, IDS } from "./mock/seed.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(here, "..");
const baseUrl = process.env.UI_BASE_URL ?? "http://127.0.0.1:5173";
const args = process.argv.slice(2);
const readArg = (name) => {
  const eq = args.find((a) => a.startsWith(`${name}=`));
  if (eq) return eq.slice(name.length + 1);
  const idx = args.indexOf(name);
  if (idx >= 0 && args[idx + 1] && !args[idx + 1].startsWith("--")) return args[idx + 1];
  return null;
};
const onlyArg = readArg("--only");
const only = onlyArg
  ? new Set(
      onlyArg
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    )
  : null;
const orientationArg = readArg("--orientation");

const ORIENTATIONS = [
  {
    key: "desktop",
    dir: "desktop",
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 2,
    isMobile: false,
    hasTouch: false,
  },
  {
    key: "mobile",
    dir: "mobile",
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
  },
];

const FREEZE_CSS = `
*, *::before, *::after {
  animation-duration: 0s !important;
  animation-delay: 0s !important;
  animation-iteration-count: 1 !important;
  transition-duration: 0s !important;
  transition-delay: 0s !important;
  caret-color: transparent !important;
  scroll-behavior: auto !important;
}
::-webkit-scrollbar { width: 0 !important; height: 0 !important; }
* { scrollbar-width: none !important; }
`;

function initScriptFactory() {
  return function init({ theme, accent, userId, fixedDeviceId, cid, draft }) {
    try {
      const ls = window.localStorage;
      ls.setItem("silverchat_theme", theme);
      ls.setItem("silverchat_accent", accent);
      ls.setItem("silverchat_language", "es");
      ls.setItem("silverchat_device_id", fixedDeviceId);
      ls.setItem("silverchat_notif_prompt_dismissed", "true");
      ls.setItem(`silverchat_community_expanded_${cid}`, "true");
      const draftKeys = [];
      for (let i = 0; i < ls.length; i++) {
        const key = ls.key(i);
        if (key?.startsWith("silverchat_draft_")) draftKeys.push(key);
      }
      for (const key of draftKeys) ls.removeItem(key);
      if (draft) {
        ls.setItem(
          `silverchat_draft_${draft.chatId}`,
          JSON.stringify({
            text: draft.text,
            mediaUrls: [],
            replyToId: null,
            updatedAt: draft.updatedAt,
            ownerId: userId,
          }),
        );
      }
    } catch {
      /* storage unavailable on about:blank */
    }
    try {
      const permissions = navigator.permissions;
      if (permissions?.query) {
        const original = permissions.query.bind(permissions);
        permissions.query = (descriptor) => {
          if (descriptor?.name === "microphone" || descriptor?.name === "camera") {
            return Promise.resolve({
              state: "granted",
              addEventListener() {},
              removeEventListener() {},
            });
          }
          return original(descriptor);
        };
      }
    } catch {
      /* ignore */
    }
    try {
      const fakeTrack = {
        kind: "audio",
        enabled: true,
        id: "fake-track",
        label: "Fake device",
        stop() {},
        getSettings() {
          return {};
        },
      };
      const fakeStream = {
        getTracks: () => [fakeTrack],
        getAudioTracks: () => [fakeTrack],
        getVideoTracks: () => [fakeTrack],
      };
      Object.defineProperty(navigator, "mediaDevices", {
        configurable: true,
        value: {
          getUserMedia: async () => fakeStream,
          enumerateDevices: async () => [],
          addEventListener() {},
          removeEventListener() {},
        },
      });
    } catch {
      /* ignore */
    }
  };
}

const scrollMessagesTop = async (page) => {
  await page.evaluate(() => {
    const list = document.querySelector(".message-list");
    if (list) list.scrollTop = 0;
  });
};

const scrollToMessage =
  (key, offset = 18) =>
  async (page, { backend }) => {
    const id = backend.messageIds[key];
    await page.evaluate(
      ({ id, offset }) => {
        const list = document.querySelector(".message-list");
        const el = document.querySelector(`[data-message-id="${id}"]`);
        if (!list || !el) return;
        const lr = list.getBoundingClientRect();
        const er = el.getBoundingClientRect();
        list.scrollTop += er.top - lr.top - offset;
      },
      { id, offset },
    );
  };

const scrollSelectorToCenter = (selector) => async (page) => {
  await page.evaluate((selector) => {
    const el = document.querySelector(selector);
    if (el) el.scrollIntoView({ block: "center" });
  }, selector);
};

async function waitForChatReady(page, { minMessages = 1 } = {}) {
  await page.locator(".message-list").waitFor({ state: "visible", timeout: 30000 });
  await page.waitForFunction(
    (minMessages) => {
      if (document.querySelector(".message-loading")) return false;
      const rows = document.querySelectorAll("[data-message-id]");
      return rows.length >= minMessages && rows.length > 0;
    },
    minMessages,
    { timeout: 30000 },
  );
  await page
    .locator('[data-slot="conversation-encryption-pill"]')
    .waitFor({ state: "attached", timeout: 20000 });
}

async function waitForStableImages(page, timeout = 5000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const allLoaded = await page
      .evaluate(() => {
        const imgs = [...document.images].filter((img) => {
          const r = img.getBoundingClientRect();
          return (
            r.width > 0 &&
            r.height > 0 &&
            r.bottom > 0 &&
            r.right > 0 &&
            r.top < window.innerHeight &&
            r.left < window.innerWidth
          );
        });
        return imgs.every((img) => img.complete && img.naturalWidth > 0);
      })
      .catch(() => true);
    if (allLoaded) return;
    await page.waitForTimeout(120);
  }
}

async function findBrokenVisibleImages(page) {
  return page
    .evaluate(() =>
      [...document.images]
        .filter((img) => {
          const r = img.getBoundingClientRect();
          return (
            img.complete &&
            img.naturalWidth === 0 &&
            r.width > 0 &&
            r.height > 0 &&
            r.bottom > 0 &&
            r.right > 0 &&
            r.top < window.innerHeight &&
            r.left < window.innerWidth
          );
        })
        .map((img) => img.currentSrc || img.src),
    )
    .catch(() => []);
}

const draftFor = (text) => ({
  chatId: IDS.yolandaChat,
  text,
  updatedAt: new Date().toISOString(),
});

// ---- Screens ----
const screens = [
  // ============ A. Settings (light) ============
  {
    name: "settings-appearance-light",
    path: "/settings/appearance",
    theme: "light",
    run: async (page) => {
      await page.locator(".theme-options").waitFor({ state: "visible", timeout: 25000 });
      await page.waitForFunction(
        () => {
          const btn = document.querySelector(".theme-options button");
          const accent = document.querySelector(".accent-options button");
          return btn && !btn.disabled && accent && !accent.disabled;
        },
        null,
        { timeout: 25000 },
      );
      await page.waitForTimeout(400);
    },
  },
  {
    name: "settings-appearance-backgrounds-light",
    path: "/settings/appearance",
    theme: "light",
    run: async (page) => {
      await page.locator(".theme-options").waitFor({ state: "visible", timeout: 25000 });
      await page.waitForFunction(
        () => {
          const btn = document.querySelector(".theme-options button");
          return btn && !btn.disabled && document.querySelector(".background-options");
        },
        null,
        { timeout: 25000 },
      );
      await page.waitForTimeout(300);
    },
    finalize: scrollSelectorToCenter("#chat-background-help"),
  },
  {
    name: "settings-account-light",
    path: "/settings/account",
    theme: "light",
    run: async (page) => {
      await page.locator(".profile-card").waitFor({ state: "visible", timeout: 25000 });
      await page.waitForTimeout(500);
    },
  },
  {
    name: "settings-security-light",
    path: "/settings/security",
    theme: "light",
    run: async (page) => {
      await page.locator(".security-summary-list").waitFor({ state: "visible", timeout: 25000 });
      await page.locator("#two-factor .status-badge").waitFor({ state: "visible", timeout: 25000 });
      await page.waitForTimeout(450);
    },
  },
  {
    name: "settings-backup-codes-light",
    path: "/settings/security",
    theme: "light",
    run: async (page) => {
      await page.locator(".security-summary-list").waitFor({ state: "visible", timeout: 25000 });
      await page.locator("#two-factor .status-badge").waitFor({ state: "visible", timeout: 25000 });
      await page.waitForTimeout(250);
      await page.locator("#two-factor button").first().click();
      await page
        .locator(".code-inputs input")
        .first()
        .waitFor({ state: "visible", timeout: 10000 });
      await page.locator(".code-inputs input").first().fill("123456");
      await page.locator('.security-dialog-form button[type="submit"]').click();
      await page.locator(".backup-grid code").first().waitFor({ state: "visible", timeout: 15000 });
      await page.waitForFunction(
        () => document.querySelectorAll(".backup-grid code").length >= 10,
        null,
        { timeout: 15000 },
      );
      await page.waitForTimeout(450);
    },
  },
  {
    name: "settings-devices-light",
    path: "/settings/devices",
    theme: "light",
    run: async (page) => {
      await page.locator(".device-row").first().waitFor({ state: "visible", timeout: 25000 });
      await page.waitForFunction(() => document.querySelectorAll(".device-row").length >= 3, null, {
        timeout: 25000,
      });
      await page.waitForTimeout(350);
    },
  },
  {
    name: "settings-storage-light",
    path: "/settings/storage",
    theme: "light",
    run: async (page) => {
      await page.locator(".storage-total h2").waitFor({ state: "visible", timeout: 25000 });
      await page.waitForTimeout(450);
    },
  },
  {
    name: "settings-privacy-light",
    path: "/settings/privacy",
    theme: "light",
    run: async (page) => {
      await page.locator(".settings-card").first().waitFor({ state: "visible", timeout: 25000 });
      await page.waitForFunction(
        () =>
          document.querySelectorAll(".toggle-row [role='switch'], .toggle-row button").length >= 1,
        null,
        { timeout: 25000 },
      );
      await page.waitForTimeout(400);
    },
  },
  {
    name: "settings-blocked-light",
    path: "/settings/privacy/blocked",
    theme: "light",
    run: async (page) => {
      await page.locator(".contact-row").first().waitFor({ state: "visible", timeout: 25000 });
      await page.waitForTimeout(450);
    },
  },
  {
    name: "settings-notifications-light",
    path: "/settings/notifications",
    theme: "light",
    run: async (page) => {
      await page.locator(".toggle-row").first().waitFor({ state: "visible", timeout: 25000 });
      await page.waitForFunction(() => document.querySelectorAll(".toggle-row").length >= 3, null, {
        timeout: 25000,
      });
      await page.waitForTimeout(350);
    },
  },

  // ============ B. Chats list states, filters, menu, avatar viewer ============
  {
    name: "chats-list-light",
    path: "/chats",
    theme: "light",
    draft: draftFor("¿Llevamos el postre entre todos? 🍰"),
    run: async (page) => {
      await page
        .locator(`li.chat-list-item[data-chat-id="${IDS.exjefeChat}"]`)
        .waitFor({ state: "visible", timeout: 30000 });
      await page.waitForFunction(
        () => document.querySelectorAll("li.chat-list-item").length >= 7,
        null,
        { timeout: 30000 },
      );
      await page.waitForTimeout(500);
    },
  },
  {
    name: "chats-filter-favorites-light",
    path: "/chats?filter=favorites",
    theme: "light",
    run: async (page) => {
      await page
        .locator(`li.chat-list-item[data-chat-id="${IDS.angiiChat}"]`)
        .waitFor({ state: "visible", timeout: 30000 });
      await page
        .locator('[data-filter="favorites"][aria-pressed="true"]')
        .waitFor({ state: "visible" });
      await page.waitForTimeout(400);
    },
  },
  {
    name: "chats-filter-unread-light",
    path: "/chats?filter=unread",
    theme: "light",
    run: async (page) => {
      await page
        .locator(`li.chat-list-item[data-chat-id="${IDS.corinaChat}"]`)
        .waitFor({ state: "visible", timeout: 30000 });
      await page
        .locator('[data-filter="unread"][aria-pressed="true"]')
        .waitFor({ state: "visible" });
      await page.waitForTimeout(400);
    },
  },
  {
    name: "chats-filter-groups-light",
    path: "/chats?filter=groups",
    theme: "light",
    run: async (page) => {
      await page
        .locator(`li.chat-list-item[data-chat-id="${IDS.fam}"]`)
        .waitFor({ state: "visible", timeout: 30000 });
      await page
        .locator('[data-filter="groups"][aria-pressed="true"]')
        .waitFor({ state: "visible" });
      await page.waitForTimeout(400);
    },
  },
  {
    name: "chats-filter-archived-light",
    path: "/chats?filter=archived",
    theme: "light",
    run: async (page) => {
      await page
        .locator(`li.chat-list-item[data-chat-id="${IDS.eduardoChat}"]`)
        .waitFor({ state: "visible", timeout: 30000 });
      await page
        .locator('[data-filter="archived"][aria-pressed="true"]')
        .waitFor({ state: "visible" });
      await page.waitForTimeout(400);
    },
  },
  {
    name: "chats-filter-muted-light",
    path: "/chats?filter=muted",
    theme: "light",
    run: async (page) => {
      await page
        .locator(`li.chat-list-item[data-chat-id="${IDS.adaChat}"]`)
        .waitFor({ state: "visible", timeout: 30000 });
      await page
        .locator('[data-filter="muted"][aria-pressed="true"]')
        .waitFor({ state: "visible" });
      await page.waitForTimeout(400);
    },
  },
  {
    name: "chats-filter-blocked-light",
    path: "/chats?filter=blocked",
    theme: "light",
    run: async (page) => {
      await page
        .locator(`li.chat-list-item[data-chat-id="${IDS.exjefeChat}"]`)
        .waitFor({ state: "visible", timeout: 30000 });
      await page
        .locator('[data-filter="blocked"][aria-pressed="true"]')
        .waitFor({ state: "visible" });
      await page.waitForTimeout(500);
    },
  },
  {
    name: "new-chat-dialog-light",
    path: "/chats",
    theme: "light",
    run: async (page) => {
      await page.locator(".new-chat-fab").waitFor({ state: "visible", timeout: 30000 });
      await page.locator(".new-chat-fab").click();
      await page.locator(".new-chat-menu").waitFor({ state: "visible", timeout: 10000 });
      await page.waitForTimeout(450);
    },
  },
  {
    name: "avatar-viewer-family-light",
    path: "/chats",
    theme: "light",
    run: async (page) => {
      const row = page.locator(`li.chat-list-item[data-chat-id="${IDS.fam}"]`);
      await row.waitFor({ state: "visible", timeout: 30000 });
      await row.locator('[data-slot="avatar-viewer-overlay"]').click();
      await page
        .locator('dialog.avatar-viewer[data-ready="true"]')
        .waitFor({ state: "visible", timeout: 15000 });
      await page.waitForTimeout(500);
    },
  },
  {
    name: "avatar-viewer-exjefe-light",
    path: "/chats",
    theme: "light",
    run: async (page) => {
      const row = page.locator(`li.chat-list-item[data-chat-id="${IDS.exjefeChat}"]`);
      await row.waitFor({ state: "visible", timeout: 30000 });
      await row.locator('[data-slot="avatar-viewer-overlay"]').click();
      await page
        .locator('dialog.avatar-viewer[data-ready="true"]')
        .waitFor({ state: "visible", timeout: 15000 });
      await page.waitForTimeout(500);
    },
  },

  // ============ B/C. Conversations ============
  {
    name: "chat-family-light",
    path: `/chats/${IDS.fam}`,
    theme: "light",
    run: async (page) => {
      await waitForChatReady(page, { minMessages: 15 });
      await page.waitForTimeout(400);
    },
    finalize: scrollMessagesTop,
  },
  {
    name: "chat-family-dark",
    path: `/chats/${IDS.fam}`,
    theme: "dark",
    run: async (page) => {
      await waitForChatReady(page, { minMessages: 15 });
      await page.waitForTimeout(400);
    },
    finalize: scrollMessagesTop,
  },
  {
    name: "chat-exjefe-light",
    path: `/chats/${IDS.exjefeChat}`,
    theme: "light",
    run: async (page) => {
      await waitForChatReady(page, { minMessages: 2 });
      await page
        .locator('[data-slot="blocked-composer-bar"]')
        .waitFor({ state: "visible", timeout: 20000 });
      await page.waitForTimeout(400);
    },
    finalize: scrollMessagesTop,
  },
  {
    name: "group-info-family-light",
    path: `/chats/${IDS.fam}/info`,
    theme: "light",
    run: async (page) => {
      await page.locator(".chat-info-card").waitFor({ state: "visible", timeout: 30000 });
      await page.locator(".group-photo").waitFor({ state: "visible", timeout: 15000 });
      await page.waitForTimeout(800);
    },
  },
  {
    name: "group-members-family-light",
    path: `/chats/${IDS.fam}/members`,
    theme: "light",
    run: async (page) => {
      await page
        .locator(".chat-member-section")
        .first()
        .waitFor({ state: "visible", timeout: 30000 });
      await page.waitForTimeout(900);
    },
  },

  // ============ C. Attachments hero (dark) ============
  {
    name: "attachments-image-dark",
    path: `/chats/${IDS.fam}`,
    theme: "dark",
    run: async (page) => {
      await waitForChatReady(page, { minMessages: 15 });
      await page
        .locator(".message-image:not(.message-video)")
        .first()
        .waitFor({ state: "attached", timeout: 15000 });
      await page.waitForTimeout(300);
    },
    finalize: scrollToMessage("fam5", 70),
  },
  {
    name: "attachments-audio-dark",
    path: `/chats/${IDS.fam}`,
    theme: "dark",
    run: async (page) => {
      await waitForChatReady(page, { minMessages: 15 });
      await page.locator(".voice-player").first().waitFor({ state: "attached", timeout: 15000 });
      await page.waitForTimeout(300);
    },
    finalize: scrollToMessage("fam6", 40),
  },
  {
    name: "attachments-video-dark",
    path: `/chats/${IDS.fam}`,
    theme: "dark",
    run: async (page) => {
      await waitForChatReady(page, { minMessages: 15 });
      await page.locator(".message-video").first().waitFor({ state: "attached", timeout: 15000 });
      await page.waitForTimeout(300);
    },
    finalize: scrollToMessage("famVideo", 90),
  },
  {
    name: "attachments-files-dark",
    path: `/chats/${IDS.fam}`,
    theme: "dark",
    run: async (page) => {
      await waitForChatReady(page, { minMessages: 15 });
      await page
        .locator('[data-slot="file-icon-tile"]')
        .first()
        .waitFor({ state: "attached", timeout: 15000 });
      await page.waitForTimeout(300);
    },
    finalize: scrollToMessage("famTxt", 56),
  },

  // ============ C. Attachments hero (light, before MODO NOCHE) ============
  {
    name: "attachments-image-light",
    path: `/chats/${IDS.fam}`,
    theme: "light",
    run: async (page) => {
      await waitForChatReady(page, { minMessages: 15 });
      await page
        .locator(".message-image:not(.message-video)")
        .first()
        .waitFor({ state: "attached", timeout: 15000 });
      await page.waitForTimeout(300);
    },
    finalize: scrollToMessage("fam5", 70),
  },
  {
    name: "attachments-audio-light",
    path: `/chats/${IDS.fam}`,
    theme: "light",
    run: async (page) => {
      await waitForChatReady(page, { minMessages: 15 });
      await page.locator(".voice-player").first().waitFor({ state: "attached", timeout: 15000 });
      await page.waitForTimeout(300);
    },
    finalize: scrollToMessage("fam6", 40),
  },
  {
    name: "attachments-video-light",
    path: `/chats/${IDS.fam}`,
    theme: "light",
    run: async (page) => {
      await waitForChatReady(page, { minMessages: 15 });
      await page.locator(".message-video").first().waitFor({ state: "attached", timeout: 15000 });
      await page.waitForTimeout(300);
    },
    finalize: scrollToMessage("famVideo", 90),
  },
  {
    name: "attachments-files-light",
    path: `/chats/${IDS.fam}`,
    theme: "light",
    run: async (page) => {
      await waitForChatReady(page, { minMessages: 15 });
      await page
        .locator('[data-slot="file-icon-tile"]')
        .first()
        .waitFor({ state: "attached", timeout: 15000 });
      await page.waitForTimeout(300);
    },
    finalize: scrollToMessage("famTxt", 56),
  },

  // ============ D. Novedades (dark) ============
  {
    name: "novedades-dark",
    path: "/novedades",
    theme: "dark",
    run: async (page) => {
      await page
        .locator(".novedades-page .stories-row")
        .waitFor({ state: "visible", timeout: 30000 });
      await page.waitForFunction(
        () =>
          document.querySelectorAll(".stories-row .story-card").length >= 5 &&
          document.querySelectorAll(".channel-list-item").length >= 3 &&
          document.querySelectorAll(".channels-section").length >= 2,
        null,
        { timeout: 30000 },
      );
      await page.waitForTimeout(700);
    },
  },
  {
    name: "novedades-explore-dark",
    path: "/novedades/explore",
    theme: "dark",
    run: async (page) => {
      await page
        .locator('[data-slot="explore-header"]')
        .waitFor({ state: "visible", timeout: 30000 });
      await page.locator(".channels-section").first().waitFor({ state: "visible", timeout: 30000 });
      await page.waitForFunction(
        () => document.querySelectorAll(".channel-follow-button").length >= 3,
        null,
        { timeout: 30000 },
      );
      await page.waitForTimeout(650);
    },
  },
  {
    name: "story-viewer-dark",
    path: "/novedades",
    theme: "dark",
    run: async (page) => {
      await page
        .locator(".novedades-page .stories-row")
        .waitFor({ state: "visible", timeout: 30000 });
      const card = page.locator('.stories-row .story-card[aria-label="Ada"]').first();
      await card.waitFor({ state: "visible", timeout: 25000 });
      await card.click();
      await page.locator(".story-viewer-shell").waitFor({ state: "visible", timeout: 15000 });
      await page.waitForFunction(
        () => {
          const slide = document.querySelector('.story-cube-face[data-story-active="true"]');
          const img = slide?.querySelector("img");
          return Boolean(img?.complete && img.naturalWidth > 0);
        },
        null,
        { timeout: 15000 },
      );
      await page.waitForTimeout(650);
    },
  },
  {
    name: "story-creator-dark",
    path: "/novedades",
    theme: "dark",
    run: async (page) => {
      await page
        .locator(".novedades-page .stories-row")
        .waitFor({ state: "visible", timeout: 30000 });
      const add = page
        .locator('.stories-row .story-add, .stories-row .story-card[aria-label="Añadir historia"]')
        .first();
      await add.waitFor({ state: "visible", timeout: 20000 });
      await add.click();
      await page.locator(".story-creator").waitFor({ state: "visible", timeout: 15000 });
      await page.waitForTimeout(650);
    },
  },
  {
    name: "create-channel-modal-dark",
    path: "/novedades?create=true",
    theme: "dark",
    run: async (page) => {
      await page.locator(".channel-create-modal").waitFor({ state: "visible", timeout: 30000 });
      await page.waitForTimeout(600);
    },
  },
  {
    name: "channel-view-dark",
    path: `/channels/${IDS.noticias}`,
    theme: "dark",
    run: async (page) => {
      await page.locator(".channel-view").waitFor({ state: "visible", timeout: 30000 });
      await page
        .locator(".channel-view .message-list")
        .waitFor({ state: "visible", timeout: 30000 });
      await page.waitForFunction(
        () => document.querySelectorAll(".channel-view [data-message-id]").length >= 3,
        null,
        { timeout: 30000 },
      );
      await page.waitForTimeout(650);
    },
  },

  // ============ E. Comunidades (dark, desktop hero split) ============
  {
    name: "communities-list-dark",
    path: "/communities",
    theme: "dark",
    orient: ["desktop"],
    run: async (page) => {
      await page.locator(".communities-page").waitFor({ state: "visible", timeout: 30000 });
      await page
        .locator(".community-card-name")
        .first()
        .waitFor({ state: "visible", timeout: 30000 });
      await page.waitForFunction(
        () => document.querySelectorAll(".community-chat-row").length >= 3,
        null,
        { timeout: 30000 },
      );
      await page.waitForTimeout(650);
    },
  },
  {
    name: "community-avisos-dark",
    path: `/communities/${IDS.cid}/chats/${IDS.avisosChat}`,
    theme: "dark",
    orient: ["desktop"],
    run: async (page) => {
      await page
        .locator(".community-sidebar .community-chat-row")
        .first()
        .waitFor({ state: "visible", timeout: 30000 });
      await waitForChatReady(page, { minMessages: 4 });
      await page
        .locator('[data-slot="restricted-composer-notice"]')
        .waitFor({ state: "visible", timeout: 20000 });
      await page.waitForTimeout(500);
    },
    finalize: scrollMessagesTop,
  },
  {
    name: "community-general-dark",
    path: `/communities/${IDS.cid}/chats/${IDS.generalChat}`,
    theme: "dark",
    orient: ["desktop"],
    run: async (page) => {
      await page
        .locator(".community-sidebar .community-chat-row")
        .first()
        .waitFor({ state: "visible", timeout: 30000 });
      await waitForChatReady(page, { minMessages: 6 });
      await page.waitForTimeout(500);
    },
    finalize: scrollMessagesTop,
  },

  // ============ F. Calls (dark) ============
  {
    name: "calls-log-dark",
    path: "/calls",
    theme: "dark",
    run: async (page) => {
      await page.locator(".calls-page").waitFor({ state: "visible", timeout: 30000 });
      await page.locator(".calls-day-group").first().waitFor({ state: "visible", timeout: 30000 });
      await page.waitForFunction(
        () => document.querySelectorAll(".call-log-row").length >= 5,
        null,
        { timeout: 30000 },
      );
      await page.waitForTimeout(750);
    },
  },
  {
    name: "calls-missed-dark",
    path: "/calls",
    theme: "dark",
    run: async (page) => {
      await page.locator(".calls-page").waitFor({ state: "visible", timeout: 30000 });
      await page.waitForFunction(
        () => document.querySelectorAll(".call-log-row").length >= 5,
        null,
        { timeout: 30000 },
      );
      await page.locator(".calls-tabs button").nth(1).click();
      await page.waitForFunction(
        () => {
          const tabs = document.querySelectorAll(".calls-tabs button");
          return (
            tabs[1]?.getAttribute("aria-selected") === "true" &&
            document.querySelectorAll(".call-log-row").length >= 2
          );
        },
        null,
        { timeout: 10000 },
      );
      await page.waitForTimeout(500);
    },
  },
  {
    name: "new-call-picker-dark",
    path: "/calls",
    theme: "dark",
    run: async (page) => {
      await page.locator(".calls-page").waitFor({ state: "visible", timeout: 30000 });
      await page
        .locator('.calls-page [data-slot="floating-action-button"]')
        .waitFor({ state: "visible", timeout: 20000 });
      await page.locator('.calls-page [data-slot="floating-action-button"]').click();
      await page.locator('dialog[data-slot="modal"]').waitFor({ state: "visible", timeout: 10000 });
      await page.waitForFunction(
        () => document.querySelectorAll('button[aria-label^="Iniciar llamada de voz"]').length >= 5,
        null,
        { timeout: 20000 },
      );
      await page.waitForTimeout(650);
    },
  },
  {
    name: "call-community-voice-dark",
    path: "/calls",
    theme: "dark",
    run: async (page) => {
      await page.locator(".calls-page").waitFor({ state: "visible", timeout: 30000 });
      await page.locator('.calls-page [data-slot="floating-action-button"]').click();
      await page.locator('dialog[data-slot="modal"]').waitFor({ state: "visible", timeout: 10000 });
      const callBtn = page.locator('button[aria-label="Iniciar llamada de voz Peña del barrio"]');
      await callBtn.waitFor({ state: "visible", timeout: 20000 });
      await callBtn.click();
      await page
        .locator(".call-modal-video .call-grid")
        .waitFor({ state: "visible", timeout: 30000 });
      await page.waitForFunction(() => document.querySelectorAll(".call-tile").length === 4, null, {
        timeout: 30000,
      });
      // Wait for the profile avatars to sign + load.
      await page
        .waitForFunction(
          () => {
            const imgs = [...document.querySelectorAll(".call-tile img")];
            return imgs.length >= 4 && imgs.every((img) => img.complete && img.naturalWidth > 0);
          },
          null,
          { timeout: 20000 },
        )
        .catch(() => {});
      await page.waitForTimeout(700);
    },
  },
  {
    name: "call-family-video-dark",
    path: "/calls",
    theme: "dark",
    orient: ["desktop"],
    run: async (page) => {
      await page.locator(".calls-page").waitFor({ state: "visible", timeout: 30000 });
      await page.locator('.calls-page [data-slot="floating-action-button"]').click();
      await page.locator('dialog[data-slot="modal"]').waitFor({ state: "visible", timeout: 10000 });
      const callBtn = page.locator('button[aria-label="Iniciar llamada de voz Familia"]');
      await callBtn.waitFor({ state: "visible", timeout: 20000 });
      await callBtn.click();
      await page
        .locator(".call-modal-video .call-grid")
        .waitFor({ state: "visible", timeout: 30000 });
      await page.waitForFunction(() => document.querySelectorAll(".call-tile").length === 7, null, {
        timeout: 30000,
      });
      await page.waitForFunction(
        () => document.querySelectorAll(".call-tile-video").length === 6,
        null,
        { timeout: 20000 },
      );
      const camera = page.locator('[data-call-media-control="camera"]');
      await camera.waitFor({ state: "visible", timeout: 10000 });
      await camera.click();
      await page.waitForFunction(
        () =>
          document.querySelectorAll(".call-tile-video").length === 7 &&
          [...document.querySelectorAll(".call-tile-video")].every((video) =>
            video.getAttribute("poster")?.includes("/fake-call-media/"),
          ),
        null,
        { timeout: 20000 },
      );
      await page.waitForTimeout(900);
    },
  },
];

async function main() {
  // Fail fast with a clear message if the dev server is down.
  try {
    const res = await fetch(baseUrl);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
  } catch (error) {
    console.error(`Dev server not reachable at ${baseUrl}: ${error.message}`);
    process.exitCode = 1;
    return;
  }

  const browser = await launchBrowser({ args: ["--no-sandbox"] });
  const pageErrors = [];
  const failures = [];
  const brokenImages = [];

  try {
    for (const orientation of ORIENTATIONS) {
      if (orientationArg && orientation.key !== orientationArg) continue;
      const outDir = path.join(projectRoot, "assets", "ui", orientation.dir);
      await mkdir(outDir, { recursive: true });
      const context = await browser.newContext({
        viewport: orientation.viewport,
        deviceScaleFactor: orientation.deviceScaleFactor,
        isMobile: orientation.isMobile,
        hasTouch: orientation.hasTouch,
        colorScheme: "light",
        reducedMotion: "reduce",
        locale: "es-ES",
      });
      const backend = installMockBackend(context, { baseUrl });
      const orientationScreens = screens.filter(
        (screen) => !screen.orient || screen.orient.includes(orientation.key),
      );
      const init = initScriptFactory();
      for (const screen of orientationScreens) {
        if (only && !only.has(screen.name)) continue;
        // Every call capture starts from a clean call table so no stale temp call lingers.
        backend.resetTempCalls();
        const page = await context.newPage();
        page.setDefaultTimeout(25000);
        page.on("pageerror", (error) =>
          pageErrors.push(
            `[${orientation.key}/${screen.name}] pageerror: ${error.message} @ ${(error.stack ?? "").split("\n").slice(0, 4).join(" | ")}`,
          ),
        );
        page.on("console", (msg) => {
          if (msg.type() === "error") {
            pageErrors.push(`[${orientation.key}/${screen.name}] console: ${msg.text()}`);
          }
        });
        let _current = "boot";
        try {
          await page.setExtraHTTPHeaders({
            "x-shot-theme": screen.theme,
            "x-shot-accent": "blue",
            "x-shot-lang": "es",
          });
          const draft = screen.draft ?? null;
          await page.addInitScript(init, {
            theme: screen.theme,
            accent: "blue",
            userId: IDS.me,
            fixedDeviceId: FIXED_DEVICE_ID,
            cid: IDS.cid,
            draft,
          });
          await page.goto(`${baseUrl}${screen.path}`, {
            waitUntil: "domcontentloaded",
            timeout: 30000,
          });
          _current = screen.name;
          await screen.run(page, { orientation, backend });
          await page.evaluate(() => document.fonts.ready);
          await page.addStyleTag({ content: FREEZE_CSS });
          if (screen.finalize) await screen.finalize(page, { orientation, backend });
          await page.waitForTimeout(420);
          await waitForStableImages(page, 5000);
          if (screen.finalize) await screen.finalize(page, { orientation, backend });
          await page.waitForTimeout(260);
          const broken = await findBrokenVisibleImages(page);
          if (broken.length)
            brokenImages.push(
              `[${orientation.key}/${screen.name}] ${broken.slice(0, 3).join(", ")}`,
            );
          const file = path.join(outDir, `${screen.name}.png`);
          await page.screenshot({ path: file, animations: "disabled" });
          console.log(`captured ${orientation.key}/${screen.name}.png`);
        } catch (error) {
          const message = error instanceof Error ? error.message.split("\n")[0] : String(error);
          console.error(`FAILED ${orientation.key}/${screen.name}: ${message}`);
          failures.push(`[${orientation.key}/${screen.name}] ${message}`);
          try {
            await page.screenshot({ path: path.join(outDir, `_failed-${screen.name}.png`) });
          } catch {
            /* ignore */
          }
        } finally {
          await page.close().catch(() => {});
        }
      }
      const warnings = backend.diagnostics.warnings;
      if (warnings.length) {
        console.log(`[${orientation.key}] mock warnings (${warnings.length}):`);
        for (const warning of [...new Set(warnings)].slice(0, 25)) console.log(`  - ${warning}`);
      }
      await context.close();
    }
  } finally {
    await browser.close();
  }

  if (brokenImages.length) {
    console.log("Broken visible images:");
    for (const line of [...new Set(brokenImages)].slice(0, 25)) console.log(`  - ${line}`);
  }
  if (pageErrors.length) {
    console.log("Page errors:");
    for (const line of [...new Set(pageErrors)].slice(0, 35)) console.log(`  - ${line}`);
  }
  if (failures.length) {
    console.log(`\n${failures.length} screens failed:`);
    for (const line of failures) console.log(`  - ${line}`);
    process.exitCode = 1;
  } else {
    console.log("\nAll requested captures completed.");
  }
}

await main();
