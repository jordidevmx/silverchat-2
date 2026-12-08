import assert from "node:assert/strict";
import test from "node:test";
import { missingProfileIds } from "../src/features/calls/lib/participantProfiles.ts";

test("only identities without a profile are requested, in stable order", () => {
  const ids = missingProfileIds({
    b: { profile: null },
    a: { profile: { id: "a", display_name: "Ana" } },
    c: { profile: null },
  });

  assert.deepEqual(ids, ["b", "c"]);
});

test("nothing is requested once every participant has a profile", () => {
  assert.deepEqual(missingProfileIds({ a: { profile: { id: "a", display_name: "Ana" } } }), []);
});
