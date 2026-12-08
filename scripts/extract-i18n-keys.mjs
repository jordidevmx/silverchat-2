#!/usr/bin/env node
/**
 * Extracts every translatable English source string into a single key list.
 *
 * Catalogs are keyed by the English source string, so a new language starts by
 * copying `src/i18n/locales/source-keys.json` and translating its values. Run
 * `pnpm i18n:extract` after adding copy; the script writes the sorted list.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(ROOT, "src");
const OUTPUT = join(SRC, "i18n", "locales", "source-keys.json");

const DICTIONARY_FILES = new Set([
  "src/app/providers/i18n-provider.tsx",
  "src/features/auth/i18n.ts",
  "src/features/calls/i18n.ts",
  "src/features/chats/i18n.ts",
  "src/features/messages/lib/conversationStrings.ts",
]);

function walk(directory) {
  const entries = readdirSync(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...walk(full));
    else if (/\.(ts|tsx)$/.test(entry.name)) files.push(full);
  }
  return files;
}

// `t("...")`, `say("...", ...)`, `translate(lang, "...")`, `localize(lang, "...")`.
const CALL_PATTERNS = [
  /\bt\(\s*(["'`])((?:\\.|(?!\1).)+)\1/g,
  /\bsay\(\s*(["'`])((?:\\.|(?!\1).)+)\1\s*,/g,
  /\btranslate\([^,]+,\s*(["'`])((?:\\.|(?!\1).)+)\1/g,
  /\blocalize\([^,]+,\s*(["'`])((?:\\.|(?!\1).)+)\1\s*,/g,
];

// Dictionary entries: `English key: "translation"` and `en: "English value"`.
const DICTIONARY_KEY = /^\s*(?:"([^"]+)"|'([^']+)'|([A-Za-z][\w.]*))\s*:/gm;
const DICTIONARY_EN = /\ben:\s*(["'])((?:\\.|(?!\1).)+)\1/g;

function unescapeLiteral(value) {
  return value.replace(/\\(["'`\\])/g, "$1");
}

const keys = new Set();
for (const file of walk(SRC)) {
  const source = readFileSync(file, "utf8");
  const relativePath = relative(ROOT, file).replaceAll("\\", "/");
  for (const pattern of CALL_PATTERNS) {
    for (const match of source.matchAll(pattern)) keys.add(unescapeLiteral(match[2]));
  }
  if (!DICTIONARY_FILES.has(relativePath)) continue;
  if (relativePath !== "src/features/messages/lib/conversationStrings.ts") {
    for (const match of source.matchAll(DICTIONARY_KEY)) {
      const key = match[1] ?? match[2] ?? match[3];
      if (key) keys.add(key);
    }
  }
  for (const match of source.matchAll(DICTIONARY_EN)) keys.add(unescapeLiteral(match[2]));
}

const sorted = [...keys]
  .map((key) => key.trim())
  .filter(
    (key) =>
      key &&
      !/^\d+$/.test(key) &&
      !key.includes("${") &&
      !/^[a-z][a-zA-Z0-9]*(\.[a-zA-Z0-9]+)+$/.test(key),
  )
  .sort((a, b) => a.localeCompare(b));

writeFileSync(OUTPUT, `${JSON.stringify(sorted, null, 2)}\n`);
console.log(
  `Wrote ${sorted.length} source keys to ${relative(ROOT, OUTPUT).replaceAll("\\", "/")}`,
);
