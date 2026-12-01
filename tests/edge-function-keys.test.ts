import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { defaultKey, requireDefaultKey } from "../supabase/functions/_shared/keys.ts";

const root = resolve(import.meta.dirname, "..");

test("defaultKey reads the default entry of a Supabase key dictionary", () => {
  assert.equal(
    defaultKey('{"default":"sb_publishable_a","other":"sb_publishable_b"}'),
    "sb_publishable_a",
  );
  assert.equal(defaultKey('{"primary":"sb_secret_x"}'), "sb_secret_x");
  assert.equal(defaultKey('{"default":"  sb_secret_trimmed  "}'), "sb_secret_trimmed");
  assert.equal(defaultKey(""), null);
  assert.equal(defaultKey(undefined), null);
  assert.equal(defaultKey(null), null);
  assert.equal(defaultKey("{not json"), null);
  assert.equal(defaultKey('{"default": 42}'), null);
  assert.equal(defaultKey('["sb_secret_x"]'), null);
});

test("requireDefaultKey throws a named configuration error", () => {
  assert.throws(() => requireDefaultKey(undefined, "SUPABASE_SECRET_KEYS"), /SUPABASE_SECRET_KEYS/);
  assert.equal(requireDefaultKey('{"default":"k"}', "SUPABASE_SECRET_KEYS"), "k");
});

test("user-facing Edge Functions read the publishable/secret key dictionaries", () => {
  for (const name of ["livekit-token", "sign-channel-media"]) {
    const source = readFileSync(resolve(root, `supabase/functions/${name}/index.ts`), "utf8");
    assert.equal(source.includes("SUPABASE_ANON_KEY"), false, name);
    assert.equal(source.includes("SUPABASE_SERVICE_ROLE_KEY"), false, name);
    assert.equal(source.includes("SUPABASE_PUBLISHABLE_KEYS"), true, name);
    assert.equal(source.includes("SUPABASE_SECRET_KEYS"), true, name);
  }
});
