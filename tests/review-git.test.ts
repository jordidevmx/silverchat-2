import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import {
  assertNoReviewEnv,
  ensureDependencies,
  ensureReviewWorktree,
  findPrimaryRoot,
  readHead,
  switchReviewRef,
} from "../scripts/review/git.ts";
import { hashFile } from "../scripts/review/process.ts";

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

const siblingReviewDir = (t: { after: (fn: () => void) => void }, root: string): string => {
  const dir = path.join(path.dirname(root), `${path.basename(root)}-review`);
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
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
  const reviewDir = siblingReviewDir(t, root);
  ensureReviewWorktree({ primaryRoot: root, reviewDir, ref: "main" });
  const first = readHead(reviewDir);
  ensureReviewWorktree({ primaryRoot: root, reviewDir, ref: "other" });
  assert.notEqual(readHead(reviewDir), first);
  assert.equal(readHead(reviewDir), git(root, "rev-parse", "other"));
});

test("switchReviewRef refuses a dirty review worktree", (t) => {
  const root = makeRepo(t);
  const reviewDir = siblingReviewDir(t, root);
  ensureReviewWorktree({ primaryRoot: root, reviewDir, ref: "main" });
  writeFileSync(path.join(reviewDir, "dirty.txt"), "dirty");
  assert.throws(() => switchReviewRef({ reviewDir, ref: "other" }), /uncommitted changes/);
});

test("ensureReviewWorktree refuses a plain directory inside the primary checkout", (t) => {
  const root = makeRepo(t);
  const reviewDir = path.join(root, ".worktrees", "review");
  mkdirSync(reviewDir, { recursive: true });
  const before = git(root, "rev-parse", "HEAD");
  assert.throws(
    () => ensureReviewWorktree({ primaryRoot: root, reviewDir, ref: "other" }),
    /outside the primary checkout|not a worktree root|primary checkout/i,
  );
  assert.equal(git(root, "rev-parse", "HEAD"), before);
});

test("ensureReviewWorktree refuses a worktree nested inside the primary checkout", (t) => {
  const root = makeRepo(t);
  const reviewDir = path.join(root, ".worktrees", "nested");
  mkdirSync(path.dirname(reviewDir), { recursive: true });
  git(root, "worktree", "add", "--detach", reviewDir, "main");
  t.after(() => {
    if (!existsSync(root)) return;
    try {
      git(root, "worktree", "remove", "--force", reviewDir);
    } catch {
      rmSync(reviewDir, { recursive: true, force: true });
    }
  });
  assert.throws(
    () => ensureReviewWorktree({ primaryRoot: root, reviewDir, ref: "other" }),
    /outside the primary checkout/,
  );
});

test("ensureReviewWorktree refuses the primary checkout itself", (t) => {
  const root = makeRepo(t);
  assert.throws(
    () => ensureReviewWorktree({ primaryRoot: root, reviewDir: root, ref: "other" }),
    /primary checkout/i,
  );
});

test("assertNoReviewEnv refuses a .env.local in the review worktree", (t) => {
  const root = makeRepo(t);
  const reviewDir = siblingReviewDir(t, root);
  ensureReviewWorktree({ primaryRoot: root, reviewDir, ref: "main" });
  writeFileSync(path.join(reviewDir, ".env.local"), "SUPABASE_URL=https://example.test\n");
  assert.throws(() => assertNoReviewEnv(reviewDir), /\.env\.local/);
  rmSync(path.join(reviewDir, ".env.local"));
  assertNoReviewEnv(reviewDir);
});

test("ensureDependencies installs when node_modules is missing and records the lock hash", (t) => {
  const root = makeRepo(t);
  const reviewDir = siblingReviewDir(t, root);
  ensureReviewWorktree({ primaryRoot: root, reviewDir, ref: "main" });
  writeFileSync(path.join(reviewDir, "pnpm-lock.yaml"), "lock");
  const stateDir = path.join(root, ".tmp", "review");
  const calls: string[] = [];
  ensureDependencies({
    reviewDir,
    stateDir,
    run: (_command, _args, options) => {
      calls.push(options.cwd);
      mkdirSync(path.join(reviewDir, "node_modules"), { recursive: true });
      return { status: 0 };
    },
  });
  assert.deepEqual(calls, [reviewDir]);
  assert.equal(existsSync(path.join(stateDir, "lock-hash.txt")), true);
});

test("ensureDependencies rebuilds an isolated layout as hoisted exactly once", (t) => {
  const root = makeRepo(t);
  const reviewDir = siblingReviewDir(t, root);
  ensureReviewWorktree({ primaryRoot: root, reviewDir, ref: "main" });
  const lockFile = path.join(reviewDir, "pnpm-lock.yaml");
  writeFileSync(lockFile, "lock");
  const stateDir = path.join(root, ".tmp", "review");
  mkdirSync(stateDir, { recursive: true });
  const hash = hashFile(lockFile);
  assert.ok(hash);
  writeFileSync(path.join(stateDir, "lock-hash.txt"), hash);

  const modulesDir = path.join(reviewDir, "node_modules");
  mkdirSync(modulesDir);
  writeFileSync(path.join(modulesDir, ".modules.yaml"), '{\n  "nodeLinker": "isolated"\n}\n');
  mkdirSync(path.join(reviewDir, ".netlify", "functions-serve"), { recursive: true });

  const calls: string[] = [];
  ensureDependencies({
    reviewDir,
    stateDir,
    run: (_command, args) => {
      calls.push(args.join(" "));
      assert.equal(existsSync(modulesDir), false);
      assert.equal(existsSync(path.join(reviewDir, ".netlify")), false);
      mkdirSync(modulesDir, { recursive: true });
      writeFileSync(path.join(modulesDir, ".modules.yaml"), '{\n  "nodeLinker": "hoisted"\n}\n');
      return { status: 0 };
    },
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.includes("--node-linker=hoisted"), true);

  ensureDependencies({
    reviewDir,
    stateDir,
    run: (_command, args) => {
      calls.push(args.join(" "));
      return { status: 0 };
    },
  });
  assert.equal(calls.length, 1);
});
