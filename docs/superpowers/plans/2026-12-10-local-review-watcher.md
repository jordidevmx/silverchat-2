# Local review watcher implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a local `netlify serve` watcher that follows a reviewed ref, rebuilds automatically, keeps the `localhost` session, and generates Staging magic links on demand.

**Architecture:** A TypeScript CLI runs a long-lived watcher in the sibling `<primary>-review` worktree (outside the repository, because `netlify serve` resolves nested worktrees to the primary checkout). The watcher polls a command file and the worktree HEAD, stops and restarts `netlify serve` on `http://localhost:8888`, and validates `.env.local` before every child process. A separate login subcommand uses the Staging secret key through `admin.auth.generateLink`.

**Tech Stack:** Node 24+ (`node --experimental-strip-types`), TypeScript, built-in `node:test`, `node:child_process`, `@supabase/supabase-js` (already a dependency), Netlify CLI (already installed globally).

**Spec:** `docs/superpowers/specs/2026-12-10-local-review-watcher-design.md`

## Global Constraints

- Staging only: `SUPABASE_URL=https://gffdrrtatxdiucigtwdn.supabase.co`. Never Production (`lmzbaxlojgsdwgcxkmzx`).
- Never pass legacy `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`, or `VITE_SUPABASE_ANON_KEY` to the child.
- Never pass Edge-only secrets to the local child: `TURNSTILE_SECRET_KEY`, `SEND_EMAIL_HOOK_SECRET`, `VAPID_*`, `PUSH_WEBHOOK_SECRET`, `RESEND_API_KEY`.
- No new dependencies. Use Node built-ins and the existing `@supabase/supabase-js`.
- No secrets in logs, status files, docs, tests, or commits. Tests use fake values only.
- Local origin is fixed at `http://localhost:8888` by default; `--port` may override it.
- `EMAIL_PROVIDER=console` and `BROWSER=none` are forced for the child.
- Do not touch `main`, the primary checkout, or other agents' worktrees. Work in this worktree.
- Commit once at the end of the work turn, as `AGENTS.md` requires.

## Review Focus

The tests must pin these failure modes, most likely first:

1. `.env.local` silently changes to Production or gains a legacy JWT; the watcher must abort before starting the child.
2. `VITE_TURNSTILE_SITE_KEY` contains a Turnstile secret key instead of a site key; the login widget breaks silently.
3. A switch arrives while the review worktree is dirty; the watcher must refuse instead of discarding work.
4. A build or dependency install fails, or port 8888 is occupied; the watcher must report the failure and stay alive.
5. Two switch commands arrive during one build; the watcher must serialize them and end on the last requested ref.
6. The magic link token is printed to logs or fetched twice; `--print` must be the only path that emits it.

---

### Task 1: Environment parsing, validation, and child environment

**Files:**
- Create: `scripts/review/config.ts`
- Test: `tests/review-config.test.ts`

**Interfaces:**
- Produces:
  - `STAGING_REF`, `PRODUCTION_REF`, `DEFAULT_PORT`, `defaultReviewDir()`, `STATE_DIR`
  - `TEST_USERS: { a: string; b: string; c: string }`
  - `TEST_TURNSTILE_SECRETS: Set<string>`
  - `TEST_TURNSTILE_SITE_KEYS: Set<string>`
  - `FORBIDDEN_ENV_KEYS: readonly string[]`
  - `type ParsedEnv = { values: Record<string, string>; duplicates: string[] }`
  - `type ReviewEnv = { supabaseUrl: string; supabasePublishableKey: string; supabaseSecretKey: string; turnstileSiteKey: string; vapidPublicKey: string | null; emailFrom: string | null; allowedOrigins: string[] }`
  - `type EnvValidation = { ok: true; env: ReviewEnv; warnings: string[] } | { ok: false; errors: string[] }`
  - `parseEnvFile(text: string): ParsedEnv`
  - `validateReviewEnv(parsed: ParsedEnv, options?: { port?: number }): EnvValidation`
  - `buildChildEnv(env: ReviewEnv, options: { port: number; baseEnv?: NodeJS.ProcessEnv }): Record<string, string>`

- [ ] **Step 1: Write the failing tests**

Add `tests/review-config.test.ts` with these cases:

```ts
import assert from "node:assert/strict";
import test from "node:test";
import {
  buildChildEnv,
  parseEnvFile,
  PRODUCTION_REF,
  STAGING_REF,
  validateReviewEnv,
} from "../scripts/review/config.ts";

const validValues = {
  SUPABASE_URL: `https://${STAGING_REF}.supabase.co`,
  VITE_SUPABASE_URL: `https://${STAGING_REF}.supabase.co`,
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test_value",
  VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test_value",
  SUPABASE_SECRET_KEY: "sb_secret_test_value",
  VITE_TURNSTILE_SITE_KEY: "0x4AAAAAAG_test_site_key",
  SITE_URL: "http://localhost:8888",
  ALLOWED_ORIGINS: "http://localhost:8888",
  EMAIL_PROVIDER: "console",
  EMAIL_FROM: "SilverChat <noreply@example.test>",
};
const parsed = (values: Record<string, string>) => ({ values, duplicates: [] });

test("parseEnvFile handles comments, blanks, quotes, CRLF, and duplicate keys", () => {
  const result = parseEnvFile(
    "\uFEFF# comment\r\nA=1\r\nB='two'\r\nC=\\\"three\\\"\r\nA=4\r\n",
  );
  assert.deepEqual(result.values, { A: "4", B: "two", C: "three" });
  assert.deepEqual(result.duplicates, ["A"]);
});

test("a staging environment with new-format keys is accepted and local origins are forced", () => {
  const result = validateReviewEnv(parsed(validValues));
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.env.supabaseUrl, `https://${STAGING_REF}.supabase.co`);
  assert.deepEqual(result.env.allowedOrigins, [
    "http://localhost:8888",
    "http://127.0.0.1:8888",
  ]);
});

test("a Production URL, Production ref, duplicate key, or legacy key blocks the watcher", () => {
  const production = validateReviewEnv(
    parsed({ ...validValues, SUPABASE_URL: `https://${PRODUCTION_REF}.supabase.co` }),
  );
  assert.equal(production.ok, false);
  if (production.ok) return;
  assert.match(production.errors.join("\n"), /staging/i);

  const legacyName = validateReviewEnv(
    parsed({ ...validValues, SUPABASE_SERVICE_ROLE_KEY: "removed" }),
  );
  assert.equal(legacyName.ok, false);

  const legacyJwt = validateReviewEnv(parsed({ ...validValues, SUPABASE_URL: "eyJhbGciOi..." }));
  assert.equal(legacyJwt.ok, false);

  const duplicate = validateReviewEnv({
    values: validValues,
    duplicates: ["SUPABASE_URL"],
  });
  assert.equal(duplicate.ok, false);
});

test("publishable/secret formats must be new keys and must match", () => {
  const wrongPublishable = validateReviewEnv(
    parsed({ ...validValues, SUPABASE_PUBLISHABLE_KEY: "eyJhbGciOi..." }),
  );
  assert.equal(wrongPublishable.ok, false);

  const mismatched = validateReviewEnv(
    parsed({ ...validValues, VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_other" }),
  );
  assert.equal(mismatched.ok, false);

  const wrongSecret = validateReviewEnv(
    parsed({ ...validValues, SUPABASE_SECRET_KEY: "eyJhbGciOi..." }),
  );
  assert.equal(wrongSecret.ok, false);
});

test("a Turnstile secret in the site-key variable blocks the watcher", () => {
  const testSecret = validateReviewEnv(
    parsed({ ...validValues, VITE_TURNSTILE_SITE_KEY: "1x0000000000000000000000000000000AA" }),
  );
  assert.equal(testSecret.ok, false);

  const secretShape = validateReviewEnv(
    parsed({ ...validValues, VITE_TURNSTILE_SITE_KEY: "a".repeat(35) }),
  );
  assert.equal(secretShape.ok, false);

  const testSite = validateReviewEnv(
    parsed({ ...validValues, VITE_TURNSTILE_SITE_KEY: "1x00000000000000000000AA" }),
  );
  assert.equal(testSite.ok, true);
});

test("VAPID is optional; when present it must look like a base64url public key", () => {
  const absent = validateReviewEnv(parsed(validValues));
  assert.equal(absent.ok, true);
  if (!absent.ok) return;
  assert.equal(absent.env.vapidPublicKey, null);

  const invalid = validateReviewEnv(
    parsed({ ...validValues, VITE_VAPID_PUBLIC_KEY: "not-a-public-key" }),
  );
  assert.equal(invalid.ok, false);

  const valid = validateReviewEnv(
    parsed({ ...validValues, VITE_VAPID_PUBLIC_KEY: `B${"a".repeat(86)}` }),
  );
  assert.equal(valid.ok, true);
});

test("buildChildEnv forces local origins and drops Edge-only and legacy secrets", () => {
  const result = validateReviewEnv(parsed(validValues));
  assert.equal(result.ok, true);
  if (!result.ok) return;
  const child = buildChildEnv(result.env, {
    port: 8888,
    baseEnv: {
      PATH: "keep-me",
      SUPABASE_SERVICE_ROLE_KEY: "drop-me",
      RESEND_API_KEY: "drop-me",
      TURNSTILE_SECRET_KEY: "drop-me",
      VAPID_PRIVATE_KEY: "drop-me",
      SEND_EMAIL_HOOK_SECRET: "drop-me",
    },
  });
  assert.equal(child.PATH, "keep-me");
  assert.equal(child.SITE_URL, "http://localhost:8888");
  assert.match(child.ALLOWED_ORIGINS ?? "", /http:\/\/127\.0\.0\.1:8888/);
  assert.equal(child.EMAIL_PROVIDER, "console");
  assert.equal(child.BROWSER, "none");
  assert.equal(child.NODE_ENV, "production");
  for (const key of [
    "SUPABASE_SERVICE_ROLE_KEY",
    "RESEND_API_KEY",
    "TURNSTILE_SECRET_KEY",
    "VAPID_PRIVATE_KEY",
    "SEND_EMAIL_HOOK_SECRET",
  ]) {
    assert.equal(key in child, false, `${key} must not reach the child`);
  }
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `node --experimental-strip-types --test tests/review-config.test.ts`
Expected: FAIL with `Cannot find module '../scripts/review/config.ts'`.

- [ ] **Step 3: Implement `scripts/review/config.ts`**

Implement the constants and functions above. Key details:

- `parseEnvFile` strips a UTF-8 BOM, ignores comments and blanks, accepts
  single/double quotes, tracks duplicate names, and keeps the last value.
- `validateReviewEnv`:
  - Aborts on duplicate keys.
  - Requires `SUPABASE_URL`, `VITE_SUPABASE_URL`,
    `SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_PUBLISHABLE_KEY`,
    `SUPABASE_SECRET_KEY`, `VITE_TURNSTILE_SITE_KEY`.
  - Normalizes trailing slashes and requires both URLs to be exactly
    `https://gffdrrtatxdiucigtwdn.supabase.co`.
  - Aborts if `PRODUCTION_REF` appears in any value.
  - Aborts on `LEGACY_ENV_KEYS`, any value starting `eyJ`, or any value
    containing `PRODUCTION_REF`. Warns and strips `EDGE_ONLY_ENV_KEYS`.
  - Requires matching `sb_publishable_...` values and a `sb_secret_...` secret.
  - Aborts if the Turnstile site key is in `TEST_TURNSTILE_SECRETS`, equals
    `TURNSTILE_SECRET_KEY`, or is 35+ characters.
  - Accepts `VITE_VAPID_PUBLIC_KEY` only when it is base64url, at least 80
    characters, and starts with `B`; otherwise aborts.
  - Builds `allowedOrigins` from `ALLOWED_ORIGINS` plus
    `http://localhost:<port>` and `http://127.0.0.1:<port>`, deduplicated.
  - Adds a warning when `EMAIL_PROVIDER` is not `console`, when `SITE_URL`
    differs from the local origin, and when Edge-only secrets are present.
- `buildChildEnv`:
  - Starts from `baseEnv` (default `process.env`).
  - Deletes every `FORBIDDEN_ENV_KEYS` entry and `TURNSTILE_SECRET_KEY`,
    `SEND_EMAIL_HOOK_SECRET`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`,
    `VAPID_SUBJECT`, `PUSH_WEBHOOK_SECRET`, `RESEND_API_KEY`.
  - Overlays the curated Staging/local values, optional `VITE_VAPID_PUBLIC_KEY`
    and `EMAIL_FROM`, `EMAIL_PROVIDER=console`, `BROWSER=none`,
    `NODE_ENV=production`.

- [ ] **Step 4: Run the focused tests to verify they pass**

Run: `node --experimental-strip-types --test tests/review-config.test.ts`
Expected: PASS.

- [ ] **Step 5: Run the full suite**

Run: `pnpm test`
Expected: all existing tests plus the new ones pass.

---

### Task 2: CLI arguments, test users, magic link, and status formatting

**Files:**
- Modify: `scripts/review/config.ts`
- Test: `tests/review-config.test.ts` (append)

**Interfaces:**
- Produces:
  - `type ReviewAction = { kind: "review"; ref: string | null; port: number } | { kind: "login"; user: TestUser; print: boolean; port: number } | { kind: "status"; port: number } | { kind: "stop"; port: number } | { kind: "help" } | { kind: "error"; message: string }`
  - `type TestUser = keyof typeof TEST_USERS`
  - `parseArgs(argv: string[]): ReviewAction`
  - `resolveUserEmail(user: string): string | null`
  - `buildMagicLink(input: { port: number; tokenHash: string }): string`
  - `type WatcherStatus = { state: "starting" | "installing" | "building" | "ready" | "failed" | "stopped"; ref: string | null; commit: string | null; message: string; port: number; updatedAt: string }`
  - `formatStatus(status: WatcherStatus): string`

- [ ] **Step 1: Write the failing tests**

Append to `tests/review-config.test.ts`:

```ts
import {
  buildMagicLink,
  formatStatus,
  parseArgs,
  resolveUserEmail,
} from "../scripts/review/config.ts";

test("parseArgs maps every documented command and rejects invalid login users", () => {
  assert.deepEqual(parseArgs([]), { kind: "review", ref: null, port: 8888 });
  assert.deepEqual(parseArgs(["main"]), { kind: "review", ref: "main", port: 8888 });
  assert.deepEqual(parseArgs(["--port", "8899", "main"]), {
    kind: "review",
    ref: "main",
    port: 8899,
  });
  assert.deepEqual(parseArgs(["status"]), { kind: "status", port: 8888 });
  assert.deepEqual(parseArgs(["stop"]), { kind: "stop", port: 8888 });
  assert.deepEqual(parseArgs(["login", "b"]), {
    kind: "login",
    user: "b",
    print: false,
    port: 8888,
  });
  assert.deepEqual(parseArgs(["login", "b", "--print"]), {
    kind: "login",
    user: "b",
    print: true,
    port: 8888,
  });
  assert.deepEqual(parseArgs(["--help"]), { kind: "help" });
  assert.equal(parseArgs(["login", "z"]).kind, "error");
  assert.equal(parseArgs(["login"]).kind, "error");
  assert.equal(parseArgs(["--unknown"]).kind, "error");
});

test("test users resolve to the documented Staging addresses", () => {
  assert.equal(resolveUserEmail("a"), "test-a+silverchat@example.com");
  assert.equal(resolveUserEmail("b"), "test-b+silverchat@example.com");
  assert.equal(resolveUserEmail("c"), "test-c+silverchat@example.com");
  assert.equal(resolveUserEmail("z"), null);
});

test("buildMagicLink encodes the token and targets the local callback", () => {
  assert.equal(
    buildMagicLink({ port: 8888, tokenHash: "abc+/=" }),
    "http://localhost:8888/api/auth/callback?token_hash=abc%2B%2F%3D&type=magiclink",
  );
});

test("formatStatus names the ref, short commit, state, and port", () => {
  const status = {
    state: "ready" as const,
    ref: "real-camera-capture",
    commit: "1234567890abcdef",
    message: "ok",
    port: 8888,
    updatedAt: "2026-12-10T00:00:00.000Z",
  };
  assert.match(formatStatus(status), /ready/);
  assert.match(formatStatus(status), /real-camera-capture/);
  assert.match(formatStatus(status), /1234567/);
  assert.match(formatStatus(status), /localhost:8888/);
  assert.match(
    formatStatus({ ...status, state: "failed", message: "build failed" }),
    /build failed/,
  );
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `node --experimental-strip-types --test tests/review-config.test.ts`
Expected: FAIL because the new exports do not exist.

- [ ] **Step 3: Implement the exports**

- `parseArgs` scans left to right, supports `--port <n>`, `--help`, `--print`
  only for `login`, and treats the first positional as the ref or subcommand.
  Reject unknown `--` flags and invalid login users with `{ kind: "error" }`.
- `resolveUserEmail` returns `null` for unknown users.
- `buildMagicLink` uses `encodeURIComponent` on the token.
- `formatStatus` prints one line per state. For `ready`, include the full ref,
  the first seven commit characters, and the URL. For `failed`, include the
  message. For `stopped`/`starting`/`installing`/`building`, print the state and
  ref when available.

- [ ] **Step 4: Run the focused tests**

Run: `node --experimental-strip-types --test tests/review-config.test.ts`
Expected: PASS.

---

### Task 3: Process commands, lockfile hashing, and build secret scan

**Files:**
- Create: `scripts/review/process.ts`
- Test: `tests/review-process.test.ts`

**Interfaces:**
- Produces:
  - `buildServeCommand(platform: NodeJS.Platform, port: number): { command: string; args: string[] }`
  - `buildPnpmInstallCommand(platform: NodeJS.Platform): { command: string; args: string[] }`
  - `buildKillCommand(platform: NodeJS.Platform, pid: number): { command: string; args: string[] }`
  - `buildOpenCommand(platform: NodeJS.Platform, url: string): { command: string; args: string[] }`
  - `hashFile(file: string): string | null`
  - `shouldInstallDependencies(input: { hasNodeModules: boolean; currentHash: string | null; recordedHash: string | null }): boolean`
  - `scanBuildForSecrets(distDir: string, forbidden: Array<{ label: string; value: string }>): string[]`

- [ ] **Step 1: Write the failing tests**

Add `tests/review-process.test.ts`:

```ts
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import {
  buildKillCommand,
  buildOpenCommand,
  buildPnpmInstallCommand,
  buildServeCommand,
  hashFile,
  scanBuildForSecrets,
  shouldInstallDependencies,
} from "../scripts/review/process.ts";

test("serve, install, kill, and open commands are cross-platform", () => {
  assert.deepEqual(buildServeCommand("win32", 8888), {
    command: "cmd.exe",
    args: ["/d", "/s", "/c", "netlify serve --offline --port 8888"],
  });
  assert.deepEqual(buildServeCommand("linux", 8888), {
    command: "netlify",
    args: ["serve", "--offline", "--port", "8888"],
  });
  assert.deepEqual(buildPnpmInstallCommand("win32"), {
    command: "cmd.exe",
    args: ["/d", "/s", "/c", "pnpm install --frozen-lockfile"],
  });
  assert.deepEqual(buildPnpmInstallCommand("linux"), {
    command: "pnpm",
    args: ["install", "--frozen-lockfile"],
  });
  assert.deepEqual(buildKillCommand("win32", 1234), {
    command: "taskkill",
    args: ["/PID", "1234", "/T", "/F"],
  });
  const magicLink =
    "http://localhost:8888/api/auth/callback?token_hash=abc&type=magiclink";
  assert.deepEqual(buildOpenCommand("win32", magicLink), {
    command: "rundll32",
    args: ["url.dll,FileProtocolHandler", magicLink],
  });
  assert.deepEqual(buildOpenCommand("darwin", "http://localhost:8888"), {
    command: "open",
    args: ["http://localhost:8888"],
  });
});

test("hashFile is deterministic and returns null for a missing file", (t) => {
  const root = mkdtempSync(path.join(tmpdir(), "review-process-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const file = path.join(root, "pnpm-lock.yaml");
  writeFileSync(file, "lock");
  const first = hashFile(file);
  assert.equal(first, hashFile(file));
  assert.notEqual(first, null);
  assert.equal(hashFile(path.join(root, "missing")), null);
});

test("dependencies install when node_modules is missing or the lockfile changed", () => {
  assert.equal(
    shouldInstallDependencies({ hasNodeModules: false, currentHash: "a", recordedHash: "a" }),
    true,
  );
  assert.equal(
    shouldInstallDependencies({ hasNodeModules: true, currentHash: "b", recordedHash: "a" }),
    true,
  );
  assert.equal(
    shouldInstallDependencies({ hasNodeModules: true, currentHash: "a", recordedHash: "a" }),
    false,
  );
});

test("build scan reports forbidden values by label and never echoes the value", (t) => {
  const root = mkdtempSync(path.join(tmpdir(), "review-scan-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(path.join(root, "assets"));
  writeFileSync(path.join(root, "assets", "index.js"), "console.log('clean')");
  assert.deepEqual(
    scanBuildForSecrets(root, [{ label: "production ref", value: "prod-ref" }]),
    [],
  );

  writeFileSync(
    path.join(root, "assets", "leak.js"),
    "const url = 'https://prod-ref.supabase.co';",
  );
  const forbidden = [
    { label: "production ref", value: "prod-ref" },
    { label: "secret key", value: "sb_secret_value" },
  ];
  assert.deepEqual(scanBuildForSecrets(root, forbidden), ["production ref"]);

  writeFileSync(
    path.join(root, "assets", "manifest.webmanifest"),
    '{"key":"sb_secret_value"}',
  );
  const found = scanBuildForSecrets(root, forbidden);
  assert.deepEqual(found, ["production ref", "secret key"]);
  assert.equal(found.join(" ").includes("production ref"), true);
  assert.equal(found.join(" ").includes("prod-ref"), false);
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `node --experimental-strip-types --test tests/review-process.test.ts`
Expected: FAIL with `Cannot find module '../scripts/review/process.ts'`.

- [ ] **Step 3: Implement the helpers**

- Windows serve/install/kill commands use `cmd.exe`/`taskkill`; POSIX uses the
  binary directly. Windows URL opening uses
  `rundll32 url.dll,FileProtocolHandler <url>` so query `&` is not interpreted
  by `cmd.exe`.
- `hashFile` uses `createHash("sha256").update(readFileSync(file)).digest("hex")`
  and returns `null` when the file is missing.
- `scanBuildForSecrets` walks `distDir` recursively, reads `.js`, `.css`,
  `.html`, `.json`, `.webmanifest`, `.map`, and `.txt` files, and returns the
  labels whose value appears. It never includes the value in the result.
- `buildKillCommand` is Windows-only; the watcher uses `process.kill` on POSIX.

- [ ] **Step 4: Run the focused tests**

Run: `node --experimental-strip-types --test tests/review-process.test.ts`
Expected: PASS.

---

### Task 4: Git worktree, ref switching, and dependency installation

**Files:**
- Create: `scripts/review/git.ts`
- Test: `tests/review-git.test.ts`

**Interfaces:**
- Produces:
  - `findPrimaryRoot(cwd: string): string`
  - `readHead(reviewDir: string): string`
  - `ensureReviewWorktree(input: { primaryRoot: string; reviewDir: string; ref: string }): void`
  - `switchReviewRef(input: { reviewDir: string; ref: string }): string`
  - `ensureDependencies(input: { reviewDir: string; stateDir: string }): void`
  - `readGitStatus(reviewDir: string): string`

- [ ] **Step 1: Write the failing tests**

Add `tests/review-git.test.ts` using a real temporary git repository:

```ts
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import {
  ensureReviewWorktree,
  findPrimaryRoot,
  readHead,
  switchReviewRef,
} from "../scripts/review/git.ts";

const git = (cwd: string, ...args: string[]): string =>
  execFileSync("git", args, { cwd, encoding: "utf8" }).trim();

const makeRepo = (t: { after: (fn: () => void) => void }): string => {
  const root = mkdtempSync(path.join(tmpdir(), "review-git-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  git(root, "init");
  git(root, "config", "user.email", "test@example.com");
  git(root, "config", "user.name", "Test");
  writeFileSync(path.join(root, "file.txt"), "one\n");
  git(root, "add", ".");
  git(root, "commit", "-m", "one");
  git(root, "branch", "-M", "main");
  git(root, "branch", "other");
  git(root, "switch", "other");
  writeFileSync(path.join(root, "file.txt"), "two\n");
  git(root, "add", ".");
  git(root, "commit", "-m", "two");
  git(root, "switch", "main");
  return root;
};

test("findPrimaryRoot resolves the main worktree from a linked worktree", (t) => {
  const root = makeRepo(t);
  const linked = path.join(root, ".worktrees", "linked");
  mkdirSync(path.dirname(linked), { recursive: true });
  git(root, "worktree", "add", "--detach", linked, "main");
  assert.equal(findPrimaryRoot(linked), root);
});

test("ensureReviewWorktree creates a detached worktree and switches refs", (t) => {
  const root = makeRepo(t);
  const reviewDir = path.join(root, ".worktrees", "review");
  ensureReviewWorktree({ primaryRoot: root, reviewDir, ref: "main" });
  const first = readHead(reviewDir);
  ensureReviewWorktree({ primaryRoot: root, reviewDir, ref: "other" });
  assert.notEqual(readHead(reviewDir), first);
  assert.equal(readHead(reviewDir), git(root, "rev-parse", "other"));
});

test("switchReviewRef refuses a dirty review worktree", (t) => {
  const root = makeRepo(t);
  const reviewDir = path.join(root, ".worktrees", "review");
  ensureReviewWorktree({ primaryRoot: root, reviewDir, ref: "main" });
  writeFileSync(path.join(reviewDir, "dirty.txt"), "dirty");
  assert.throws(
    () => switchReviewRef({ reviewDir, ref: "other" }),
    /uncommitted changes/,
  );
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `node --experimental-strip-types --test tests/review-git.test.ts`
Expected: FAIL with `Cannot find module '../scripts/review/git.ts'`.

- [ ] **Step 3: Implement the git helpers**

- Use `spawnSync("git", args, { cwd, encoding: "utf8" })`; throw with stderr on a
  non-zero exit.
- `findPrimaryRoot` runs `git rev-parse --git-common-dir` from `cwd` and
  returns `path.dirname(path.resolve(cwd, commonDir))`. For the primary
  checkout, the common dir is `<root>/.git`; for a linked worktree it is the
  same absolute path.
- `ensureReviewWorktree`:
  - If `reviewDir` does not exist, run
    `git worktree add --detach <reviewDir> <ref>` from `primaryRoot`.
  - If it exists, verify it is the root of a linked worktree of the same
    repository (reject the primary checkout and plain directories), then call
    `switchReviewRef`.
- `switchReviewRef`:
  - Run `git status --porcelain`; throw `review worktree has uncommitted changes`
    when non-empty.
  - Run `git switch --detach <ref>`.
  - Return `git rev-parse HEAD`.
- `ensureDependencies`:
  - Hash `pnpm-lock.yaml` and compare with `<stateDir>/lock-hash.txt`.
  - Install when `node_modules` is missing or the hash changed.
  - Run the platform install command with `stdio: "inherit"` and `cwd: reviewDir`.
  - Write the new hash only after a successful install.

- [ ] **Step 4: Run the focused tests**

Run: `node --experimental-strip-types --test tests/review-git.test.ts`
Expected: PASS.

---

### Task 5: Watcher state, lifecycle, and CLI dispatch

**Files:**
- Create: `scripts/review/watcher.ts`
- Create: `scripts/review.ts`
- Modify: `package.json`
- Test: `tests/review-cli.test.ts`

**Interfaces:**
- Produces:
  - `createPaths(input: { cwd: string; envFile?: string; reviewDir?: string; stateDir?: string }): { primaryRoot: string; envFile: string; reviewDir: string; stateDir: string }`
  - `readStatus(stateDir: string): WatcherStatus | null`
  - `writeStatus(stateDir: string, status: WatcherStatus): void`
  - `readCommand(stateDir: string): WatcherCommand | null`
  - `writeCommand(stateDir: string, command: WatcherCommand): void`
  - `isWatcherRunning(stateDir: string): boolean`
  - `sendSwitch(stateDir: string, ref: string): string`
  - `waitForStatus(stateDir: string, commandId: string, timeoutMs: number): Promise<WatcherStatus | null>`
  - `stopWatcher(stateDir: string): boolean`
  - `runWatcher(options: WatcherOptions): Promise<number>`
  - `runCli(argv: string[], deps?: Partial<CliDependencies>): Promise<number>`

- [ ] **Step 1: Write the failing CLI dispatch tests**

Add `tests/review-cli.test.ts`:

```ts
import assert from "node:assert/strict";
import test from "node:test";
import { runCli } from "../scripts/review/watcher.ts";

const paths = {
  primaryRoot: "/repo",
  envFile: "/repo/.env.local",
  reviewDir: "/repo/silverchat-review",
  stateDir: "/repo/.tmp/review",
};

test("status prints the current state and exits 0 when the watcher runs", async () => {
  const output: string[] = [];
  const code = await runCli(["status"], {
    resolvePaths: () => paths,
    isWatcherRunning: () => true,
    readStatus: () => ({
      state: "ready",
      ref: "main",
      commit: "1234567890",
      message: "ok",
      port: 8888,
      updatedAt: "2026-12-10T00:00:00.000Z",
    }),
    stdout: (text) => output.push(text),
  });
  assert.equal(code, 0);
  assert.match(output.join(""), /ready/);
});

test("status exits 1 when no watcher is running", async () => {
  const errors: string[] = [];
  const code = await runCli(["status"], {
    resolvePaths: () => paths,
    isWatcherRunning: () => false,
    stderr: (text) => errors.push(text),
  });
  assert.equal(code, 1);
  assert.match(errors.join(""), /not running/);
});

test("stop delegates to stopWatcher and reports success", async () => {
  let stopped = false;
  const output: string[] = [];
  const code = await runCli(["stop"], {
    resolvePaths: () => paths,
    stopWatcher: () => {
      stopped = true;
      return true;
    },
    stdout: (text) => output.push(text),
  });
  assert.equal(code, 0);
  assert.equal(stopped, true);
  assert.match(output.join(""), /stopped/);
});

test("login validates the user and passes print/port to the login implementation", async () => {
  const calls: Array<{ user: string; print: boolean; port: number }> = [];
  const code = await runCli(["login", "b", "--print", "--port", "8899"], {
    resolvePaths: () => paths,
    login: async (options) => {
      calls.push(options);
    },
  });
  assert.equal(code, 0);
  assert.deepEqual(calls, [{ user: "b", print: true, port: 8899 }]);

  const invalid = await runCli(["login", "z"], { resolvePaths: () => paths });
  assert.equal(invalid, 2);
});

test("review switches an existing watcher and waits for the result", async () => {
  const commands: string[] = [];
  const outputs: string[] = [];
  const code = await runCli(["real-camera-capture"], {
    resolvePaths: () => paths,
    isWatcherRunning: () => true,
    sendSwitch: (_stateDir, ref) => {
      commands.push(ref);
      return "cmd-1";
    },
    waitForStatus: async (_stateDir, id) => {
      assert.equal(id, "cmd-1");
      return {
        state: "ready",
        ref: "real-camera-capture",
        commit: "abcdef123456",
        message: "ok",
        port: 8888,
        updatedAt: "2026-12-10T00:00:00.000Z",
      };
    },
    stdout: (text) => outputs.push(text),
  });
  assert.equal(code, 0);
  assert.deepEqual(commands, ["real-camera-capture"]);
  assert.match(outputs.join(""), /ready/);
});

test("review starts a watcher when none is running", async () => {
  const starts: Array<{ ref: string | null; port: number; open: boolean }> = [];
  const code = await runCli(["main", "--port", "8899"], {
    resolvePaths: () => paths,
    isWatcherRunning: () => false,
    startWatcher: async (options) => {
      starts.push({ ref: options.initialRef, port: options.port, open: options.open });
      return 0;
    },
    stdout: () => {},
  });
  assert.equal(code, 0);
  assert.deepEqual(starts, [{ ref: "main", port: 8899, open: true }]);
});

test("help prints usage and exits 0", async () => {
  const output: string[] = [];
  const code = await runCli(["--help"], { stdout: (text) => output.push(text) });
  assert.equal(code, 0);
  assert.match(output.join(""), /pnpm review/);
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `node --experimental-strip-types --test tests/review-cli.test.ts`
Expected: FAIL with `Cannot find module '../scripts/review/watcher.ts'`.

- [ ] **Step 3: Implement the state and CLI layer**

- State files are JSON in `<stateDir>`. Use `readFileSync`/`writeFileSync` and
  tolerate missing/corrupt files.
- `isWatcherRunning` reads `watcher.json`, checks the PID with
  `process.kill(pid, 0)`, and returns false for a stale PID.
- `sendSwitch` writes `command.json` with a random UUID
  (`randomUUID()` from `node:crypto`).
- `waitForStatus` polls `status.json` every 500 ms until the status contains the
  same command id (store `commandId` in the status) or the timeout expires.
  Add `commandId?: string` to `WatcherStatus`.
- `runCli` merges `deps` with real implementations and dispatches:
  - `help` -> usage, 0.
  - `status` -> running ? print status, 0 : "review: not running", 1.
  - `stop` -> `stopWatcher` ? "review: stopped", 0 : "review: not running", 1.
  - `login` -> `login({ user, print, port })`, 0. When `--port` is omitted,
    reuse the running watcher's port from `status.json`.
  - `review`:
    - watcher running and ref -> `sendSwitch`, `waitForStatus`, print result,
      0 on ready, 1 on failed/timeout.
    - watcher running and no ref -> print status.
    - no watcher -> `startWatcher({ initialRef: ref ?? "main", port, open, paths })`, 0.
  - `error` -> print message + usage, 2.

- [ ] **Step 4: Implement the watcher lifecycle**

`runWatcher(options)`:

1. Resolve paths, create the state directory, and acquire the single-watcher
   lock before any expensive setup.
2. Read/validate `.env.local`.
3. Refuse to start when `<reviewDir>/.env.local` exists, and re-check before
   every build/restart.
4. Ensure the review worktree at the initial ref.
5. Ensure dependencies.
6. Check the port is free.
7. Install SIGINT/SIGTERM handlers before the initial build, so a stop during
   that window kills the detached child.
8. Create the command gate from the current command file **before** the initial
   build, so a switch that arrives during the build is processed afterward.
9. Write `watcher.json`, then start `netlify serve` with `buildChildEnv`.
10. Pipe stdout/stderr to the console and `review.log`; poll `GET /` until it
    succeeds (the Netlify proxy starts after the build and Functions are ready).
11. Scan `dist` for the Production ref and `SUPABASE_SECRET_KEY`; fail if found.
12. Write `ready` status and optionally open the browser.
13. Poll every 500 ms:
    - New `command.json` -> handle the switch.
    - Changed HEAD -> handle the external switch.
14. On switch: write `switching`, kill the child tree, switch the ref, install if
    needed, restart, verify, scan, write `ready` or `failed`.
15. On `SIGINT`/`SIGTERM`: kill the child, write `stopped`, remove the lock and
    PID files.

- [ ] **Step 5: Implement the login subcommand**

- Confirm the watcher/server is running.
- Load and validate `.env.local`.
- Create the Supabase client with `persistSession: false`, `autoRefreshToken:
  false`, `detectSessionInUrl: false`.
- Call `admin.auth.generateLink({ type: "magiclink", email })`.
- Build the callback URL and open or print it.
- On error, print a safe message (status/code only), never the token or key.

- [ ] **Step 6: Add the package script and entry point**

`package.json`:

```json
"review": "node --experimental-strip-types scripts/review.ts"
```

`scripts/review.ts`:

```ts
import { runCli } from "./review/watcher.ts";

const code = await runCli(process.argv.slice(2));
process.exit(code);
```

- [ ] **Step 7: Run the focused tests**

Run: `node --experimental-strip-types --test tests/review-cli.test.ts`
Expected: PASS.

- [ ] **Step 8: Run the full suite**

Run: `pnpm test`
Expected: all tests pass.

---

### Task 6: Documentation and final verification

**Files:**
- Modify: `docs/SUPABASE_CLI.md`
- Modify: `AGENTS.md`
- Modify: `package.json` (already in Task 5)
- Test: manual smoke

- [ ] **Step 1: Update the live review documentation**

Replace the `netlify dev` section in `docs/SUPABASE_CLI.md` with the watcher
workflow:

- `pnpm review` starts the watcher.
- `pnpm review <ref>` switches and rebuilds.
- `pnpm review login <a|b|c>` generates the magic link.
- The watcher uses `.env.local`, Staging only, port 8888.
- Explain that the session cookie survives switches and that the build wait is
  expected.
- Remove the old `netlify dev` + 8891 instructions or mark them as the fast
  iteration fallback.
- Replace the old live-review bullet in `AGENTS.md` with a pointer to
  `pnpm review` and `docs/SUPABASE_CLI.md`.

- [ ] **Step 2: Run formatting and type checks**

Run:

```bash
pnpm exec biome check scripts/review.ts scripts/review tests/review-config.test.ts tests/review-process.test.ts tests/review-git.test.ts tests/review-cli.test.ts package.json
pnpm typecheck
pnpm test
```

Expected: all pass. If Biome reports formatting, run
`pnpm exec biome check --write` on the same files.

- [ ] **Step 3: Manual smoke test**

Use a temporary review worktree and state directory so the primary checkout is
not touched:

```powershell
$env:REVIEW_WORKTREE="$env:TEMP\silverchat-review-smoke"
$env:REVIEW_STATE_DIR="$env:TEMP\silverchat-review-state"
$env:REVIEW_ENV_FILE="C:\Users\Mystic\documents\dev\web\silverchat\.env.local"
pnpm review main --port 8899 --no-open
```

In another terminal:

```powershell
$env:REVIEW_STATE_DIR="$env:TEMP\silverchat-review-state"
pnpm review status
pnpm review real-camera-capture
pnpm review stop
```

Expected:

- `status` reports `ready` at `http://localhost:8899`.
- The switch reports `ready` at the new ref.
- `stop` exits cleanly.
- The log contains no secret values.
- The primary checkout is unchanged.

If `netlify serve --offline` requires a linked site, copy the site ID from the
primary `.netlify/state.json` into `NETLIFY_SITE_ID` for the child. This is a
local, non-secret value; document it in the smoke-test notes.

- [ ] **Step 4: Review the diff and commit once**

```bash
git status --short
git diff --stat
git diff
git add scripts/review.ts scripts/review tests/review-config.test.ts tests/review-process.test.ts tests/review-git.test.ts tests/review-cli.test.ts package.json AGENTS.md docs/SUPABASE_CLI.md docs/superpowers/specs/2026-12-10-local-review-watcher-design.md docs/superpowers/plans/2026-12-10-local-review-watcher.md
git commit -m "feat(review): add local production-build review watcher"
```

Do not push. Report the commit and the verification evidence.
