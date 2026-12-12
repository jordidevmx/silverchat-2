# sign-channel-media missing avatar handling — design

## Intent

Issue #134: opening the Channels tab on Staging produced `POST /functions/v1/sign-channel-media` 500 responses for three
orphan public channels whose `avatar_url` points to objects that no longer exist in Storage. The API must distinguish a
missing media object (client-visible `404`) from a real signing failure (`500`), and the live Staging test must never leave
channels behind when its cleanup fails.

## Goals

- Return `404 { "error": "not_found" }` when Storage reports that the authorized object does not exist.
- Keep `500 { "error": "signing_failed" }` for any other signing failure, without leaking internal Storage messages.
- Make `tests/sign-channel-media-live.mjs` cleanup deterministic: remove dependent messages/uploads, verify the channel is
  absent, and only then remove its avatar objects and test users.
- Cover the new behavior with a pure unit test and a live Staging assertion.
- Remove the three orphan `Edge Sign Test` channels from Staging after a read-only verification.

## Non-goals

- No change to `authorize_channel_avatar_read` or channel authorization rules.
- No UI code change. `<Avatar>` already falls back to initials when `useAvatarUrl` errors; the issue is the upstream 500.
- No schema migration and no dependency changes.
- No Production deployment or data change.
- No repo-wide orphan-avatar sweeper; only the three reported channels are cleaned up.

## Constraints

- Edge logic must stay portable: pure classification in `logic.ts`, thin `Deno.serve` wrapper in `index.ts`.
- Storage error shapes vary (`status`, `statusCode`, `code`, message), so classification tolerates all known forms and
  excludes bucket-level failures from the 404 path.
- Staging writes require `node scripts/db-guard.mjs --expect gffdrrtatxdiucigtwdn` first.
- Repository artifacts and commit messages are English.

## Approaches considered

1. **Error classification (chosen).** Inspect the `createSignedUrl` error and map missing-object shapes to 404. One
   Storage round trip, no extra load, testable as a pure function.
2. **Existence probe after failure.** Call `info`/`list` after a failed sign to decide 404 vs 500. Adds a second Storage
   call on every failure and depends on newer Storage API methods; rejected.
3. **Pre-check existence before signing.** Extra round trip on every successful avatar request; rejected.

## Decisions

- Missing-object detection accepts `status === 404`, `statusCode === 404` (including the 400-wrapped form), `code` of
  `not_found`/`notfound`/`nosuchkey`, and the exact messages `Object not found` / `The resource was not found`.
- `Bucket not found` and bucket codes always map to 500: a missing bucket is server misconfiguration, not a dead avatar.
- `cleanupAndVerifyChannel` returns whether the channel row is absent. Callers gate destructive object/user cleanup on that
  value, and verification still reports any leftover object/user.
- The live test adds a channel avatar path with no stored object and asserts 404 + `not_found`.

## Review focus

- A missing avatar must produce one expected 404, no UI error state, and no circuit-breaker/outage flag.
- A real Storage outage must remain a 500 so monitoring and retry behavior still work.
- A channel delete failure must leave a coherent fixture (channel + avatar + owner) instead of an orphan.

## Left to the builder

- Exact helper body and test naming, following existing `send-push/logic.ts` patterns.
- SQL statements for exact-ID Staging cleanup, guarded by the channel name and `owner_id IS NULL`.
