import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  buildPnpmInstallCommand,
  hashFile,
  readNodeLinker,
  shouldInstallDependencies,
} from "./process.ts";

export type RunResult = { status: number | null; error?: Error };
export type Run = (
  command: string,
  args: string[],
  options: { cwd: string; stdio: "inherit" },
) => RunResult;

function git(cwd: string, args: string[]): string {
  const result = spawnSync("git", args, { cwd, encoding: "utf8" });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    const detail = (result.stderr || result.stdout || "").trim();
    throw new Error(`git ${args.join(" ")} failed${detail ? `: ${detail}` : ""}`);
  }
  return (result.stdout ?? "").trim();
}

export function findPrimaryRoot(cwd: string): string {
  const commonDir = git(cwd, ["rev-parse", "--git-common-dir"]);
  return path.dirname(path.resolve(cwd, commonDir));
}

export function readHead(reviewDir: string): string {
  return git(reviewDir, ["rev-parse", "HEAD"]);
}

export function readGitStatus(reviewDir: string): string {
  return git(reviewDir, ["status", "--porcelain"]);
}

export function switchReviewRef(input: { reviewDir: string; ref: string }): string {
  if (readGitStatus(input.reviewDir)) {
    throw new Error(`review worktree has uncommitted changes; refusing to switch to ${input.ref}`);
  }
  git(input.reviewDir, ["switch", "--detach", input.ref]);
  return readHead(input.reviewDir);
}

function resolveGitPath(base: string, value: string): string {
  return path.resolve(base, value);
}

export function assertReviewWorktreeRoot(input: { primaryRoot: string; reviewDir: string }): void {
  const primary = path.resolve(input.primaryRoot);
  const review = path.resolve(input.reviewDir);
  if (primary === review) {
    throw new Error("review worktree must not be the primary checkout");
  }
  const relative = path.relative(primary, review);
  if (relative && !relative.startsWith("..") && !path.isAbsolute(relative)) {
    throw new Error(
      `review worktree must live outside the primary checkout (${review}); netlify serve resolves nested worktrees to the primary repository`,
    );
  }
  const top = resolveGitPath(
    input.reviewDir,
    git(input.reviewDir, ["rev-parse", "--show-toplevel"]),
  );
  if (top !== review) {
    throw new Error(`review path is not a worktree root: ${input.reviewDir}`);
  }
  const primaryCommon = resolveGitPath(
    input.primaryRoot,
    git(input.primaryRoot, ["rev-parse", "--git-common-dir"]),
  );
  const reviewCommon = resolveGitPath(
    input.reviewDir,
    git(input.reviewDir, ["rev-parse", "--git-common-dir"]),
  );
  if (primaryCommon !== reviewCommon) {
    throw new Error(`review worktree belongs to a different repository: ${input.reviewDir}`);
  }
}

export function assertNoReviewEnv(reviewDir: string): void {
  const file = path.join(reviewDir, ".env.local");
  if (existsSync(file)) {
    throw new Error(
      `review worktree contains .env.local (${reviewDir}); remove it so the watcher controls the environment`,
    );
  }
}

export function ensureReviewWorktree(input: {
  primaryRoot: string;
  reviewDir: string;
  ref: string;
}): void {
  if (existsSync(input.reviewDir)) {
    assertReviewWorktreeRoot(input);
    switchReviewRef({ reviewDir: input.reviewDir, ref: input.ref });
    return;
  }
  mkdirSync(path.dirname(input.reviewDir), { recursive: true });
  git(input.primaryRoot, ["worktree", "add", "--detach", input.reviewDir, input.ref]);
  assertReviewWorktreeRoot(input);
}

const defaultRun: Run = (command, args, options) => {
  const result = spawnSync(command, args, { cwd: options.cwd, stdio: options.stdio });
  return { status: result.status, error: result.error };
};

function readOptionalFile(file: string): string | null {
  try {
    return readFileSync(file, "utf8");
  } catch {
    return null;
  }
}

export function ensureDependencies(input: {
  reviewDir: string;
  stateDir: string;
  run?: Run;
}): void {
  const lockFile = path.join(input.reviewDir, "pnpm-lock.yaml");
  const recordedPath = path.join(input.stateDir, "lock-hash.txt");
  const currentHash = hashFile(lockFile);
  const recordedHash = existsSync(recordedPath) ? readFileSync(recordedPath, "utf8").trim() : null;
  const modulesDir = path.join(input.reviewDir, "node_modules");
  const nodeLinker = readNodeLinker(readOptionalFile(path.join(modulesDir, ".modules.yaml")));
  const shouldInstall = shouldInstallDependencies({
    hasNodeModules: existsSync(modulesDir),
    currentHash,
    recordedHash,
    nodeLinker,
  });
  if (!shouldInstall) return;

  mkdirSync(input.stateDir, { recursive: true });
  if (existsSync(modulesDir) && nodeLinker !== "hoisted") {
    // Converting an isolated pnpm store in place makes pnpm fetch optional
    // platform packages it does not need; a clean hoisted install is cheaper
    // and reproducible.
    rmSync(modulesDir, { recursive: true, force: true });
  }
  // Netlify caches local Function bundles; a layout or lockfile change would
  // otherwise reuse bundles that point at the previous node_modules.
  rmSync(path.join(input.reviewDir, ".netlify"), { recursive: true, force: true });
  const { command, args } = buildPnpmInstallCommand(process.platform);
  const result = (input.run ?? defaultRun)(command, args, {
    cwd: input.reviewDir,
    stdio: "inherit",
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`pnpm install failed with exit ${result.status ?? "unknown"}`);
  }
  if (currentHash) writeFileSync(recordedPath, currentHash);
}
