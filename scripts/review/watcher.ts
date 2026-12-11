import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:net";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import {
  buildChildEnv,
  buildMagicLink,
  DEFAULT_PORT,
  defaultReviewDir,
  formatStatus,
  PRODUCTION_REF,
  parseArgs,
  parseEnvFile,
  type ReviewEnv,
  resolveUserEmail,
  type TestUser,
  validateReviewEnv,
  type WatcherStatus,
} from "./config.ts";
import {
  assertNoReviewEnv,
  ensureDependencies,
  ensureReviewWorktree,
  findPrimaryRoot,
  readHead,
  switchReviewRef,
} from "./git.ts";
import {
  buildKillCommand,
  buildOpenCommand,
  buildServeCommand,
  scanBuildForSecrets,
} from "./process.ts";

export type Paths = {
  primaryRoot: string;
  envFile: string;
  reviewDir: string;
  stateDir: string;
};

export type WatcherOptions = {
  initialRef: string | null;
  port: number;
  open: boolean;
  paths: Paths;
};

export type LoginOptions = {
  user: TestUser;
  print: boolean;
  port: number;
};

type WatcherRecord = {
  pid: number;
  port: number;
  envFile: string;
  reviewDir: string;
  startedAt: string;
};

type WatcherCommand = {
  id: string;
  action: "switch";
  ref: string;
};

export type CliDependencies = {
  stdout: (text: string) => void;
  stderr: (text: string) => void;
  resolvePaths: (cwd: string) => Paths;
  isWatcherRunning: (stateDir: string) => boolean;
  readStatus: (stateDir: string) => WatcherStatus | null;
  sendSwitch: (stateDir: string, ref: string) => string;
  waitForStatus: (
    stateDir: string,
    commandId: string,
    timeoutMs: number,
  ) => Promise<WatcherStatus | null>;
  startWatcher: (options: WatcherOptions) => Promise<number>;
  stopWatcher: (stateDir: string) => boolean;
  login: (options: LoginOptions) => Promise<void>;
};

const USAGE = `usage:
  pnpm review [ref] [--port <port>] [--no-open]
  pnpm review status
  pnpm review stop
  pnpm review login <a|b|c> [--print] [--port <port>]
  pnpm review --help
`;

const STATUS_TERMINAL = new Set(["ready", "failed", "stopped"]);

export function createPaths(input: {
  cwd: string;
  envFile?: string;
  reviewDir?: string;
  stateDir?: string;
}): Paths {
  const primaryRoot = findPrimaryRoot(input.cwd);
  const resolve = (value: string | undefined, fallback: string): string =>
    path.resolve(primaryRoot, value ?? fallback);
  return {
    primaryRoot,
    envFile: resolve(input.envFile ?? process.env.REVIEW_ENV_FILE, ".env.local"),
    reviewDir: resolve(
      input.reviewDir ?? process.env.REVIEW_WORKTREE,
      defaultReviewDir(primaryRoot),
    ),
    stateDir: resolve(input.stateDir ?? process.env.REVIEW_STATE_DIR, ".tmp/review"),
  };
}

function stateFile(stateDir: string, name: string): string {
  return path.join(stateDir, name);
}

function readJson<T>(file: string): T | null {
  try {
    return JSON.parse(readFileSync(file, "utf8")) as T;
  } catch {
    return null;
  }
}

function writeJson(file: string, value: unknown): void {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}

export function readStatus(stateDir: string): WatcherStatus | null {
  return readJson<WatcherStatus>(stateFile(stateDir, "status.json"));
}

export function writeStatus(stateDir: string, status: WatcherStatus): void {
  writeJson(stateFile(stateDir, "status.json"), status);
}

function readCommand(stateDir: string): WatcherCommand | null {
  return readJson<WatcherCommand>(stateFile(stateDir, "command.json"));
}

function writeCommand(stateDir: string, command: WatcherCommand): void {
  writeJson(stateFile(stateDir, "command.json"), command);
}

function readWatcherRecord(stateDir: string): WatcherRecord | null {
  return readJson<WatcherRecord>(stateFile(stateDir, "watcher.json"));
}

function watcherLockFile(stateDir: string): string {
  return stateFile(stateDir, "watcher.lock");
}

function readLockPid(stateDir: string): number | null {
  try {
    const value = Number.parseInt(readFileSync(watcherLockFile(stateDir), "utf8").trim(), 10);
    return Number.isInteger(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

function isProcessRunning(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

export type WatcherLock = { ok: true; release: () => void } | { ok: false; pid: number };

export function acquireWatcherLock(stateDir: string): WatcherLock {
  mkdirSync(stateDir, { recursive: true });
  const file = watcherLockFile(stateDir);
  try {
    const fd = openSync(file, "wx");
    writeFileSync(fd, String(process.pid));
    closeSync(fd);
    return { ok: true, release: () => rmSync(file, { force: true }) };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    const pid = readLockPid(stateDir);
    if (pid && isProcessRunning(pid)) return { ok: false, pid };
    rmSync(file, { force: true });
    return acquireWatcherLock(stateDir);
  }
}

function readWatcherPid(stateDir: string): number | null {
  return readLockPid(stateDir) ?? readWatcherRecord(stateDir)?.pid ?? null;
}

export function isWatcherRunning(stateDir: string): boolean {
  const pid = readWatcherPid(stateDir);
  if (pid === null) return false;
  if (isProcessRunning(pid)) return true;
  rmSync(watcherLockFile(stateDir), { force: true });
  rmSync(stateFile(stateDir, "watcher.json"), { force: true });
  return false;
}

export function createCommandGate(
  initialCommandId: string | null,
): (command: WatcherCommand | null) => boolean {
  let lastCommandId = initialCommandId;
  return (command) => {
    if (!command || command.id === lastCommandId) return false;
    lastCommandId = command.id;
    return true;
  };
}

export function sendSwitch(stateDir: string, ref: string): string {
  const id = randomUUID();
  writeCommand(stateDir, { id, action: "switch", ref });
  return id;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function waitForStatus(
  stateDir: string,
  commandId: string,
  timeoutMs: number,
): Promise<WatcherStatus | null> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const status = readStatus(stateDir);
    if (status?.commandId === commandId && STATUS_TERMINAL.has(status.state)) {
      return status;
    }
    if (!isWatcherRunning(stateDir)) {
      return status ? { ...status, state: "failed", message: "watcher stopped", commandId } : null;
    }
    await sleep(500);
  }
  return null;
}

function killTree(pid: number): void {
  if (process.platform === "win32") {
    const command = buildKillCommand(process.platform, pid);
    spawnSync(command.command, command.args, { stdio: "ignore" });
    return;
  }
  try {
    process.kill(pid, "SIGTERM");
  } catch {
    // The process may already be gone.
  }
}

export function stopWatcher(stateDir: string): boolean {
  const record = readWatcherRecord(stateDir);
  const pid = readWatcherPid(stateDir);
  if (pid === null) return false;
  if (!isProcessRunning(pid)) {
    rmSync(watcherLockFile(stateDir), { force: true });
    rmSync(stateFile(stateDir, "watcher.json"), { force: true });
    return false;
  }
  killTree(pid);
  rmSync(watcherLockFile(stateDir), { force: true });
  rmSync(stateFile(stateDir, "watcher.json"), { force: true });
  const previous = readStatus(stateDir);
  const command = readCommand(stateDir);
  writeStatus(stateDir, {
    state: "stopped",
    ref: previous?.ref ?? command?.ref ?? null,
    commit: previous?.commit ?? null,
    message: "watcher stopped",
    port: record?.port ?? previous?.port ?? DEFAULT_PORT,
    updatedAt: new Date().toISOString(),
    ...(command ? { commandId: command.id } : {}),
  });
  return true;
}

type LoadedEnv = { ok: true; env: ReviewEnv; warnings: string[] } | { ok: false; errors: string[] };

function loadEnv(envFile: string, port: number): LoadedEnv {
  if (!existsSync(envFile)) {
    return { ok: false, errors: [`environment file not found: ${envFile}`] };
  }
  try {
    const parsed = parseEnvFile(readFileSync(envFile, "utf8"));
    const validation = validateReviewEnv(parsed, { port });
    if (!validation.ok) return { ok: false, errors: validation.errors };
    return { ok: true, env: validation.env, warnings: validation.warnings };
  } catch (error) {
    return {
      ok: false,
      errors: [
        `cannot read environment file ${envFile}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      ],
    };
  }
}

function isPortFree(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const server = createServer();
    server.once("error", () => resolve(false));
    server.once("listening", () => {
      server.close(() => resolve(true));
    });
    server.listen(port);
  });
}

function openUrl(url: string): void {
  const { command, args } = buildOpenCommand(process.platform, url);
  const child = spawn(command, args, { detached: true, stdio: "ignore", windowsHide: true });
  child.on("error", () => {
    // Opening the browser is best-effort; the URL is still printed by callers.
  });
  child.unref();
}

function waitForExit(processHandle: ChildProcess, timeoutMs: number): Promise<void> {
  if (processHandle.exitCode !== null) return Promise.resolve();
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      processHandle.off("exit", finish);
      resolve();
    };
    const timer = setTimeout(finish, timeoutMs);
    processHandle.once("exit", finish);
  });
}

async function waitForReady(processHandle: ChildProcess, port: number): Promise<void> {
  const deadline = Date.now() + 10 * 60_000;
  while (Date.now() < deadline) {
    if (processHandle.exitCode !== null) {
      throw new Error(`netlify serve exited with code ${processHandle.exitCode}`);
    }
    try {
      const response = await fetch(`http://localhost:${port}/`, {
        redirect: "manual",
        signal: AbortSignal.timeout(5_000),
      });
      if (response.status >= 200 && response.status < 500) return;
    } catch {
      // Keep polling until the server starts or the deadline passes.
    }
    await sleep(500);
  }
  throw new Error("timed out waiting for netlify serve");
}

export async function runWatcher(options: WatcherOptions): Promise<number> {
  const { paths, port, open } = options;
  mkdirSync(paths.stateDir, { recursive: true });
  const logFile = stateFile(paths.stateDir, "review.log");
  const log = (text: string): void => {
    try {
      writeFileSync(logFile, text, { flag: "a" });
    } catch {
      // Logging must never stop the watcher.
    }
  };
  const print = (text: string): void => {
    process.stdout.write(text);
    log(text);
  };
  const printError = (text: string): void => {
    process.stderr.write(text);
    log(text);
  };

  const lock = acquireWatcherLock(paths.stateDir);
  if (!lock.ok) {
    printError(`review: another watcher is already running (pid ${lock.pid})\n`);
    return 1;
  }
  process.once("exit", () => rmSync(watcherLockFile(paths.stateDir), { force: true }));

  let currentRef = options.initialRef ?? "main";
  let currentHead: string | null = null;
  let stopped = false;
  let child: ChildProcess | null = null;
  const intentionalKills = new WeakSet<ChildProcess>();
  let opened = false;
  let timer: NodeJS.Timeout | null = null;

  const setStatus = (
    state: WatcherStatus["state"],
    ref: string | null,
    commit: string | null,
    message: string,
    commandId?: string,
  ): void => {
    const value: WatcherStatus = {
      state,
      ref,
      commit,
      message,
      port,
      updatedAt: new Date().toISOString(),
      ...(commandId ? { commandId } : {}),
    };
    writeStatus(paths.stateDir, value);
    print(formatStatus(value));
  };

  const fail = (message: string): number => {
    setStatus("failed", currentRef, currentHead, message);
    printError(`review: ${message}\n`);
    return 1;
  };

  const loaded = loadEnv(paths.envFile, port);
  if (!loaded.ok) {
    for (const error of loaded.errors) printError(`review: ${error}\n`);
    return fail("environment validation failed");
  }
  for (const warning of loaded.warnings) printError(`review: warning: ${warning}\n`);
  let env = loaded.env;
  setStatus("starting", currentRef, currentHead, "preparing review worktree");

  if (existsSync(path.join(paths.reviewDir, ".env.local"))) {
    return fail(
      `review worktree contains .env.local (${paths.reviewDir}); remove it so the watcher controls the environment`,
    );
  }

  if (!(await isPortFree(port))) {
    return fail(`port ${port} is already in use; stop the other server or pass --port`);
  }

  try {
    ensureReviewWorktree({
      primaryRoot: paths.primaryRoot,
      reviewDir: paths.reviewDir,
      ref: currentRef,
    });
    ensureDependencies({ reviewDir: paths.reviewDir, stateDir: paths.stateDir });
    currentHead = readHead(paths.reviewDir);
  } catch (error) {
    return fail(error instanceof Error ? error.message : String(error));
  }

  writeJson(stateFile(paths.stateDir, "watcher.json"), {
    pid: process.pid,
    port,
    envFile: paths.envFile,
    reviewDir: paths.reviewDir,
    startedAt: new Date().toISOString(),
  } satisfies WatcherRecord);

  const killServer = async (): Promise<void> => {
    const handle = child;
    if (!handle || handle.exitCode !== null) {
      child = null;
      return;
    }
    intentionalKills.add(handle);
    const pid = handle.pid;
    if (pid) {
      if (process.platform === "win32") {
        killTree(pid);
      } else {
        try {
          process.kill(-pid, "SIGTERM");
        } catch {
          try {
            handle.kill("SIGTERM");
          } catch {
            // Already gone.
          }
        }
      }
    }
    await waitForExit(handle, 5_000);
    if (handle.exitCode === null) {
      try {
        handle.kill("SIGKILL");
      } catch {
        // Already gone.
      }
    }
    child = null;
  };

  const startServer = async (ref: string, commandId?: string): Promise<boolean> => {
    try {
      assertNoReviewEnv(paths.reviewDir);
    } catch (error) {
      setStatus(
        "failed",
        ref,
        currentHead,
        error instanceof Error ? error.message : String(error),
        commandId,
      );
      return false;
    }
    setStatus("building", ref, currentHead, "starting netlify serve", commandId);
    const command = buildServeCommand(process.platform, port);
    const handle = spawn(command.command, command.args, {
      cwd: paths.reviewDir,
      env: buildChildEnv(env, { port }),
      stdio: ["ignore", "pipe", "pipe"],
      detached: process.platform !== "win32",
    });
    child = handle;
    const write = (chunk: Buffer): void => {
      const text = chunk.toString();
      process.stdout.write(text);
      log(text);
    };
    handle.stdout?.on("data", write);
    handle.stderr?.on("data", write);
    handle.on("exit", (code, signal) => {
      if (intentionalKills.has(handle) || stopped) return;
      setStatus(
        "failed",
        ref,
        currentHead,
        `netlify serve exited (${code ?? signal ?? "unknown"})`,
        commandId,
      );
    });
    handle.on("error", (error) => {
      if (intentionalKills.has(handle) || stopped) return;
      setStatus(
        "failed",
        ref,
        currentHead,
        `netlify serve failed to start: ${error.message}`,
        commandId,
      );
    });

    try {
      await waitForReady(handle, port);
      const leaks = scanBuildForSecrets(path.join(paths.reviewDir, "dist"), [
        { label: "Production project ref", value: PRODUCTION_REF },
        { label: "Supabase secret key", value: env.supabaseSecretKey },
      ]);
      if (leaks.length > 0) {
        await killServer();
        setStatus(
          "failed",
          ref,
          currentHead,
          `build contains forbidden values: ${leaks.join(", ")}`,
          commandId,
        );
        return false;
      }
      setStatus("ready", ref, currentHead, "ok", commandId);
      if (open && !opened) {
        opened = true;
        openUrl(`http://localhost:${port}`);
      }
      return true;
    } catch (error) {
      await killServer();
      setStatus(
        "failed",
        ref,
        currentHead,
        error instanceof Error ? error.message : String(error),
        commandId,
      );
      return false;
    }
  };

  let busy = false;
  const acceptCommand = createCommandGate(readCommand(paths.stateDir)?.id ?? null);

  const shutdown = async (): Promise<void> => {
    if (stopped) return;
    stopped = true;
    if (timer) clearInterval(timer);
    await killServer();
    setStatus("stopped", currentRef, currentHead, "watcher stopped");
    rmSync(stateFile(paths.stateDir, "watcher.json"), { force: true });
    rmSync(watcherLockFile(paths.stateDir), { force: true });
    process.exit(0);
  };
  process.once("SIGINT", () => void shutdown());
  process.once("SIGTERM", () => void shutdown());

  await startServer(currentRef);

  const tick = async (): Promise<void> => {
    if (busy || stopped) return;
    const next = readCommand(paths.stateDir);
    if (next && acceptCommand(next)) {
      busy = true;
      try {
        const nextEnv = loadEnv(paths.envFile, port);
        if (!nextEnv.ok) {
          setStatus("failed", next.ref, currentHead, nextEnv.errors.join("; "), next.id);
          return;
        }
        for (const warning of nextEnv.warnings) printError(`review: warning: ${warning}\n`);
        env = nextEnv.env;
        setStatus("switching", next.ref, currentHead, "stopping current server", next.id);
        await killServer();
        currentHead = switchReviewRef({ reviewDir: paths.reviewDir, ref: next.ref });
        currentRef = next.ref;
        setStatus("installing", next.ref, currentHead, "checking dependencies", next.id);
        ensureDependencies({ reviewDir: paths.reviewDir, stateDir: paths.stateDir });
        await startServer(next.ref, next.id);
      } catch (error) {
        setStatus(
          "failed",
          next.ref,
          currentHead,
          error instanceof Error ? error.message : String(error),
          next.id,
        );
      } finally {
        busy = false;
      }
      return;
    }

    try {
      const head = readHead(paths.reviewDir);
      if (head !== currentHead) {
        busy = true;
        try {
          const nextEnv = loadEnv(paths.envFile, port);
          if (!nextEnv.ok) {
            setStatus("failed", currentRef, head, nextEnv.errors.join("; "));
            currentHead = head;
            return;
          }
          env = nextEnv.env;
          currentHead = head;
          currentRef = `detached@${head.slice(0, 7)}`;
          setStatus("switching", currentRef, head, "detected external checkout");
          await killServer();
          setStatus("installing", currentRef, head, "checking dependencies");
          ensureDependencies({ reviewDir: paths.reviewDir, stateDir: paths.stateDir });
          await startServer(currentRef);
        } finally {
          busy = false;
        }
      }
    } catch {
      // A checkout may briefly make HEAD unreadable; retry on the next tick.
    }
  };

  timer = setInterval(() => {
    void tick();
  }, 750);

  await new Promise<void>(() => {
    // Keep the process alive until a signal arrives.
  });
  return 0;
}

async function login(options: LoginOptions, paths: Paths): Promise<void> {
  if (!isWatcherRunning(paths.stateDir)) {
    throw new Error("review watcher is not running; run pnpm review first");
  }
  const loaded = loadEnv(paths.envFile, options.port);
  if (!loaded.ok) {
    throw new Error(loaded.errors.join("; "));
  }
  const email = resolveUserEmail(options.user);
  if (!email) throw new Error(`unknown test user: ${options.user}`);

  try {
    const response = await fetch(`http://localhost:${options.port}/`, {
      redirect: "manual",
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok && response.status >= 500) {
      throw new Error(`server returned ${response.status}`);
    }
  } catch (error) {
    throw new Error(
      `review server is not reachable on http://localhost:${options.port}: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }

  const client = createClient(loaded.env.supabaseUrl, loaded.env.supabaseSecretKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await client.auth.admin.generateLink({
    type: "magiclink",
    email,
  });
  if (error) {
    throw new Error(
      `generateLink failed (${error.status ?? "unknown"} ${error.code ?? "unknown"})`,
    );
  }
  const tokenHash = data.properties?.hashed_token;
  if (!tokenHash) throw new Error("generateLink returned no hashed_token");
  const url = buildMagicLink({ port: options.port, tokenHash });
  if (options.print) {
    process.stdout.write(`${url}\n`);
    return;
  }
  openUrl(url);
  process.stdout.write(`review: opened magic link for ${options.user} (single use)\n`);
}

export async function runCli(
  argv: string[],
  overrides: Partial<CliDependencies> = {},
): Promise<number> {
  const action = parseArgs(argv);
  if (action.kind === "help") {
    (overrides.stdout ?? ((text) => process.stdout.write(text)))(USAGE);
    return 0;
  }
  if (action.kind === "error") {
    (overrides.stderr ?? ((text) => process.stderr.write(text)))(
      `review: ${action.message}\n\n${USAGE}`,
    );
    return 2;
  }

  const stdout = overrides.stdout ?? ((text: string) => process.stdout.write(text));
  const stderr = overrides.stderr ?? ((text: string) => process.stderr.write(text));
  let paths: Paths;
  try {
    paths = (overrides.resolvePaths ?? ((cwd) => createPaths({ cwd })))(process.cwd());
  } catch (error) {
    stderr(`review: ${error instanceof Error ? error.message : String(error)}\n`);
    return 1;
  }

  const isRunning = (overrides.isWatcherRunning ?? isWatcherRunning)(paths.stateDir);
  const readCurrent = overrides.readStatus ?? readStatus;
  const switchTo = overrides.sendSwitch ?? sendSwitch;
  const wait = overrides.waitForStatus ?? waitForStatus;
  const stop = overrides.stopWatcher ?? stopWatcher;
  const start = overrides.startWatcher ?? ((options: WatcherOptions) => runWatcher(options));
  const loginImpl = overrides.login ?? ((options: LoginOptions) => login(options, paths));

  if (action.kind === "status") {
    if (!isRunning) {
      stderr("review: not running\n");
      return 1;
    }
    const status = readCurrent(paths.stateDir);
    if (!status) {
      stderr("review: watcher is running but status is unavailable\n");
      return 1;
    }
    stdout(formatStatus(status));
    return 0;
  }

  if (action.kind === "stop") {
    if (!stop(paths.stateDir)) {
      stderr("review: not running\n");
      return 1;
    }
    stdout("review: stopped\n");
    return 0;
  }

  if (action.kind === "login") {
    try {
      const running = readCurrent(paths.stateDir);
      const port = action.port === DEFAULT_PORT && running ? running.port : action.port;
      await loginImpl({ user: action.user, print: action.print, port });
      return 0;
    } catch (error) {
      stderr(`review: ${error instanceof Error ? error.message : String(error)}\n`);
      return 1;
    }
  }

  if (isRunning) {
    if (action.ref) {
      const id = switchTo(paths.stateDir, action.ref);
      const status = await wait(paths.stateDir, id, 15 * 60_000);
      if (!status) {
        stderr(`review: timed out waiting for ${action.ref}\n`);
        return 1;
      }
      stdout(formatStatus(status));
      return status.state === "ready" ? 0 : 1;
    }
    const status = readCurrent(paths.stateDir);
    if (!status) {
      stderr("review: watcher is running but status is unavailable\n");
      return 1;
    }
    stdout(formatStatus(status));
    return 0;
  }

  stdout("review: starting watcher...\n");
  return start({
    initialRef: action.ref ?? "main",
    port: action.port,
    open: action.open,
    paths,
  });
}

export { DEFAULT_PORT };
