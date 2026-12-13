import assert from "node:assert/strict";
import test from "node:test";
import { beginLogout, endLogout, isLoggingOut } from "../src/lib/logout-state.ts";

test("logout state brackets a self-initiated sign-out", () => {
  assert.equal(isLoggingOut(), false);
  beginLogout();
  assert.equal(isLoggingOut(), true);
  endLogout();
  assert.equal(isLoggingOut(), false);
});
