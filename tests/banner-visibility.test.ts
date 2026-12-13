import assert from "node:assert/strict";
import test from "node:test";
import { shouldHidePwaBanner } from "../src/lib/banner-visibility.ts";

test("PWA banners hide on the landing, auth routes and onboarding", () => {
  for (const path of [
    "/",
    "/auth/login",
    "/auth/signup",
    "/onboarding",
    "/onboarding/",
    "/onboarding/welcome",
    "/onboarding/pick-username/",
  ]) {
    assert.equal(shouldHidePwaBanner(path), true, path);
  }
});

test("PWA banners stay on the chats home, conversations and the rest of the app", () => {
  for (const path of [
    "/chats",
    "/chats/",
    "/chats/123",
    "/chats/123/",
    "/settings",
    "/settings/appearance",
    "/novedades",
    "/communities/abc",
    "/profile/alice",
  ]) {
    assert.equal(shouldHidePwaBanner(path), false, path);
  }
});
