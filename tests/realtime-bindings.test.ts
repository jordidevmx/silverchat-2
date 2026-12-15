import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

// A table bound to a Realtime channel but missing from the
// `supabase_realtime` publication does not fail loudly: the channel joins and
// then delivers nothing. This guard keeps the client bindings and the audited
// publication list in `supabase/tests/realtime_coverage.sql` in lockstep, so a
// new binding cannot silently kill a whole channel again.

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const coverageSql = join(repoRoot, "supabase", "tests", "realtime_coverage.sql");
const liveProbe = join(repoRoot, "tests", "realtime-live.mjs");

function auditedTables(): string[] {
  const sql = readFileSync(coverageSql, "utf8");
  const block = sql.match(/tablename IN \(([\s\S]*?)\)/);
  assert.ok(block?.[1], "realtime_coverage.sql must hold the audited table list");
  const list = block[1];
  return [...list.matchAll(/'([a-z0-9_]+)'/g)].map((match) => match[1] ?? "").sort();
}

function sourceFiles(directory: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...sourceFiles(path));
    else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) files.push(path);
  }
  return files;
}

function boundTables(files: string[]): { tables: string[]; where: string[] } {
  const tables = new Set<string>();
  const where: string[] = [];
  for (const file of files) {
    const source = readFileSync(file, "utf8");
    for (const match of source.matchAll(/table:\s*["']([a-z0-9_]+)["']/g)) {
      const table = match[1] ?? "";
      tables.add(table);
      where.push(`${relative(repoRoot, file)}: ${table}`);
    }
  }
  return { tables: [...tables].sort(), where };
}

test("client realtime bindings match the audited publication list", () => {
  const audited = auditedTables();
  const client = boundTables(sourceFiles(join(repoRoot, "src")));

  assert.deepEqual(
    audited.filter((table) => !client.tables.includes(table)),
    [],
    "audited tables that no client code binds",
  );
  const unbound = client.tables.filter((table) => !audited.includes(table));
  assert.deepEqual(
    unbound,
    [],
    `client bindings missing from the audited list: ${unbound.join(", ")}`,
  );
});

test("the live probe binds exactly the audited tables", () => {
  const audited = auditedTables();
  const probe = boundTables([liveProbe]);

  assert.deepEqual(
    probe.tables.filter((table) => !audited.includes(table)),
    [],
    `live probe bindings missing from the audited list: ${probe.where.join(", ")}`,
  );
  assert.deepEqual(
    audited.filter((table) => !probe.tables.includes(table)),
    [],
    "audited tables the live probe never binds",
  );
});
