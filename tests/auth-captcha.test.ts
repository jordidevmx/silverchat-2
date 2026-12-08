import assert from "node:assert/strict";
import test from "node:test";
import { captchaMode } from "../src/features/auth/captcha.ts";

test("signup without a site key is unavailable in every build", () => {
  assert.equal(captchaMode({ signup: true, siteKey: "", isProd: false }), "unavailable");
  assert.equal(captchaMode({ signup: true, siteKey: "", isProd: true }), "unavailable");
});

test("a configured site key requires the widget for login and signup", () => {
  assert.equal(captchaMode({ signup: false, siteKey: "key", isProd: false }), "required");
  assert.equal(captchaMode({ signup: true, siteKey: "key", isProd: true }), "required");
});

test("login and resend allow a development bypass but fail closed in production", () => {
  assert.equal(captchaMode({ signup: false, siteKey: "", isProd: false }), "disabled");
  assert.equal(captchaMode({ signup: false, siteKey: "", isProd: true }), "unavailable");
});
