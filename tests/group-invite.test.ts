import assert from "node:assert/strict";
import test from "node:test";
import {
  classifyJoinGroupInviteError,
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

test("join failures map known server errors to stable keys and invalid links to invalid", () => {
  assert.deepEqual(classifyJoinGroupInviteError(new Error("Invite link is invalid or revoked")), {
    kind: "invalid",
  });
  assert.deepEqual(
    classifyJoinGroupInviteError(new Error("Group has reached its 256-member limit")),
    {
      kind: "error",
      code: "full",
    },
  );
  assert.deepEqual(
    classifyJoinGroupInviteError(new Error("Cannot join a group with a blocked user")),
    {
      kind: "error",
      code: "blocked",
    },
  );
  assert.deepEqual(classifyJoinGroupInviteError(new Error("Group unavailable")), {
    kind: "error",
    code: "unavailable",
  });
  assert.deepEqual(classifyJoinGroupInviteError({ message: "Group unavailable", code: "P0001" }), {
    kind: "error",
    code: "unavailable",
  });
  assert.deepEqual(classifyJoinGroupInviteError(new Error("Authentication and MFA required")), {
    kind: "error",
    code: "mfa",
  });
  for (const unknown of [new Error("Failed to fetch"), new Error("unexpected"), null, "oops"]) {
    assert.deepEqual(classifyJoinGroupInviteError(unknown), { kind: "error", code: "generic" });
  }
});

test("unknown or malformed join results become processed without navigating", () => {
  for (const value of [null, undefined, "not-a-uuid", "{}", { chat_id: 3 }, { status: "other" }]) {
    assert.deepEqual(parseJoinGroupInviteResult(value), { type: "processed" });
  }
});
