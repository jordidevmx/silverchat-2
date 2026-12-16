import assert from "node:assert/strict";
import test from "node:test";
import {
  classifySigningFailure,
  isValidGroupInviteToken,
} from "../supabase/functions/sign-channel-media/logic.ts";

test("classifySigningFailure maps missing objects to 404 not_found", () => {
  const missing = [
    { name: "StorageApiError", status: 404, statusCode: "404", message: "Object not found" },
    { name: "StorageApiError", status: 400, statusCode: "404", message: "Object not found" },
    { statusCode: "404", code: "not_found", message: "not found" },
    { code: "NoSuchKey", message: "The specified key does not exist." },
    { statusCode: "404", message: "The resource was not found" },
    { status: 400, message: "The resource was not found" },
  ];
  for (const error of missing) {
    assert.deepEqual(classifySigningFailure(error), { status: 404, error: "not_found" });
  }
});

test("group invite avatar tokens must be bounded hexadecimal invite tokens", () => {
  assert.equal(isValidGroupInviteToken("a".repeat(64)), true);
  assert.equal(isValidGroupInviteToken("ABCDEF0123456789"), true);
  for (const invalid of [
    null,
    123,
    "",
    "short",
    "a".repeat(15),
    "g".repeat(64),
    `${"a".repeat(64)} `,
    "a".repeat(257),
  ]) {
    assert.equal(isValidGroupInviteToken(invalid), false);
  }
});

test("classifySigningFailure keeps real storage failures and missing buckets at 500", () => {
  const failures = [
    null,
    new Error("network down"),
    { status: 500, statusCode: "500", message: "Internal server error" },
    { status: 500, message: "Object not found" },
    { status: 503, message: "The resource was not found" },
    { status: 403, code: "not_found", message: "not found" },
    { status: 404, statusCode: "404", code: "not_found", message: "Bucket not found" },
    { statusCode: "404", code: "NoSuchBucket", message: "Bucket not found" },
    // The generic not-found message alone is not enough: without an explicit
    // 400/404 status context it could also describe a missing bucket.
    { message: "The resource was not found" },
    { message: "Object not found" },
    { code: "internal_error", message: "The resource was not found" },
  ];
  for (const error of failures) {
    assert.deepEqual(classifySigningFailure(error), { status: 500, error: "signing_failed" });
  }
});
