# sign-channel-media missing avatar handling — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Return 404 for channel media whose Storage object is missing, and make the Staging live test leave no orphan channels.

**Architecture:** Extract a pure `classifySigningFailure` helper used by the `sign-channel-media` Edge Function, harden the
shared Staging cleanup verifier so destructive cleanup is gated on a verified channel deletion, and extend the live contract
test with a missing-object case.

**Tech Stack:** Deno Edge Functions (TypeScript), Node test runner with `--experimental-strip-types`, Supabase JS, Supabase CLI.

**Spec:** `docs/superpowers/specs/2026-12-12-sign-channel-media-missing-avatar-design.md`

## Global Constraints

- Staging ref is `gffdrrtatxdiucigtwdn`; Production `lmzbaxlojgsdwgcxkmzx` is out of scope.
- Every Staging write runs `node scripts/db-guard.mjs --expect gffdrrtatxdiucigtwdn` first and must exit 0.
- Do not add dependencies or migrations.
- No UI code change; `<Avatar>` already falls back to initials.
- Do not leak internal Storage error messages in 500 responses.
- Repository artifacts and commit messages are English.
- Per `AGENTS.md`, make one completion commit at the end of the work turn; do not microcommit TDD steps.
- The three orphan channels were approved for deletion in this session: exact IDs only, guarded by
  `name = 'Edge Sign Test'` and `owner_id IS NULL`, after read-only verification.

## Review Focus

- A missing avatar yields one 404 and no outage/circuit-breaker state.
- A real Storage failure still yields 500.
- A failed channel deletion leaves the channel, avatar object, and owner intact rather than orphaning them.
- Missing-object detection never mistakes a missing bucket for a dead avatar.
- The live test cleanup removes messages/uploads before the channel and cannot delete users prematurely.

---

### Task 1: Classify signing failures

**Files:**
- Create: `supabase/functions/sign-channel-media/logic.ts`
- Create: `tests/sign-channel-media-logic.test.ts`
- Modify: `supabase/functions/sign-channel-media/index.ts:1-3,117-123`

**Interfaces:**
- Produces: `classifySigningFailure(error: unknown): { status: 404; error: "not_found" } | { status: 500; error: "signing_failed" }`

- [ ] **Step 1: Write the failing test**

```ts
import assert from "node:assert/strict";
import test from "node:test";
import { classifySigningFailure } from "../supabase/functions/sign-channel-media/logic.ts";

test("classifySigningFailure maps missing objects to 404 not_found", () => {
  const missing = [
    { name: "StorageApiError", status: 404, statusCode: "404", message: "Object not found" },
    { name: "StorageApiError", status: 400, statusCode: "404", message: "Object not found" },
    { statusCode: "404", code: "not_found", message: "not found" },
    { code: "NoSuchKey", message: "The specified key does not exist." },
    { message: "The resource was not found" },
  ];
  for (const error of missing) {
    assert.deepEqual(classifySigningFailure(error), { status: 404, error: "not_found" });
  }
});

test("classifySigningFailure keeps real storage failures and missing buckets at 500", () => {
  const failures = [
    null,
    new Error("network down"),
    { status: 500, statusCode: "500", message: "Internal server error" },
    { status: 404, statusCode: "404", code: "not_found", message: "Bucket not found" },
    { statusCode: "404", code: "NoSuchBucket", message: "Bucket not found" },
  ];
  for (const error of failures) {
    assert.deepEqual(classifySigningFailure(error), { status: 500, error: "signing_failed" });
  }
});
```

- [ ] **Step 2: Run the test and watch it fail**

Run: `node --experimental-strip-types --test tests/sign-channel-media-logic.test.ts`
Expected: FAIL — cannot find module `logic.ts`.

- [ ] **Step 3: Implement `classifySigningFailure`**

Create `logic.ts` with the exported classification. Parse numeric or numeric-string `status`/`statusCode`; return 404 when
the HTTP status or API status is 404, `code` is `not_found`/`notfound`/`nosuchkey`, or the message is exactly
`Object not found`/`The resource was not found`. Return 500 when the message or code names a bucket (`bucket`,
`NoSuchBucket`, `bucket_not_found`), for any other status, and for non-object errors.

Update `index.ts`: import `classifySigningFailure` from `./logic.ts` and replace the sign-error branch with:

```ts
if (signError || !signed?.signedUrl) {
  const failure = classifySigningFailure(signError);
  return json({ error: failure.error }, failure.status);
}
```

- [ ] **Step 4: Run the test and watch it pass**

Run: `node --experimental-strip-types --test tests/sign-channel-media-logic.test.ts`
Expected: PASS, 2 tests.

---

### Task 2: Gate destructive cleanup on channel absence

**Files:**
- Modify: `tests/lib/staging-live.mjs:502-534`
- Modify: `tests/lib/staging-live.d.mts:82-89`
- Modify: `tests/roles-permissions.test.ts:591-695`

**Interfaces:**
- Produces: `StagingCleanupVerifier.cleanupAndVerifyChannel(admin, ownerClient, channelId): Promise<boolean>` where `true`
  means the channel row is verified absent.
- Produces: `StagingCleanupVerifier.verifyRowAbsent(...): Promise<boolean>`.

- [ ] **Step 1: Update the failing test expectations first**

In `tests/roles-permissions.test.ts`, replace the present/absent mocks with table-aware mocks that support:

- `from("messages").select("id,file_upload_id").eq(...)` → `{ data: [{ id, file_upload_id }], error: null }`
- `from("messages").delete().eq(...)` → `{ error: null }`
- `from("file_uploads").delete().in(...)` → `{ error: null }`
- `from("channels").select("id").eq(...).maybeSingle()` and `from("channels").delete().eq(...)`

Assert:

```ts
assert.equal(
  await presentVerifier.cleanupAndVerifyChannel(adminMock, ownerClientMock, trackedId),
  true,
  "Cleanup must report the channel absent",
);
assert.equal(messagesDeleted, true, "Dependent messages must be deleted before the channel");
assert.equal(uploadsDeleted, true, "Dependent uploads must be deleted before the channel");
```

For the absent fixture, assert the method returns `true`.

Add a leftover case: the owner RPC and admin delete both return an error, the channel still exists, the method returns
`false`, and `emitSummary` reports `channels:<id>` in `leftovers`.

- [ ] **Step 2: Run the test and watch it fail**

Run: `node --experimental-strip-types --test tests/roles-permissions.test.ts`
Expected: FAIL — the current method returns `undefined` and never queries `messages`.

- [ ] **Step 3: Implement the hardened cleanup**

In `cleanupAndVerifyChannel`:

1. Return `true` immediately when `channelId` is falsy.
2. In a `delete_channel_dependents:<id>` step, select `id,file_upload_id` from `messages` by `channel_id`, delete those
   messages, then delete the distinct non-null `file_upload_id` values from `file_uploads`.
3. Keep the existing owner-RPC-then-admin channel delete step.
4. Return the result of `verifyRowAbsent(admin, "channels", channelId, "channels")`.

Change `verifyRowAbsent` to return `true` only when the row is absent, `false` on query error or a present row (while still
recording errors/leftovers).

Update `tests/lib/staging-live.d.mts` with the new `Promise<boolean>` return types.

- [ ] **Step 4: Run the test and watch it pass**

Run: `node --experimental-strip-types --test tests/roles-permissions.test.ts`
Expected: PASS, including the new leftover case.

---

### Task 3: Extend the live contract test

**Files:**
- Modify: `tests/sign-channel-media-live.mjs:146-260`

**Interfaces:**
- Consumes: deployed `sign-channel-media` contract from Task 1; `cleanupAndVerifyChannel` boolean from Task 2.

- [ ] **Step 1: Add the missing-object assertion**

After the stale-avatar assertion, add:

```js
const missingAvatarPath = `chat-${chId}/channel-missing.webp`;
const infoMissing = await uOwner.client.rpc("update_channel_info", {
  p_channel_id: chId,
  p_avatar_url: missingAvatarPath,
});
assert.ifError(infoMissing.error);

const avMissing = await callSign(uViewer.token, {
  kind: "channel_avatar",
  channelId: chId,
  path: missingAvatarPath,
});
assert.equal(avMissing.status, 404, "Missing channel avatar object must return 404");
assert.equal(avMissing.data?.error, "not_found", "Missing channel avatar must report not_found");
```

- [ ] **Step 2: Gate destructive cleanup on channel absence**

In the `finally` block:

```js
const channelAbsent = await cleanup.cleanupAndVerifyChannel(admin, uOwner?.client, chId);
```

Remove channel avatar objects only when `channelAbsent` is true. Delete test users only when `channelAbsent` is true.
Keep group-chat/upload cleanup and all absence verifications unconditional so skipped destructive steps are reported as
leftovers. Update `checksVerified` to `10`.

- [ ] **Step 3: Syntax-check the suite**

Run: `node --check tests/sign-channel-media-live.mjs`
Expected: exit 0.

---

### Task 4: Staging deploy, RED→GREEN live verification, and data cleanup

**Files:** none (operational)

- [ ] **Step 1: Guard and read-only inspect**

```bash
node scripts/db-guard.mjs --expect gffdrrtatxdiucigtwdn
pnpm exec supabase db query --read-only --remote=gffdrrtatxdiucigtwdn -f <read-only-sql>
```

The query selects the three IDs with `name`, `owner_id`, `avatar_url`, message counts, and Storage object presence.
Expected: exactly three rows named `Edge Sign Test`, `owner_id` NULL, and no matching `storage.objects` rows.

- [ ] **Step 2: Run the live test against the current function and watch the new assertion fail**

Run: `node tests/sign-channel-media-live.mjs`
Expected: FAIL at `Missing channel avatar object must return 404` (current function returns 500).

- [ ] **Step 3: Deploy to Staging**

```bash
node scripts/db-guard.mjs --expect gffdrrtatxdiucigtwdn
pnpm exec supabase functions deploy sign-channel-media --project-ref gffdrrtatxdiucigtwdn --yes
pnpm exec supabase functions list --project-ref gffdrrtatxdiucigtwdn
```

Expected: deploy exits 0 and `sign-channel-media` shows a new version.

- [ ] **Step 4: Re-run the live test and watch it pass**

Run: `node tests/sign-channel-media-live.mjs`
Expected: PASS with `passed: true`, `cleanupErrors: []`, `leftovers: []`, and `checksVerified: 10`.

- [ ] **Step 5: Delete the three orphan channels after explicit approval**

```bash
node scripts/db-guard.mjs --expect gffdrrtatxdiucigtwdn
pnpm exec supabase db query --remote=gffdrrtatxdiucigtwdn --yes -f <cleanup-sql>
```

The SQL deletes dependent `messages` and referenced `file_uploads` for the exact IDs, then deletes `channels` where the ID
matches, `name = 'Edge Sign Test'`, and `owner_id IS NULL`, in one transaction.

- [ ] **Step 6: Verify cleanup**

Run the read-only query again; expected zero channel/message rows for the IDs and no new Storage objects. Optionally re-run
the live suite to confirm Staging stays clean.

---

### Task 5: Final verification and single commit

**Files:** all changed files

- [ ] **Step 1: Focused and full tests**

```bash
node --experimental-strip-types --test tests/sign-channel-media-logic.test.ts
node --experimental-strip-types --test tests/roles-permissions.test.ts
node --experimental-strip-types --test tests/channel-media-signing.test.ts
pnpm test
pnpm exec biome check supabase/functions/sign-channel-media tests/sign-channel-media-logic.test.ts tests/sign-channel-media-live.mjs tests/lib/staging-live.mjs tests/lib/staging-live.d.mts tests/roles-permissions.test.ts
```

Expected: all pass; biome reports no fixes needed.

- [ ] **Step 2: Verify branch scope and commit**

```bash
git fetch origin
git log --oneline origin/main..HEAD
git diff --stat origin/main..HEAD
git add <task files>
git commit -m "fix(edge): return 404 for missing channel media objects"
```

Expected: only task files staged and committed. Do not push or open a pull request without separate approval.
