import assert from "node:assert/strict";
import test from "node:test";
import {
  parseGroupInvitePreview,
  parseJoinGroupInviteResult,
} from "../src/features/group-invite/lib/parsers.ts";

const chatId = "11111111-1111-4111-8111-111111111111";

test("invite preview accepts the RPC object shape and its JSON-string form", () => {
  const preview = { name: "Grupo", description: "Descripción", has_avatar: true };
  assert.deepEqual(parseGroupInvitePreview(preview), {
    name: "Grupo",
    description: "Descripción",
    hasAvatar: true,
  });
  assert.deepEqual(parseGroupInvitePreview(JSON.stringify(preview)), {
    name: "Grupo",
    description: "Descripción",
    hasAvatar: true,
  });
});

test("invite preview treats null, missing, and whitespace descriptions as absent", () => {
  assert.deepEqual(parseGroupInvitePreview({ name: "A", description: null, has_avatar: false }), {
    name: "A",
    description: null,
    hasAvatar: false,
  });
  assert.deepEqual(parseGroupInvitePreview({ name: "A", has_avatar: false }), {
    name: "A",
    description: null,
    hasAvatar: false,
  });
  assert.deepEqual(
    parseGroupInvitePreview({ name: "A", description: "  \n ", has_avatar: false }),
    {
      name: "A",
      description: null,
      hasAvatar: false,
    },
  );
  assert.equal(parseGroupInvitePreview(null), null);
});

test("invite preview rejects malformed payloads instead of guessing", () => {
  for (const invalid of [
    { name: "", has_avatar: false },
    { name: 3, has_avatar: false },
    { name: "A", description: 4, has_avatar: false },
    { name: "A", has_avatar: "yes" },
    [],
    "not json",
  ]) {
    assert.throws(() => parseGroupInvitePreview(invalid), /Invalid group invite preview/);
  }
});

test("join results map RPC uuid strings, JSON strings, and pending status", () => {
  assert.deepEqual(parseJoinGroupInviteResult(chatId), { type: "joined", chatId });
  assert.deepEqual(parseJoinGroupInviteResult(JSON.stringify({ chat_id: chatId })), {
    type: "joined",
    chatId,
  });
  assert.deepEqual(parseJoinGroupInviteResult(JSON.stringify({ status: "pending_approval" })), {
    type: "pending_approval",
  });
  assert.deepEqual(parseJoinGroupInviteResult({ status: "pending_approval" }), {
    type: "pending_approval",
  });
});

test("unknown or malformed join results become processed without navigating", () => {
  for (const value of [null, undefined, "not-a-uuid", "{}", { chat_id: 3 }, { status: "other" }]) {
    assert.deepEqual(parseJoinGroupInviteResult(value), { type: "processed" });
  }
});
