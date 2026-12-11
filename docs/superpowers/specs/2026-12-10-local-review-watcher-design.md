# Local review watcher design

**Date:** 2026-12-10
**Status:** Implemented.
**Owner:** SilverChat maintainer

## Goal

Provide a local, production-like review server for agent work that:

- serves a production build through `netlify serve` on `http://localhost:8888`;
- points at the Staging Supabase project (`gffdrrtatxdiucigtwdn`) and never Production;
- rebuilds and restarts automatically when the reviewed ref changes;
- keeps the `localhost` session cookie across switches, so a magic link is only needed when the session expires;
- is driven by one long-lived watcher plus one command per ref switch.

The intended daily flow is:

```text
Terminal 1:  pnpm review
Terminal 2:  pnpm review real-camera-capture
             pnpm review backend-text-limits
             pnpm review group-info-actions-rows

Only when the session expired:
             pnpm review login b
```

## Why

The previous flow used `netlify dev` plus the legacy `service_role` key. Vite watched the working tree, so `git switch --detach <branch>` changed files and Vite recompiled automatically. The browser kept its `localhost` cookie, so no second magic link was needed.

`netlify serve` is the closest local equivalent to a production deploy: it builds `dist`, loads the Netlify Functions, and applies redirects and headers. It does not watch, so changing the ref cannot hot-swap the running server. The watcher automates the required rebuild and restart while preserving the origin and the session.

## Non-goals

- No Netlify Deploy Previews, DNS changes, or cloud builds.
- No Production Supabase backend. A Production-backed mode would need a separate, explicit authorization path.
- No serving of uncommitted agent worktrees in the first version; refs (branch or commit) are reviewed.
- No database migrations, schema changes, or seed data.
- No new npm dependencies.
- No changes to application runtime behavior; this is local tooling.

## Approaches considered

### A. Explicit switch command per ref

`pnpm review <ref>` checks out the ref in a dedicated review worktree, builds, serves, and opens the app. Reliable and easy to debug, but the user must run a command per switch and wait for the build.

### B. Long-lived watcher (chosen)

`pnpm review` starts a watcher once. `pnpm review <ref>` sends a switch command to the watcher. The watcher stops the server, checks out the ref, installs dependencies if the lockfile changed, rebuilds, and reports ready. This matches the old "switch and wait" feel while hiding every manual step.

### C. One server per worktree

Several `netlify serve` processes on different ports let the reviewer switch tabs instantly. It costs memory and CPU per worktree and still needs a rebuild when a branch moves. Rejected for the primary workflow; it remains a possible later addition.

### D. Netlify Deploy Previews

The closest possible production parity, but each preview is a different host. The session cookie is host-only, so switching previews requires a new login. Making previews share a session would require a custom domain, a proxy/Worker, and code changes to `SITE_URL`/`ALLOWED_ORIGINS`. Rejected for the iterative review loop; deploy previews remain useful for a final production-only check.

## Design

### Commands

```text
pnpm review [ref]             Start the watcher at ref (default: main), or switch
                              the running watcher to ref and wait for ready.
pnpm review status            Print the current ref, commit, port, and state.
pnpm review stop              Stop the watcher and its server.
pnpm review login <a|b|c>     Generate and open a Staging magic link.
pnpm review login b --print   Print the link instead of opening it (incognito).
pnpm review --port 8899       Override the local port (default: 8888).
pnpm review --no-open         Do not open the browser when the first build is ready.
pnpm review --help            Print usage.
```

`pnpm review` runs in the foreground. `Ctrl+C` stops the watcher and the server.

### Review worktree and state

- Review worktree: the sibling `<primary>-review`, outside the repository. It
  must not be nested inside the primary checkout: `netlify serve` resolves the
  repository root with `findUp('.git', { type: 'directory' })`, ignores a
  linked worktree's `.git` file, and would build the primary checkout instead.
- State directory: <primary>/.tmp/review/ (already gitignored).
- The primary worktree is resolved from `git rev-parse --git-common-dir`, so the tool behaves the same when invoked from any linked worktree.
- State files:
  - `watcher.json`: PID, port, env file, worktree, start time.
  - `status.json`: state, ref, commit, message, port, update time.
  - `command.json`: `{ id, action: "switch", ref }`.
  - `lock-hash.txt`: hash of the last installed `pnpm-lock.yaml`.
  - `review.log`: combined watcher and `netlify serve` output.

Only one watcher may run per repository. A stale PID file is removed automatically.

### Switch lifecycle

1. Write `status = switching`.
2. Stop `netlify serve` and its process tree.
3. Refuse to switch if the review worktree has uncommitted changes.
4. Run `git switch --detach <ref>` in the review worktree.
5. If `node_modules` is missing, the installed layout is not hoisted, or
   `pnpm-lock.yaml` changed since the last install, run
   `pnpm install --frozen-lockfile --node-linker=hoisted`. A hoisted layout is
   required because Netlify's local Function packaging copies pnpm's
   virtual-store symlinks, which Windows cannot follow.
6. Start `netlify serve --offline --port <port>` with the curated environment.
7. Wait until `GET /` succeeds. `netlify serve` starts its proxy only after the
   production build and the Functions bundle are ready.
8. Scan the built `dist` for forbidden values (Production project ref and the
   Staging secret key). If either is found, stop the server and fail.
9. Write `status = ready` with the ref and commit.

External `git switch` changes inside the review worktree are detected by polling
`git rev-parse HEAD`; they follow the same lifecycle without a command file.

### Environment

The watcher reads the primary checkout's `.env.local` (path overridable with
`REVIEW_ENV_FILE`). It never copies that file into the review worktree.

Required variables:

- `SUPABASE_URL`
- `VITE_SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`
- `VITE_SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SECRET_KEY`
- `VITE_TURNSTILE_SITE_KEY`

Optional:

- `VITE_VAPID_PUBLIC_KEY` (push testing)
- `EMAIL_FROM`

The watcher forces these values for the child process:

- `SITE_URL=http://localhost:<port>`
- `ALLOWED_ORIGINS` includes `http://localhost:<port>` and
  `http://127.0.0.1:<port>`
- `EMAIL_PROVIDER=console`
- `BROWSER=none`
- `NODE_ENV=production`

The child environment is built from the parent environment minus every known
Edge Function-only secret, then overlaid with the curated values. The watcher
never passes `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`,
`VITE_SUPABASE_ANON_KEY`, `TURNSTILE_SECRET_KEY`, `SEND_EMAIL_HOOK_SECRET`,
`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`,
`PUSH_WEBHOOK_SECRET`, or `RESEND_API_KEY`.

### Security guards

The watcher aborts when any of these is true:

- `SUPABASE_URL` or `VITE_SUPABASE_URL` is not exactly
  `https://gffdrrtatxdiucigtwdn.supabase.co`.
- The Production ref `lmzbaxlojgsdwgcxkmzx` appears in any environment value.
- A legacy key name is present, or any value is a legacy JWT (`eyJ...`).
- Edge Function-only secrets may be present; they produce a warning and are
  stripped from the child, but they do not abort the watcher.
- `SUPABASE_PUBLISHABLE_KEY` / `VITE_SUPABASE_PUBLISHABLE_KEY` are not
  `sb_publishable_...`, or do not match each other.
- `SUPABASE_SECRET_KEY` is not `sb_secret_...`.
- `VITE_TURNSTILE_SITE_KEY` equals a known Turnstile secret key (including the
  test secret) or has a secret-key shape.
- The review worktree contains an `.env.local` file, checked again before every
  build and restart.
- The built `dist` contains the Production ref or the Staging secret key.

No secret value is written to logs, status files, or commits. The magic link
URL is only printed when `--print` is requested.

### Magic link

`pnpm review login <a|b|c>`:

1. Confirms the watcher/server is running.
2. Loads the validated environment and reads `SUPABASE_URL` and
   `SUPABASE_SECRET_KEY`.
3. Calls `admin.auth.generateLink({ type: "magiclink", email })` with a new
   Supabase client (`persistSession: false`, `autoRefreshToken: false`).
4. Builds
   `http://localhost:<port>/api/auth/callback?token_hash=<hashed_token>&type=magiclink`.
5. Opens the URL in the default browser, or prints it with `--print`.
6. Never fetches the callback URL from the script, because that consumes the
   one-time token.

Test accounts:

- `a` -> `test-a+silverchat@example.com`
- `b` -> `test-b+silverchat@example.com`
- `c` -> `test-c+silverchat@example.com`

### Session persistence

The refresh cookie is host-scoped to `localhost`, not port- or ref-scoped. It
survives server restarts and ref switches. It expires after seven days, or when
the reviewed commit changes the auth cookie behavior. The login command is only
for those cases.

### Failure handling

- A lock file ensures one watcher per repository. A second start exits without
  touching the review worktree or the running server.
- A build or install failure marks the status `failed` and keeps the watcher
  alive. The next switch retries. The previous preview is not kept.
- A port conflict aborts before starting `netlify serve`.
- A dirty review worktree aborts the switch instead of discarding changes.
- If the watcher dies, `pnpm review <ref>` starts a new watcher at that ref.
- `pnpm review stop` kills the process tree and removes the PID file.

## Limitations

- Every switch waits for a full production build; the watcher automates the
  wait, it does not remove it.
- Refs only: uncommitted agent work is not included.
- Staging only: the Production database is never touched.
- Migrations are not checked or applied. Agents remain responsible for keeping
  Staging current.
- Push testing needs a valid `VITE_VAPID_PUBLIC_KEY`; without it, push features
  stay disabled and everything else works.

## Files

- `scripts/review.ts` — executable entry point.
- `scripts/review/config.ts` — environment parsing, validation, child
  environment, test users, magic link URL, CLI arguments, status formatting.
- `scripts/review/process.ts` — command builders, lockfile hashing, install
  decision, build secret scan.
- `scripts/review/git.ts` — primary-root discovery, review worktree creation,
  ref switching, HEAD reads, dependency installation.
- `scripts/review/watcher.ts` — state files, watcher loop, switch lifecycle,
  CLI dispatch.
- `tests/review-config.test.ts` — config and CLI argument tests.
- `tests/review-process.test.ts` — command, hash, and build scan tests.
- `tests/review-cli.test.ts` — CLI dispatch tests with injected dependencies.
- `package.json` — `review` script.
- `docs/SUPABASE_CLI.md` — replace the `netlify dev` review instructions with
  the watcher workflow.
- `AGENTS.md` — replace the old `netlify dev` live-review bullet with the
  watcher flow.

## Verification

- Focused unit tests for every pure helper and safety guard.
- Full `pnpm test` suite.
- `pnpm typecheck` (scripts and tests are in `tsconfig.functions.json`).
- `pnpm exec biome check` on changed JS/TS/JSON files.
- Manual smoke test:
  - `pnpm review --help`, `pnpm review status`, `pnpm review stop`.
  - Start at `main`, switch to an agent branch, verify the app reflects the
    branch and the session survives the restart.
  - Verify a Production-pointing environment file is rejected.
  - Verify a build failure leaves the watcher alive and reports the error.
- One final commit at the end of the work turn, per `AGENTS.md`.
