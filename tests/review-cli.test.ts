import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import {
  acquireWatcherLock,
  createCommandGate,
  runCli,
  isWatcherRunning as watcherIsRunning,
} from "../scripts/review/watcher.ts";

const paths = {
  primaryRoot: "/repo",
  envFile: "/repo/.env.local",
  reviewDir: "/repo/.worktrees/review",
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

test("login uses the running watcher port when --port is omitted", async () => {
  const calls: Array<{ port: number }> = [];
  const code = await runCli(["login", "a"], {
    resolvePaths: () => paths,
    readStatus: () => ({
      state: "ready",
      ref: "main",
      commit: "1234567890",
      message: "ok",
      port: 8899,
      updatedAt: "2026-12-10T00:00:00.000Z",
    }),
    login: async (options) => {
      calls.push({ port: options.port });
    },
  });
  assert.equal(code, 0);
  assert.equal(calls[0]?.port, 8899);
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

  const invalid = await runCli(["login", "z"], {
    resolvePaths: () => paths,
    stderr: () => {},
  });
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

test("command gate accepts a switch that arrives during the initial build", () => {
  const gate = createCommandGate("stale");
  assert.equal(gate({ id: "during-build", action: "switch", ref: "real-camera-capture" }), true);
  assert.equal(gate({ id: "during-build", action: "switch", ref: "real-camera-capture" }), false);
  assert.equal(gate({ id: "next", action: "switch", ref: "other" }), true);
});

test("watcher lock prevents a second watcher and clears a stale lock", (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), "review-lock-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  const first = acquireWatcherLock(dir);
  assert.equal(first.ok, true);
  if (!first.ok) return;

  const second = acquireWatcherLock(dir);
  assert.equal(second.ok, false);
  if (second.ok) return;
  assert.equal(second.pid, process.pid);

  first.release();
  const third = acquireWatcherLock(dir);
  assert.equal(third.ok, true);
  if (!third.ok) return;
  third.release();

  writeFileSync(path.join(dir, "watcher.lock"), "999999");
  assert.equal(watcherIsRunning(dir), false);
  assert.equal(existsSync(path.join(dir, "watcher.lock")), false);
});
