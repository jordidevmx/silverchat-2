import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import test from "node:test";

const root = resolve(import.meta.dirname, "..");
const legacyNames = ["VITE_SUPABASE_ANON_KEY", "SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY"];
const runtimeRoots = ["src", "netlify/functions", "supabase/functions"];

function runtimeFiles(directory: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(directory)) {
    const fullPath = join(directory, entry);
    if (statSync(fullPath).isDirectory()) {
      files.push(...runtimeFiles(fullPath));
    } else if (/\.(ts|tsx|mjs|js)$/.test(entry)) {
      files.push(fullPath);
    }
  }
  return files;
}

test("runtime code does not read the legacy Supabase anon/service_role variables", () => {
  for (const directory of runtimeRoots) {
    for (const file of runtimeFiles(resolve(root, directory))) {
      const source = readFileSync(file, "utf8");
      for (const legacy of legacyNames) {
        assert.equal(
          source.includes(legacy),
          false,
          `${file.slice(root.length + 1)} still references ${legacy}`,
        );
      }
    }
  }
});

test(".env.example documents only the publishable/secret names", () => {
  const source = readFileSync(resolve(root, ".env.example"), "utf8");
  for (const legacy of legacyNames) {
    assert.equal(source.includes(legacy), false, `.env.example still references ${legacy}`);
  }
  for (const name of [
    "VITE_SUPABASE_PUBLISHABLE_KEY",
    "SUPABASE_PUBLISHABLE_KEY",
    "SUPABASE_SECRET_KEY",
    "VITE_VAPID_PUBLIC_KEY",
  ]) {
    assert.equal(source.includes(name), true, `.env.example is missing ${name}`);
  }
});
