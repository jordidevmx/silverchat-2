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
  readNodeLinker,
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
    args: ["/d", "/s", "/c", "pnpm install --frozen-lockfile --node-linker=hoisted"],
  });
  assert.deepEqual(buildPnpmInstallCommand("linux"), {
    command: "pnpm",
    args: ["install", "--frozen-lockfile", "--node-linker=hoisted"],
  });
  assert.deepEqual(buildKillCommand("win32", 1234), {
    command: "taskkill",
    args: ["/PID", "1234", "/T", "/F"],
  });
  const magicLink = "http://localhost:8888/api/auth/callback?token_hash=abc&type=magiclink";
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

test("readNodeLinker reads pnpm's modules manifest", () => {
  assert.equal(readNodeLinker(null), null);
  assert.equal(readNodeLinker(""), null);
  assert.equal(readNodeLinker('{\n  "nodeLinker": "isolated"\n}'), "isolated");
  assert.equal(readNodeLinker('{\n  "nodeLinker": "hoisted"\n}'), "hoisted");
});

test("dependencies install when node_modules is missing, misconfigured, or stale", () => {
  assert.equal(
    shouldInstallDependencies({
      hasNodeModules: false,
      currentHash: "a",
      recordedHash: "a",
      nodeLinker: "hoisted",
    }),
    true,
  );
  assert.equal(
    shouldInstallDependencies({
      hasNodeModules: true,
      currentHash: "b",
      recordedHash: "a",
      nodeLinker: "hoisted",
    }),
    true,
  );
  assert.equal(
    shouldInstallDependencies({
      hasNodeModules: true,
      currentHash: "a",
      recordedHash: "a",
      nodeLinker: "isolated",
    }),
    true,
  );
  assert.equal(
    shouldInstallDependencies({
      hasNodeModules: true,
      currentHash: "a",
      recordedHash: "a",
      nodeLinker: null,
    }),
    true,
  );
  assert.equal(
    shouldInstallDependencies({
      hasNodeModules: true,
      currentHash: "a",
      recordedHash: "a",
      nodeLinker: "hoisted",
    }),
    false,
  );
});

test("build scan reports forbidden values by label and never echoes the value", (t) => {
  const root = mkdtempSync(path.join(tmpdir(), "review-scan-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(path.join(root, "assets"));
  writeFileSync(path.join(root, "assets", "index.js"), "console.log('clean')");
  assert.deepEqual(scanBuildForSecrets(root, [{ label: "production ref", value: "prod-ref" }]), []);

  writeFileSync(
    path.join(root, "assets", "leak.js"),
    "const url = 'https://prod-ref.supabase.co';",
  );
  const forbidden = [
    { label: "production ref", value: "prod-ref" },
    { label: "secret key", value: "sb_secret_value" },
  ];
  assert.deepEqual(scanBuildForSecrets(root, forbidden), ["production ref"]);

  writeFileSync(path.join(root, "assets", "manifest.webmanifest"), '{"key":"sb_secret_value"}');
  const found = scanBuildForSecrets(root, forbidden);
  assert.deepEqual(found, ["production ref", "secret key"]);
  assert.equal(found.join(" ").includes("production ref"), true);
  assert.equal(found.join(" ").includes("prod-ref"), false);
});
