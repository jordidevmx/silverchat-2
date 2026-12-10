import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const root = resolve(import.meta.dirname, "..");
const netlify = readFileSync(resolve(root, "netlify.toml"), "utf8");
const notFound = readFileSync(resolve(root, "public/404.html"), "utf8");

test("the retired sitemap URLs return 404 before the SPA fallback", () => {
  const fallback = netlify.indexOf('from = "/*"');
  assert.ok(fallback > -1, "missing SPA fallback");
  for (const path of ["/sitemap.xml", "/sitemap_index.xml"]) {
    const start = netlify.indexOf(`from = "${path}"`);
    assert.ok(start > -1, `missing redirect for ${path}`);
    assert.ok(start < fallback, `${path} must be matched before the SPA fallback`);
    const rule = netlify.slice(start, start + 160);
    assert.ok(rule.includes('to = "/404.html"'), `${path} must serve the 404 page`);
    assert.match(rule, /status = 404/);
    assert.match(rule, /force = true/);
  }
});

test("the global Netlify header keeps every response non-indexable", () => {
  const block = netlify.match(
    /\[\[headers\]\]\s+for = "\/\*"\s+\[headers\.values\]([\s\S]*?)(?=\n\[\[headers\]\]|\s*$)/,
  );
  assert.ok(block, "missing the global /* headers block");
  const values = block[1];
  assert.ok(values, "missing the global header values");
  assert.match(values, /X-Robots-Tag = "noindex, nofollow, noarchive, nosnippet, noimageindex"/);
});

test("the 404 page is non-indexable", () => {
  assert.match(
    notFound,
    /<meta name="robots" content="noindex, nofollow, noarchive, nosnippet, noimageindex" \/>/,
  );
});
