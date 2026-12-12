import assert from "node:assert/strict";
import test from "node:test";
import jsQRImport from "jsqr";

const decodeQr = (typeof jsQRImport === "function" ? jsQRImport : jsQRImport.default) as (
  data: Uint8ClampedArray,
  width: number,
  height: number,
  options?: { inversionAttempts?: "dontInvert" | "onlyInvert" | "attemptBoth" | "invertFirst" },
) => { data: string } | null;

import {
  MAX_CHANNEL_INVITATIONS_PER_BATCH,
  parseChannelInvitationResults,
  parseCustomSilenceMinutes,
  sendChannelInvitationsInBatches,
} from "../src/features/novedades/lib/channelInvitations.ts";
import {
  canAddGroupMembers,
  canDeleteChannelPost,
  canDemoteGroupMember,
  canEditCommunityChatDescription,
  canEditCommunityChatName,
  canEditCommunityDescription,
  canEditCommunityName,
  canEditGroupInfo,
  canExpelTarget,
  canManageChannelStaff,
  canManageCommunityAdmins,
  canManageCommunityModerators,
  canModerateDeleteMessage,
  canPublishChannelPost,
  canReactInChannel,
  canRemoveGroupMember,
  canReportChannel,
  canSendChannelInvitation,
  canSendGroupMessages,
  canShareGroupLink,
  canSilenceTarget,
  canTransferCommunityOwnership,
  canUnbanCommunityMember,
  canWriteInCommunityChat,
  DEFAULT_GROUP_PERMISSIONS,
  resolveGroupPreset,
} from "../src/features/roles/lib/permissions.ts";
import { encodeQrMatrix, qrToSvgPath } from "../src/features/roles/lib/qr.ts";
import {
  createStagingTestUser,
  parseAuthorizedStagingOrigin,
  runCommunityLockIsolationScenario,
  runConcurrentChannelCreation,
  StagingCleanupVerifier,
} from "./lib/staging-live.mjs";

test("Group permissions matrix enforces OC-01 and configurable 5 toggles", () => {
  assert.deepEqual(DEFAULT_GROUP_PERMISSIONS, {
    onlyAdminsCanAddMembers: false,
    onlyAdminsCanShareLink: false,
    onlyAdminsCanSend: false,
    onlyAdminsCanEditInfo: false,
    requireAdminApproval: false,
  });
  assert.equal(resolveGroupPreset(DEFAULT_GROUP_PERMISSIONS), "open");
  assert.equal(
    resolveGroupPreset({
      onlyAdminsCanAddMembers: true,
      onlyAdminsCanShareLink: true,
      onlyAdminsCanSend: true,
      onlyAdminsCanEditInfo: true,
      requireAdminApproval: true,
    }),
    "restricted",
  );
  assert.equal(
    resolveGroupPreset({ ...DEFAULT_GROUP_PERMISSIONS, onlyAdminsCanEditInfo: true }),
    "custom",
  );

  // Member actions follow the configured flags
  assert.equal(canAddGroupMembers("member", DEFAULT_GROUP_PERMISSIONS), true);
  assert.equal(canShareGroupLink("member", DEFAULT_GROUP_PERMISSIONS), true);
  assert.equal(canSendGroupMessages("member", DEFAULT_GROUP_PERMISSIONS), true);
  assert.equal(canEditGroupInfo("member", DEFAULT_GROUP_PERMISSIONS), true);

  const locked = {
    ...DEFAULT_GROUP_PERMISSIONS,
    onlyAdminsCanAddMembers: true,
    onlyAdminsCanShareLink: true,
    onlyAdminsCanSend: true,
    onlyAdminsCanEditInfo: true,
  };
  assert.equal(canAddGroupMembers("member", locked), false);
  assert.equal(canShareGroupLink("member", locked), false);
  assert.equal(canSendGroupMessages("member", locked), false);
  assert.equal(canEditGroupInfo("member", locked), false);
  assert.equal(canEditGroupInfo("admin", locked), true);

  // OC-01: Only owner can demote or remove an admin; nobody can demote/remove owner; admin can remove member
  assert.equal(canDemoteGroupMember("admin", "admin"), false);
  assert.equal(canDemoteGroupMember("admin", "owner"), false);
  assert.equal(canDemoteGroupMember("owner", "admin"), true);
  assert.equal(canDemoteGroupMember("owner", "owner"), false);

  assert.equal(canRemoveGroupMember("admin", "admin"), false);
  assert.equal(canRemoveGroupMember("admin", "owner"), false);
  assert.equal(canRemoveGroupMember("admin", "member"), true);
  assert.equal(canRemoveGroupMember("owner", "admin"), true);
  assert.equal(canRemoveGroupMember("owner", "owner"), false);
});

test("Channel permissions matrix enforces OC-03 and OC-04", () => {
  assert.equal(canPublishChannelPost("owner"), true);
  assert.equal(canPublishChannelPost("admin"), true);
  assert.equal(canPublishChannelPost("follower"), false);
  assert.equal(canPublishChannelPost("visitor"), false);

  // OC-03: Admin deletes own posts only; owner deletes any post
  assert.equal(canDeleteChannelPost("admin", "u-admin", "u-admin"), true);
  assert.equal(canDeleteChannelPost("admin", "u-admin", "u-owner"), false);
  assert.equal(canDeleteChannelPost("owner", "u-owner", "u-admin"), true);
  assert.equal(canManageChannelStaff("admin"), false);
  assert.equal(canManageChannelStaff("owner"), true);

  // OC-04: Invitations by owner, admin, follower (not visitor); reporting by non-owner (incl. admin/follower/visitor)
  assert.equal(canSendChannelInvitation("owner"), true);
  assert.equal(canSendChannelInvitation("admin"), true);
  assert.equal(canSendChannelInvitation("follower"), true);
  assert.equal(canSendChannelInvitation("visitor"), false);

  assert.equal(canReportChannel("owner"), false);
  assert.equal(canReportChannel("admin"), true);
  assert.equal(canReportChannel("follower"), true);
  assert.equal(canReportChannel("visitor"), true);

  assert.equal(canReactInChannel(), false);
});

test("Community permissions matrix enforces moderator, OC-05, OC-06, and announcements rules", () => {
  assert.equal(canEditCommunityName("moderator"), false);
  assert.equal(canEditCommunityName("admin"), true);
  assert.equal(canEditCommunityDescription("moderator"), true);
  assert.equal(canEditCommunityChatName("moderator"), false);
  assert.equal(canEditCommunityChatDescription("moderator"), true);

  // Silencing & expulsion hierarchy
  assert.equal(canSilenceTarget("moderator", "member"), true);
  assert.equal(canSilenceTarget("moderator", "moderator"), false);
  assert.equal(canSilenceTarget("moderator", "admin"), false);
  assert.equal(canSilenceTarget("admin", "moderator"), true);
  assert.equal(canSilenceTarget("admin", "admin"), false);
  assert.equal(canSilenceTarget("owner", "admin"), true);

  assert.equal(canExpelTarget("moderator", "member"), true);
  assert.equal(canExpelTarget("moderator", "admin"), false);
  assert.equal(canUnbanCommunityMember("moderator"), false);
  assert.equal(canUnbanCommunityMember("admin"), true);

  // OC-06: Moderator can delete member and departed messages (null authorRole), NOT active admin/owner
  assert.equal(canModerateDeleteMessage("moderator", "member"), true);
  assert.equal(canModerateDeleteMessage("moderator", null), true);
  assert.equal(canModerateDeleteMessage("moderator", "admin"), false);
  assert.equal(canModerateDeleteMessage("moderator", "owner"), false);
  assert.equal(canModerateDeleteMessage("admin", "owner"), false);
  assert.equal(canModerateDeleteMessage("admin", "moderator"), true);
  assert.equal(canModerateDeleteMessage("owner", "admin"), true);

  // OC-05: Ownership transfer
  assert.equal(canTransferCommunityOwnership("owner", "u-owner", "u-member"), true);
  assert.equal(canTransferCommunityOwnership("owner", "u-owner", "u-owner"), false);
  assert.equal(canTransferCommunityOwnership("admin", "u-admin", "u-member"), false);

  // Announcements & write_policy
  assert.equal(
    canWriteInCommunityChat({
      role: "moderator",
      systemRole: "announcements",
      writePolicy: "admins",
      isAnnouncementWriter: true,
      silencedUntil: null,
    }),
    true,
  );
  assert.equal(
    canWriteInCommunityChat({
      role: "moderator",
      systemRole: "announcements",
      writePolicy: "admins",
      isAnnouncementWriter: false,
      silencedUntil: null,
    }),
    false,
  );
  assert.equal(
    canWriteInCommunityChat({
      role: "member",
      systemRole: null,
      writePolicy: "all",
      isAnnouncementWriter: false,
      silencedUntil: new Date(Date.now() + 60_000).toISOString(),
    }),
    false,
  );

  // Finding 5: community admin promotion is owner-only; moderators manageable by admin/owner
  assert.equal(canManageCommunityAdmins("owner"), true);
  assert.equal(canManageCommunityAdmins("admin"), false);
  assert.equal(canManageCommunityAdmins("moderator"), false);
  assert.equal(canManageCommunityModerators("admin"), true);
  assert.equal(canManageCommunityModerators("moderator"), false);
});

test("parseChannelInvitationResults distinguishes partial successes, failures, and missing entries", () => {
  const mixed = parseChannelInvitationResults(
    [
      { recipient_id: "u1", id: "inv-1", ok: true },
      { recipient_id: "u2", ok: false, reason: "ineligible" },
    ],
    ["u1", "u2", "u3"],
  );
  assert.deepEqual(mixed.succeeded, ["u1"]);
  assert.deepEqual(mixed.failed, [
    { recipientId: "u2", reason: "ineligible" },
    { recipientId: "u3", reason: "unavailable" },
  ]);

  const invalid = parseChannelInvitationResults(null, ["u1"]);
  assert.deepEqual(invalid.succeeded, []);
  assert.deepEqual(invalid.failed, [{ recipientId: "u1", reason: "unavailable" }]);
});

test("parseCustomSilenceMinutes validates bounds and integer minutes", () => {
  assert.equal(parseCustomSilenceMinutes("10"), 600_000);
  assert.equal(parseCustomSilenceMinutes("43200"), 43200 * 60_000);
  assert.equal(parseCustomSilenceMinutes("0"), null);
  assert.equal(parseCustomSilenceMinutes("-5"), null);
  assert.equal(parseCustomSilenceMinutes("1.5"), null);
  assert.equal(parseCustomSilenceMinutes("50000"), null);
});

test("encodeQrMatrix preserves timing modules, valid BCH format copies, 4-module quiet zone, and round-trips via independent decoder", () => {
  for (const url of [
    "https://a.co/1",
    "https://silverchat.test/chats/join/9f66c2740ab04c23ad79541ed8b57e13",
    "https://silverchat.app/chats/join/tok_abcdefghijklmnopqrstuvwxyz1234567890_extra_len",
    "https://silverchat.app/chats/join/tok_v7_version_bits_coverage_abcdefghijklmnopqrstuvwxyz0123456789_ABCDEFGHIJKLMNOPQRSTUVWXYZ_0123456789",
  ]) {
    const qr = encodeQrMatrix(url);
    assert.ok(qr.version >= 1 && qr.version <= 10);
    assert.equal(qr.modules.length, qr.size * qr.size);
    const n = qr.size;
    const at = (r: number, c: number) => (qr.modules[r * n + c] ? 1 : 0);

    // 7x7 finders + dark module + unbroken alternating timing patterns on row/col 6
    assert.equal(at(3, 3), 1);
    assert.equal(at(3, n - 4), 1);
    assert.equal(at(n - 4, 3), 1);
    assert.equal(at(1, 1), 0);
    assert.equal(at(4 * qr.version + 9, 8), 1);
    for (let i = 8; i < n - 8; i++) {
      assert.equal(at(6, i), i % 2 === 0 ? 1 : 0, `Row 6 timing broken at col ${i}`);
      assert.equal(at(i, 6), i % 2 === 0 ? 1 : 0, `Col 6 timing broken at row ${i}`);
    }

    // Read both redundant 15-bit format copies (ISO/IEC 18004 Figure 25 coordinates)
    const copy1 =
      (at(0, 8) << 0) |
      (at(1, 8) << 1) |
      (at(2, 8) << 2) |
      (at(3, 8) << 3) |
      (at(4, 8) << 4) |
      (at(5, 8) << 5) |
      (at(7, 8) << 6) |
      (at(8, 8) << 7) |
      (at(8, 7) << 8) |
      (at(8, 5) << 9) |
      (at(8, 4) << 10) |
      (at(8, 3) << 11) |
      (at(8, 2) << 12) |
      (at(8, 1) << 13) |
      (at(8, 0) << 14);
    const copy2 =
      (at(8, n - 1) << 0) |
      (at(8, n - 2) << 1) |
      (at(8, n - 3) << 2) |
      (at(8, n - 4) << 3) |
      (at(8, n - 5) << 4) |
      (at(8, n - 6) << 5) |
      (at(8, n - 7) << 6) |
      (at(8, n - 8) << 7) |
      (at(n - 7, 8) << 8) |
      (at(n - 6, 8) << 9) |
      (at(n - 5, 8) << 10) |
      (at(n - 4, 8) << 11) |
      (at(n - 3, 8) << 12) |
      (at(n - 2, 8) << 13) |
      (at(n - 1, 8) << 14);
    assert.equal(copy1, copy2, "Redundant format copies must match identically");

    // Verify EC level L (01) and valid BCH(15, 5) syndrome after unmasking with 0x5412
    const unmasked = copy1 ^ 0x5412;
    assert.equal((unmasked >>> 13) & 0x3, 0b01, "Expected EC level L");
    let rem = unmasked;
    for (let i = 4; i >= 0; i--) {
      if (rem & (1 << (i + 10))) rem ^= 0x537 << i;
    }
    assert.equal(rem, 0, "Format info BCH syndrome must be zero");

    // Default SVG quiet zone margin is >= 4 modules (x,y coordinates start at >= 4)
    const path = qrToSvgPath(qr);
    assert.ok(
      path.startsWith("M4,4h1v1h-1z"),
      "Expected 4-module quiet zone around top-left finder",
    );

    // Rasterize matrix + 4-module quiet zone into RGBA and decode with independent jsQR decoder
    const margin = 4;
    const scale = 4;
    const dim = (n + margin * 2) * scale;
    const rgba = new Uint8ClampedArray(dim * dim * 4);
    rgba.fill(255);
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (!qr.modules[r * n + c]) continue;
        for (let py = 0; py < scale; py++) {
          for (let px = 0; px < scale; px++) {
            const x = (c + margin) * scale + px;
            const y = (r + margin) * scale + py;
            const off = (y * dim + x) * 4;
            rgba[off] = 17;
            rgba[off + 1] = 17;
            rgba[off + 2] = 17;
          }
        }
      }
    }
    const decoded = decodeQr(rgba, dim, dim, { inversionAttempts: "dontInvert" });
    assert.equal(decoded?.data, url, `Independent jsQR decoder mismatch for version ${qr.version}`);
  }
});

test("sendChannelInvitationsInBatches splits >50 recipients, preserves cross-batch progress, and retries remainder", async () => {
  const recipients = Array.from({ length: 51 }, (_, i) => `u-${i + 1}`);
  const batchesSeen: string[][] = [];
  const progressed: string[] = [];

  const firstAttempt = await sendChannelInvitationsInBatches({
    channelId: "ch-1",
    recipientIds: recipients,
    getInvitationId: (id) => `inv-${id}`,
    onBatchSucceeded: (ids) => progressed.push(...ids),
    sendBatch: async (_channelId, batch) => {
      batchesSeen.push(batch.map((b) => b.recipient_id));
      assert.ok(batch.length <= MAX_CHANNEL_INVITATIONS_PER_BATCH);
      if (batchesSeen.length === 1) {
        return {
          data: batch.map((item) =>
            item.recipient_id === "u-2"
              ? { recipient_id: item.recipient_id, ok: false, reason: "ineligible" }
              : { recipient_id: item.recipient_id, id: item.id, ok: true },
          ),
          error: null,
        };
      }
      return { data: null, error: { message: "Batch 2 failed" } };
    },
  });

  assert.deepEqual(
    batchesSeen.map((b) => b.length),
    [50, 1],
  );
  assert.equal(firstAttempt.succeeded.length, 49);
  assert.equal(progressed.length, 49);
  assert.deepEqual(
    firstAttempt.failed.map((f) => f.recipientId),
    ["u-2", "u-51"],
  );
  assert.equal(firstAttempt.error?.message, "Batch 2 failed");

  const sentSet = new Set(firstAttempt.succeeded);
  const remaining = recipients.filter((id) => !sentSet.has(id));
  const retryBatches: string[][] = [];
  const retryAttempt = await sendChannelInvitationsInBatches({
    channelId: "ch-1",
    recipientIds: remaining,
    getInvitationId: (id) => `inv-${id}`,
    sendBatch: async (_channelId, batch) => {
      retryBatches.push(batch.map((b) => b.recipient_id));
      return {
        data: batch.map((item) => ({ recipient_id: item.recipient_id, id: item.id, ok: true })),
        error: null,
      };
    },
  });

  assert.deepEqual(retryBatches, [["u-2", "u-51"]]);
  assert.deepEqual(retryAttempt.failed, []);
  assert.equal(retryAttempt.error, null);
});

test("parseAuthorizedStagingOrigin binds origin to Staging ref before credential retrieval", () => {
  assert.equal(
    parseAuthorizedStagingOrigin(undefined, undefined),
    "https://gffdrrtatxdiucigtwdn.supabase.co",
  );
  assert.equal(
    parseAuthorizedStagingOrigin(
      "gffdrrtatxdiucigtwdn",
      "https://gffdrrtatxdiucigtwdn.supabase.co/",
    ),
    "https://gffdrrtatxdiucigtwdn.supabase.co",
  );
  assert.throws(() => parseAuthorizedStagingOrigin("lmzbaxlojgsdwgcxkmzx", undefined));
  assert.throws(() =>
    parseAuthorizedStagingOrigin("gffdrrtatxdiucigtwdn", "http://gffdrrtatxdiucigtwdn.supabase.co"),
  );
  assert.throws(() =>
    parseAuthorizedStagingOrigin(
      "gffdrrtatxdiucigtwdn",
      "https://lmzbaxlojgsdwgcxkmzx.supabase.co",
    ),
  );
  assert.throws(() =>
    parseAuthorizedStagingOrigin(
      "gffdrrtatxdiucigtwdn",
      "https://gffdrrtatxdiucigtwdn.supabase.co/rest/v1",
    ),
  );
});

test("StagingCleanupVerifier fails on non-404 bucket check (e.g. 503), leftover resources, and derives passed from cleanup", async () => {
  // 1. 404 / "Bucket not found" succeeds cleanly
  const cleanVerifier = new StagingCleanupVerifier();
  await cleanVerifier.verifyBucketAbsent(
    {
      storage: {
        getBucket: async () => ({
          data: null,
          error: { message: "Bucket not found", statusCode: "404" },
        }),
      },
    },
    "channel-media",
  );
  const okLines: string[] = [];
  const okSummary = cleanVerifier.emitSummary(
    { suite: "offline-clean", origin: "https://gffdrrtatxdiucigtwdn.supabase.co", passed: true },
    (l) => okLines.push(l),
  );
  assert.equal(okSummary.passed, true);
  assert.equal(okLines.length, 1);

  // 2. Synthetic Storage 503 during getBucket MUST fail and set passed=false even when primaryPassed=true
  const errVerifier = new StagingCleanupVerifier();
  await errVerifier.verifyBucketAbsent(
    {
      storage: {
        getBucket: async () => ({
          data: null,
          error: { message: "Service Unavailable", status: 503 },
        }),
      },
    },
    "channel-media",
  );
  const errLines: string[] = [];
  assert.throws(
    () =>
      errVerifier.emitSummary(
        { suite: "offline-503", origin: "https://gffdrrtatxdiucigtwdn.supabase.co", passed: true },
        (l) => errLines.push(l),
      ),
    /Staging cleanup verification failed/,
  );
  const errParsed = JSON.parse(errLines[0] ?? "{}") as {
    passed?: boolean;
    cleanup?: { cleanupErrors?: string[]; leftovers?: string[] };
  };
  assert.equal(errParsed.passed, false);
  assert.equal(errParsed.cleanup?.cleanupErrors?.length, 1);

  // 3. Existing bucket / leftover resource MUST fail with passed=false and non-empty leftovers
  const leftoverVerifier = new StagingCleanupVerifier();
  await leftoverVerifier.verifyBucketAbsent(
    {
      storage: {
        getBucket: async () => ({ data: { id: "channel-media" }, error: null }),
      },
    },
    "channel-media",
  );
  const leftoverLines: string[] = [];
  assert.throws(
    () =>
      leftoverVerifier.emitSummary(
        {
          suite: "offline-leftover",
          origin: "https://gffdrrtatxdiucigtwdn.supabase.co",
          passed: true,
        },
        (l) => leftoverLines.push(l),
      ),
    /Staging cleanup verification failed/,
  );
  const leftoverParsed = JSON.parse(leftoverLines[0] ?? "{}") as {
    passed?: boolean;
    cleanup?: { leftovers?: string[] };
  };
  assert.equal(leftoverParsed.passed, false);
  assert.deepEqual(leftoverParsed.cleanup?.leftovers, ["bucket:channel-media"]);
});

test("createStagingTestUser registers created user ID before sign-in so partial auth failure cleans up", async () => {
  const registered: string[] = [];
  await assert.rejects(
    () =>
      createStagingTestUser({
        url: "https://gffdrrtatxdiucigtwdn.supabase.co",
        publishableKey: "anon",
        prefix: "srp-test",
        tag: "auth-fail",
        registeredUserIds: registered,
        admin: {
          auth: {
            admin: {
              createUser: async () => ({ data: { user: { id: "user-partial-1" } }, error: null }),
            },
          },
        },
        createClientFn: () => ({
          auth: {
            signInWithPassword: async () => ({
              data: null,
              error: new Error("Simulated auth outage"),
            }),
          },
        }),
      }),
    /Simulated auth outage/,
  );
  assert.deepEqual(registered, ["user-partial-1"]);
});

test("createStagingTestUser falls back to an admin magic link when password sign-in is captcha-blocked", async () => {
  const registered: string[] = [];
  let verifiedToken: string | undefined;
  const result = await createStagingTestUser({
    url: "https://gffdrrtatxdiucigtwdn.supabase.co",
    publishableKey: "anon",
    prefix: "srp-test",
    tag: "captcha",
    registeredUserIds: registered,
    admin: {
      auth: {
        admin: {
          createUser: async () => ({ data: { user: { id: "user-captcha-1" } }, error: null }),
          generateLink: async () => ({
            data: { properties: { hashed_token: "hash-123" } },
            error: null,
          }),
        },
      },
    },
    createClientFn: () => ({
      auth: {
        signInWithPassword: async () => ({
          data: null,
          error: Object.assign(new Error("captcha protection"), { code: "captcha_failed" }),
        }),
        verifyOtp: async ({ token_hash }: { token_hash: string }) => {
          verifiedToken = token_hash;
          return { data: { session: { access_token: "token-abc" } }, error: null };
        },
      },
    }),
  });
  assert.equal(result.token, "token-abc");
  assert.equal(verifiedToken, "hash-123");
  assert.deepEqual(registered, ["user-captcha-1"]);
});

test("StagingCleanupVerifier rejects 503 'Upstream service not found' on both bucket and user checks", async () => {
  const verifier = new StagingCleanupVerifier();
  await verifier.verifyBucketAbsent(
    {
      storage: {
        getBucket: async () => ({
          data: null,
          error: { status: 503, message: "Upstream service not found" },
        }),
      },
    },
    "channel-media",
  );
  await verifier.verifyUserAbsent(
    {
      auth: {
        admin: {
          getUserById: async () => ({
            data: null,
            error: { status: 503, message: "Upstream service not found" },
          }),
        },
      },
    },
    "user-503",
  );
  const lines: string[] = [];
  assert.throws(
    () =>
      verifier.emitSummary(
        {
          suite: "offline-503-not-found",
          origin: "https://gffdrrtatxdiucigtwdn.supabase.co",
          passed: true,
        },
        (l) => lines.push(l),
      ),
    /Staging cleanup verification failed/,
  );
  const parsed = JSON.parse(lines[0] ?? "{}") as {
    passed?: boolean;
    cleanup?: { cleanupErrors?: string[] };
  };
  assert.equal(parsed.passed, false);
  assert.equal(parsed.cleanup?.cleanupErrors?.length, 2);
});

test("runConcurrentChannelCreation tracks draft channel ID before dispatch and cleanup handles present or absent fixture", async () => {
  let trackedId: string | undefined;
  let callCount = 0;
  await assert.rejects(
    () =>
      runConcurrentChannelCreation({
        draftId: "00000000-0000-4000-8000-000000000999",
        name: "Partial Fail",
        slug: "partial-fail",
        description: "Test",
        onTrackChannelId: (id) => {
          trackedId = id;
        },
        ownerClient: {
          rpc: async () => {
            callCount++;
            if (callCount === 1) {
              return { data: "00000000-0000-4000-8000-000000000999", error: null };
            }
            return { data: null, error: { message: "Second call failed" } };
          },
        },
      }),
    /Second call failed/,
  );
  assert.equal(
    trackedId,
    "00000000-0000-4000-8000-000000000999",
    "Draft channel ID must be tracked before dispatch",
  );

  // Present fixture: dependents deleted, channel deleted, then verified absent
  let rowExists = true;
  let deletedViaRpc = false;
  let messagesDeleted = false;
  let uploadsDeleted = false;
  const presentVerifier = new StagingCleanupVerifier();
  const presentChannel = await presentVerifier.cleanupAndVerifyChannel(
    {
      from: (table: string) => {
        if (table === "messages") {
          return {
            select: () => ({
              eq: async () => ({
                data: [{ id: "msg-1", file_upload_id: "upload-1" }],
                error: null,
              }),
              or: async () => ({ data: [], error: null }),
            }),
            delete: () => ({
              eq: async () => {
                messagesDeleted = true;
                return { error: null };
              },
            }),
          };
        }
        if (table === "stories") {
          return {
            select: () => ({
              or: async () => ({ data: [], error: null }),
            }),
          };
        }
        if (table === "file_uploads") {
          return {
            delete: () => ({
              in: async () => {
                uploadsDeleted = true;
                return { error: null };
              },
            }),
          };
        }
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: rowExists ? { id: trackedId } : null,
                error: null,
              }),
            }),
          }),
          delete: () => ({
            eq: async () => {
              rowExists = false;
              return { error: null };
            },
          }),
        };
      },
    },
    {
      rpc: async () => {
        deletedViaRpc = true;
        rowExists = false;
        return { error: null };
      },
    },
    trackedId,
  );
  assert.equal(presentChannel, true, "Cleanup must report the channel absent");
  assert.equal(deletedViaRpc, true, "Owner RPC delete must be attempted");
  assert.equal(messagesDeleted, true, "Dependent messages must be deleted before the channel");
  assert.equal(uploadsDeleted, true, "Dependent uploads must be deleted before the channel");
  const presentSummary = presentVerifier.emitSummary(
    {
      suite: "channel-present-cleanup",
      origin: "https://gffdrrtatxdiucigtwdn.supabase.co",
      passed: false,
    },
    () => {},
  );
  assert.equal(presentSummary.passed, false);
  assert.deepEqual(presentSummary.cleanup.cleanupErrors, []);
  assert.deepEqual(presentSummary.cleanup.leftovers, []);
  assert.equal(presentSummary.cleanup.checkedCounts.channels, 1);

  // Absent fixture (both creates failed): skips delete without error and verifies absence
  const absentVerifier = new StagingCleanupVerifier();
  const absentChannel = await absentVerifier.cleanupAndVerifyChannel(
    {
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: null, error: null }),
          }),
        }),
      }),
    },
    {
      rpc: async () => ({ error: { message: "Should not be called when absent" } }),
    },
    trackedId,
  );
  assert.equal(absentChannel, true, "Cleanup must report the absent fixture clean");
  const absentSummary = absentVerifier.emitSummary(
    {
      suite: "channel-absent-cleanup",
      origin: "https://gffdrrtatxdiucigtwdn.supabase.co",
      passed: true,
    },
    () => {},
  );
  assert.equal(absentSummary.passed, true);
  assert.equal(absentSummary.cleanup.checkedCounts.channels, 1);

  // Failed channel delete: the verifier reports the leftover and returns false
  const leftoverVerifier = new StagingCleanupVerifier();
  const leftoverChannel = await leftoverVerifier.cleanupAndVerifyChannel(
    {
      from: (table: string) => {
        if (table === "messages") {
          return {
            select: () => ({ eq: async () => ({ data: [], error: null }) }),
            delete: () => ({ eq: async () => ({ error: null }) }),
          };
        }
        if (table === "file_uploads") {
          return { delete: () => ({ in: async () => ({ error: null }) }) };
        }
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: { id: trackedId }, error: null }),
            }),
          }),
          delete: () => ({ eq: async () => ({ error: null }) }),
        };
      },
    },
    { rpc: async () => ({ error: { message: "Owner delete failed" } }) },
    trackedId,
  );
  assert.equal(leftoverChannel, false, "Cleanup must report a remaining channel");
  assert.throws(
    () =>
      leftoverVerifier.emitSummary(
        {
          suite: "channel-leftover-cleanup",
          origin: "https://gffdrrtatxdiucigtwdn.supabase.co",
          passed: false,
        },
        () => {},
      ),
    (error) => error instanceof Error && error.message.includes(`channels:${trackedId}`),
    "Leftover channel must fail the cleanup summary",
  );
});

test("cleanupAndVerifyChannel records a rejected initial select as a cleanup error and returns false", async () => {
  const verifier = new StagingCleanupVerifier();
  const channelId = "00000000-0000-4000-8000-000000000abc";
  const cleaned = await verifier.cleanupAndVerifyChannel(
    {
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: () => Promise.reject(new Error("client exploded")),
          }),
        }),
      }),
    },
    { rpc: async () => ({ error: { message: "Should not be called on rejected select" } }) },
    channelId,
  );
  assert.equal(cleaned, false, "A rejected select must return false instead of rejecting");
  const lines: string[] = [];
  assert.throws(
    () =>
      verifier.emitSummary(
        {
          suite: "channel-rejected-select",
          origin: "https://gffdrrtatxdiucigtwdn.supabase.co",
          passed: true,
        },
        (l) => lines.push(l),
      ),
    (error) =>
      error instanceof Error &&
      error.message.includes("select channel") &&
      error.message.includes("client exploded"),
    "The rejected select must surface through the cleanup summary",
  );
  const parsed = JSON.parse(lines[0] ?? "{}") as {
    passed?: boolean;
    cleanup?: { cleanupErrors?: string[] };
  };
  assert.equal(parsed.passed, false);
  assert.equal(parsed.cleanup?.cleanupErrors?.length, 1);
});

test("cleanupAndVerifyChannel deletes only uploads unreferenced by remaining messages or stories", async () => {
  const deletedUploadIds: string[] = [];
  let channelMessagesDeleted = false;
  let channelRowExists = true;
  const verifier = new StagingCleanupVerifier();
  const cleaned = await verifier.cleanupAndVerifyChannel(
    {
      from: (table: string) => {
        if (table === "messages") {
          return {
            select: () => ({
              eq: async () => ({
                data: [
                  {
                    id: "msg-1",
                    file_upload_id: "upload-shared-message",
                    media_thumbnail_upload_id: null,
                  },
                  {
                    id: "msg-2",
                    file_upload_id: null,
                    media_thumbnail_upload_id: "upload-shared-thumb",
                  },
                  {
                    id: "msg-3",
                    file_upload_id: "upload-orphan",
                    media_thumbnail_upload_id: null,
                  },
                ],
                error: null,
              }),
              or: async () => ({
                data: channelMessagesDeleted
                  ? [
                      {
                        id: "msg-fwd",
                        file_upload_id: "upload-shared-message",
                        media_thumbnail_upload_id: null,
                      },
                    ]
                  : [],
                error: null,
              }),
            }),
            delete: () => ({
              eq: async () => {
                channelMessagesDeleted = true;
                return { error: null };
              },
            }),
          };
        }
        if (table === "stories") {
          return {
            select: () => ({
              or: async () => ({
                data: [
                  {
                    id: "story-1",
                    file_upload_id: null,
                    media_thumbnail_upload_id: "upload-shared-thumb",
                  },
                ],
                error: null,
              }),
            }),
          };
        }
        if (table === "file_uploads") {
          return {
            delete: () => ({
              in: async (_column: string, ids: string[]) => {
                deletedUploadIds.push(...ids);
                return { error: null };
              },
            }),
          };
        }
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: channelRowExists ? { id: "chan-1" } : null,
                error: null,
              }),
            }),
          }),
          delete: () => ({
            eq: async () => {
              channelRowExists = false;
              return { error: null };
            },
          }),
        };
      },
    },
    {
      rpc: async () => {
        channelRowExists = false;
        return { error: null };
      },
    },
    "chan-1",
  );
  assert.equal(cleaned, true, "Cleanup must report the channel absent");
  assert.deepEqual(
    deletedUploadIds,
    ["upload-orphan"],
    "Uploads still referenced by remaining messages or stories must not be deleted",
  );
  const summary = verifier.emitSummary(
    {
      suite: "channel-shared-uploads",
      origin: "https://gffdrrtatxdiucigtwdn.supabase.co",
      passed: true,
    },
    () => {},
  );
  assert.equal(summary.passed, true);
});

test("runCommunityLockIsolationScenario handles early child exit 23 without unhandled rejection, rejects negative control without DB lock, and enforces lock-before-writes ordering under delayed acquisition", async () => {
  // 1. Early child exit 23 during first control probe must settle cleanly, emit zero unhandledRejection, and reach outer cleanup
  let unhandledCount = 0;
  const onUnhandled = () => {
    unhandledCount++;
  };
  process.on("unhandledRejection", onUnhandled);
  try {
    let primaryPassed = false;
    const verifier = new StagingCleanupVerifier();
    let scenarioError: unknown = null;
    try {
      await runCommunityLockIsolationScenario({
        probeHoldThresholdMs: 200,
        spawnLockHolder: () => {
          const exitCbs: Array<(...args: unknown[]) => void> = [];
          setTimeout(() => {
            for (const cb of exitCbs) cb(23);
          }, 20);
          return {
            killed: false,
            kill() {
              this.killed = true;
            },
            once(ev, cb) {
              if (ev === "exit") exitCbs.push(cb);
            },
          };
        },
        probeControlWrite: async () => {
          await new Promise((r) => setTimeout(r, 400));
          return { error: null };
        },
        confirmLockHeld: async () => ({ confirmed: true }),
        runUnrelatedWrites: async () => [{ error: null }, { error: null }],
        signalUnrelatedWritesCompleted: async () => ({ error: null }),
      });
      primaryPassed = true;
    } catch (err) {
      scenarioError = err;
    }
    const summaryLines: string[] = [];
    const summary = verifier.emitSummary(
      {
        suite: "early-child-exit-23",
        origin: "https://gffdrrtatxdiucigtwdn.supabase.co",
        passed: primaryPassed,
      },
      (l) => summaryLines.push(l),
    );
    await new Promise((r) => setTimeout(r, 50));
    assert.equal(unhandledCount, 0, "Early child exit must not trigger unhandledRejection");
    assert.ok(
      scenarioError instanceof Error && /Lock holder exited 23/.test(scenarioError.message),
    );
    assert.equal(summary.passed, false);
  } finally {
    process.off("unhandledRejection", onUnhandled);
  }

  // 2. Negative control: child only sleeps (no DB lock observed), control insert resolves slowly, unrelated sends return immediately -> MUST fail
  await assert.rejects(
    () =>
      runCommunityLockIsolationScenario({
        probeHoldThresholdMs: 40,
        spawnLockHolder: () => {
          const dataCbs: Array<(chunk: string) => void> = [];
          const exitCbs: Array<(...args: unknown[]) => void> = [];
          setTimeout(() => {
            for (const cb of dataCbs) {
              cb(
                JSON.stringify({
                  rows: [
                    {
                      holder_pid: 1001,
                      blocked_pid: null,
                      phase1_gate_pid: null,
                      phase3_gate_pid: null,
                      blocked_at_start: false,
                      blocked_at_end: false,
                    },
                  ],
                }),
              );
            }
            for (const cb of exitCbs) cb(0);
          }, 120);
          return {
            killed: false,
            kill() {
              this.killed = true;
            },
            stdout: {
              on(ev, cb) {
                if (ev === "data") dataCbs.push(cb);
              },
            },
            once(ev, cb) {
              if (ev === "exit") exitCbs.push(cb);
            },
          };
        },
        probeControlWrite: async () => {
          await new Promise((r) => setTimeout(r, 150));
          return { error: null };
        },
        confirmLockHeld: async () => ({ confirmed: true }),
        runUnrelatedWrites: async () => [{ error: null }, { error: null }],
        signalUnrelatedWritesCompleted: async () => ({ error: null }),
      }),
    /Database lock observation must confirm holder_pid blocked control session/,
  );

  // 3a. Delayed acquisition regression (reverse order rejection): if unrelated writes ran at ~50ms
  // BEFORE the holder actually acquired the lock and observed the blocked control session at 140ms,
  // the scenario MUST reject.
  await assert.rejects(
    () =>
      runCommunityLockIsolationScenario({
        probeHoldThresholdMs: 40,
        spawnLockHolder: () => {
          const dataCbs: Array<(chunk: string) => void> = [];
          const exitCbs: Array<(...args: unknown[]) => void> = [];
          setTimeout(() => {
            for (const cb of dataCbs) {
              cb(
                JSON.stringify({
                  rows: [
                    {
                      holder_pid: 2001,
                      blocked_pid: 2002,
                      phase1_gate_pid: 2003,
                      phase3_gate_pid: 2004,
                      blocked_at_start: true,
                      blocked_at_end: true,
                      first_observed_elapsed_ms: 140,
                      second_observed_elapsed_ms: 390,
                    },
                  ],
                }),
              );
            }
            for (const cb of exitCbs) cb(0);
          }, 160);
          return {
            killed: false,
            kill() {
              this.killed = true;
            },
            stdout: {
              on(ev, cb) {
                if (ev === "data") dataCbs.push(cb);
              },
            },
            once(ev, cb) {
              if (ev === "exit") exitCbs.push(cb);
            },
          };
        },
        probeControlWrite: async () => {
          await new Promise((r) => setTimeout(r, 200));
          return { error: null };
        },
        // Spoofed/premature confirmation at 40ms before the DB actually observed the lock at 140ms
        confirmLockHeld: async () => ({ confirmed: true }),
        runUnrelatedWrites: async () => [{ error: null }, { error: null }],
        signalUnrelatedWritesCompleted: async () => ({ error: null }),
      }),
    /Database lock observations \[140ms, 390ms\] must bracket unrelated writes/,
  );

  // 3b. Delayed acquisition gated by confirmLockHeld: when the control request is delayed in flight
  // (reaching the DB and getting locked only at ~120ms, after the 40ms probe threshold),
  // confirmLockHeld waits for the DB lock observation before resolving, so runUnrelatedWrites is
  // NEVER dispatched before 120ms, and the holder stays open until signalUnrelatedWritesCompleted.
  const t0 = performance.now();
  let lockAcquiredAndControlBlockedAtMs = 0;
  let unrelatedDispatchedAtMs = 0;
  let unrelatedCompletedAtMs = 0;
  let secondSampleAndReleaseAtMs = 0;
  let releaseControl!: () => void;
  const controlGate = new Promise<void>((r) => {
    releaseControl = r;
  });
  let releaseHolderExit!: () => void;
  const holderExitGate = new Promise<void>((r) => {
    releaseHolderExit = r;
  });
  const stdoutCbs: Array<(chunk: string) => void> = [];
  const exitCbs: Array<(...args: unknown[]) => void> = [];

  const outcome = await runCommunityLockIsolationScenario({
    probeHoldThresholdMs: 40,
    spawnLockHolder: () => {
      void holderExitGate.then(() => {
        for (const cb of stdoutCbs) {
          cb(
            JSON.stringify({
              rows: [
                {
                  holder_pid: 3001,
                  blocked_pid: 3002,
                  phase1_gate_pid: 3003,
                  phase3_gate_pid: 3004,
                  blocked_at_start: true,
                  blocked_at_end: true,
                  first_observed_elapsed_ms: lockAcquiredAndControlBlockedAtMs,
                  second_observed_elapsed_ms: secondSampleAndReleaseAtMs,
                },
              ],
            }),
          );
        }
        for (const cb of exitCbs) cb(0);
      });
      return {
        killed: false,
        kill() {
          this.killed = true;
        },
        stdout: {
          on(ev, cb) {
            if (ev === "data") stdoutCbs.push(cb);
          },
        },
        once(ev, cb) {
          if (ev === "exit") exitCbs.push(cb);
        },
      };
    },
    probeControlWrite: async () => {
      await controlGate;
      return { error: null };
    },
    confirmLockHeld: async () => {
      // Simulate delayed lock acquisition + control arrival at ~120ms (well after 40ms threshold)
      await new Promise((r) => setTimeout(r, 85));
      lockAcquiredAndControlBlockedAtMs = Math.round(performance.now() - t0);
      return { confirmed: true };
    },
    runUnrelatedWrites: async () => {
      unrelatedDispatchedAtMs = Math.round(performance.now() - t0);
      await new Promise((r) => setTimeout(r, 25));
      unrelatedCompletedAtMs = Math.round(performance.now() - t0);
      return [{ error: null }, { error: null }];
    },
    signalUnrelatedWritesCompleted: async () => {
      secondSampleAndReleaseAtMs = Math.round(performance.now() - t0);
      releaseHolderExit();
      setTimeout(() => releaseControl(), 15);
      return { error: null };
    },
  });

  assert.ok(
    lockAcquiredAndControlBlockedAtMs >= 100 &&
      unrelatedDispatchedAtMs >= lockAcquiredAndControlBlockedAtMs &&
      unrelatedCompletedAtMs >= unrelatedDispatchedAtMs &&
      secondSampleAndReleaseAtMs >= unrelatedCompletedAtMs,
    `Expected strict event order lockConfirmed(${lockAcquiredAndControlBlockedAtMs}) <= unrelatedDispatch(${unrelatedDispatchedAtMs}) <= unrelatedDone(${unrelatedCompletedAtMs}) <= secondSample(${secondSampleAndReleaseAtMs})`,
  );
  assert.equal(outcome.dbLockVerifiedAtStart, true);
  assert.equal(outcome.dbLockVerifiedAfterUnrelatedWindow, true);
});
