import assert from "node:assert/strict";
import test from "node:test";
import { NOINDEX_DIRECTIVES, ORIGIN, PUBLIC_ROUTES } from "../scripts/site-metadata.ts";
import { applyRouteHead } from "../scripts/vite-plugin-seo.ts";

const document = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <!-- seo:start -->
    <!-- seo:end -->
    <link rel="icon" href="/favicon.svg" />
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/app/main.tsx"></script>
  </body>
</html>
`;

test("the route head replaces the sentinel block and nothing else", () => {
  const result = applyRouteHead(document, PUBLIC_ROUTES[0]);
  assert.match(result, /<title>SilverChat — Privacy-first messaging<\/title>/);
  assert.match(result, new RegExp(`<meta name="robots" content="${NOINDEX_DIRECTIVES}" />`));
  // Everything outside the sentinels survives untouched.
  assert.match(result, /<meta charset="UTF-8" \/>/);
  assert.match(result, /<link rel="icon" href="\/favicon\.svg" \/>/);
  assert.match(result, /<script type="module" src="\/src\/app\/main\.tsx"><\/script>/);
  assert.equal(result.match(/<!-- seo:start -->/g)?.length, 1);
  assert.equal(result.match(/<!-- seo:end -->/g)?.length, 1);
});

test("each prerendered route gets its own title and social URL without a canonical", () => {
  const titles = new Set<string>();
  const socialUrls = new Set<string>();

  for (const route of PUBLIC_ROUTES) {
    const result = applyRouteHead(document, route);
    const title = result.match(/<title>([^<]+)<\/title>/)?.[1];
    const ogUrl = result.match(/<meta property="og:url" content="([^"]+)" \/>/)?.[1];

    assert.equal(title, route.title);
    assert.equal(ogUrl, `${ORIGIN}${route.path === "/" ? "/" : route.path}`);
    assert.equal(result.includes('rel="canonical"'), false);
    assert.equal(result.includes("application/ld+json"), false);
    titles.add(title ?? "");
    socialUrls.add(ogUrl ?? "");
  }

  assert.equal(titles.size, PUBLIC_ROUTES.length);
  assert.equal(socialUrls.size, PUBLIC_ROUTES.length);
});

test("a document without the sentinels is rejected instead of silently mangled", () => {
  assert.throws(
    () => applyRouteHead("<html><head></head></html>", PUBLIC_ROUTES[0]),
    /SEO sentinels missing/,
  );
});
