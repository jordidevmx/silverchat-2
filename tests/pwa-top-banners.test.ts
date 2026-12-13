import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { useTopBannerSlot } from "../src/lib/top-banner-slot.ts";

const root = resolve(import.meta.dirname, "..");
const read = (path: string) => readFileSync(resolve(root, path), "utf8");

test("TopBanner exposes inline placement, accent tone and busy state", () => {
  const source = read("src/components/ui/top-banner.tsx");
  assert.match(source, /export type TopBannerPlacement = "fixed" \| "inline"/);
  assert.match(source, /export type TopBannerTone = .*"accent"/);
  assert.match(source, /busy\?: boolean/);
  assert.match(source, /data-placement=\{/);
  assert.match(source, /aria-busy=\{busy \|\| undefined\}/);
});

test("UpdateAvailableBanner is an inline accent top banner with updating feedback", () => {
  const source = read("src/components/pwa/UpdateAvailableBanner.tsx");
  assert.match(source, /useServiceWorkerUpdateStatus/);
  assert.match(source, /<TopBanner/);
  assert.match(source, /placement="inline"/);
  assert.match(source, /tone="accent"/);
  assert.match(source, /busy=\{isUpdating\}/);
  assert.match(source, /disabled=\{isUpdating\}/);
  assert.match(source, /LoaderCircle/);
  assert.match(source, /t\("Updating…"\)/);
  assert.match(source, /t\("Update"\)/);
  assert.match(source, /app-banner-action/);
  assert.match(source, /data-pwa-live="update"/);
  assert.match(source, /role="status"/);
});

test("NotificationPermissionPrompt uses the same inline top banner and keeps dismissal", () => {
  const source = read("src/components/pwa/NotificationPermissionPrompt.tsx");
  assert.match(source, /<TopBanner/);
  assert.match(source, /placement="inline"/);
  assert.match(source, /tone="accent"/);
  assert.match(source, /<aside\s+aria-label=\{t\("Notifications"\)\}/);
  assert.match(source, /t\("Enabling…"\)/);
  assert.match(source, /t\("Enable"\)/);
  assert.match(source, /t\("Not now"\)/);
  assert.match(source, /aria-busy=\{busy\}/);
  assert.match(source, /data-pwa-live="notifications"/);
  assert.match(source, /role="status"/);
});

test("Service worker update hook exposes a pending apply state", () => {
  const source = read("src/pwa/useServiceWorkerUpdate.ts");
  assert.match(source, /isUpdating/);
  assert.match(source, /setIsUpdating\(true\)/);
  assert.match(source, /if \(isUpdating\) return/);
});

test("Inline PWA banner styles cover stacking, safe area, touch and motion tokens", () => {
  const css = `${read("src/styles/globals.css")}\n${read("src/styles/auth.css")}`;
  assert.match(css, /\.pwa-banner-stack/);
  assert.match(css, /\[data-placement="inline"\]/);
  assert.match(css, /env\(safe-area-inset-top/);
  assert.match(css, /@media \(pointer: coarse\)/);
  assert.match(css, /translateY\(1px\)/);
  assert.match(css, /prefers-reduced-motion: no-preference/);
  assert.match(css, /var\(--duration-fast\) var\(--ease-out\)/);
});

test("PwaTopBanners mounts in the authenticated shell and keeps registration global", () => {
  const stack = read("src/components/pwa/PwaTopBanners.tsx");
  assert.match(stack, /shouldHidePwaBanner/);
  assert.match(stack, /useOnlineStatus/);
  assert.match(stack, /<UpdateAvailableBanner \/>/);
  assert.match(stack, /<NotificationPermissionPrompt \/>/);
  assert.match(stack, /className="pwa-banner-stack"/);
  assert.match(stack, /useTopBannerSlot/);
  assert.match(stack, /securityActive/);
  assert.equal(
    stack.includes("useConnectionHealth"),
    false,
    "must not start a second connection poller",
  );
  assert.match(stack, /useSupabaseHealth/);

  const layout = read("src/features/chats/components/ChatLayout.tsx");
  assert.match(layout, /import \{ PwaTopBanners \}/);
  assert.match(layout, /<PwaTopBanners \/>/);
  assert.ok(
    layout.indexOf("<ShellBackdrop />") < layout.indexOf("<PwaTopBanners />"),
    "PwaTopBanners must sit after ShellBackdrop and before the workspace",
  );

  const app = read("src/app/App.tsx");
  assert.match(app, /import \{ ServiceWorkerUpdateProvider \}/);
  assert.match(app, /<ServiceWorkerUpdateProvider>/);

  const router = read("src/app/router.tsx");
  assert.equal(router.includes("UpdateAvailableBanner"), false);

  const authenticated = read("src/routes/_authenticated.tsx");
  assert.equal(authenticated.includes("NotificationPermissionPrompt"), false);
});

test("PWA banner copy has Spanish translations", () => {
  const es = read("src/i18n/locales/es.ts");
  assert.match(es, /Update: "Actualizar"/);
  assert.match(es, /"Updating…": "Actualizando…"/);
  assert.match(es, /"Enabling…": "Activando…"/);
  assert.match(
    es,
    /"Enable notifications for messages and calls\.":\s*"Activa las notificaciones para mensajes y llamadas\."/,
  );
});

test("fixed security alerts claim the shared top slot", () => {
  assert.equal(useTopBannerSlot.getState().securityActive, false);
  useTopBannerSlot.getState().setSecurityActive(true);
  assert.equal(useTopBannerSlot.getState().securityActive, true);
  useTopBannerSlot.getState().setSecurityActive(false);
  assert.equal(useTopBannerSlot.getState().securityActive, false);

  const security = read("src/app/security-banners.tsx");
  assert.match(security, /setSecurityActive/);
});
