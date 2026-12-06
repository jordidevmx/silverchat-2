import assert from "node:assert/strict";
import test from "node:test";
import { shouldHideFloatingBanner } from "../src/lib/banner-visibility.ts";

test("floating banners hide on the landing, chats home and onboarding", () => {
  for (const path of [
    "/",
    "/chats",
    "/chats/",
    "/onboarding",
    "/onboarding/",
    "/onboarding/welcome",
    "/onboarding/pick-username/",
  ]) {
    assert.equal(shouldHideFloatingBanner(path), true, path);
  }
});

test("floating banners stay on conversations and every other route", () => {
  for (const path of [
    "/chats/123",
    "/chats/123/",
    "/settings",
    "/settings/appearance",
    "/auth/login",
    "/novedades",
    "/communities/abc",
    "/profile/alice",
  ]) {
    assert.equal(shouldHideFloatingBanner(path), false, path);
  }
});
