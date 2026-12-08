import assert from "node:assert/strict";
import test from "node:test";
import {
  AI_CRAWLERS,
  NOINDEX_DIRECTIVES,
  OG_IMAGE_URL,
  ORIGIN,
  PUBLIC_ROUTES,
  renderRobotsTxt,
  renderSeoBlock,
  routeUrl,
} from "../scripts/site-metadata.ts";

test("the canonical origin is the production domain", () => {
  assert.equal(ORIGIN, "https://silverchat.online");
});

test("every public route has a unique title and description", () => {
  const titles = new Set(PUBLIC_ROUTES.map((route) => route.title));
  const descriptions = new Set(PUBLIC_ROUTES.map((route) => route.description));
  assert.equal(titles.size, PUBLIC_ROUTES.length);
  assert.equal(descriptions.size, PUBLIC_ROUTES.length);
});

test("every description fits the social preview limits", () => {
  // Social preview tools trim the description at ~158 characters on desktop
  // and after 3 lines on mobile.
  for (const route of PUBLIC_ROUTES) {
    assert.ok(
      route.description.length <= 158,
      `"${route.title}" description is ${route.description.length} characters; keep it <= 158`,
    );
  }
});

test("every public route is reachable without a session", () => {
  const paths = PUBLIC_ROUTES.map((route) => route.path);
  assert.deepEqual(paths, ["/", "/auth/login", "/auth/signup"]);
});

test("the route URL is absolute and unique", () => {
  const urls = PUBLIC_ROUTES.map((route) => routeUrl(route.path));
  assert.equal(new Set(urls).size, PUBLIC_ROUTES.length);
  for (const url of urls) {
    assert.ok(url.startsWith(ORIGIN), `${url} must be absolute`);
  }
  assert.equal(routeUrl("/"), `${ORIGIN}/`);
  assert.equal(routeUrl("/auth/login"), `${ORIGIN}/auth/login`);
});

test("the head block tells crawlers not to index while keeping the social card", () => {
  const block = renderSeoBlock(PUBLIC_ROUTES[0]);
  assert.match(block, /<title>SilverChat — Privacy-first messaging<\/title>/);
  assert.match(block, /<meta name="description" content="[^"]+"/);
  assert.match(block, new RegExp(`<meta name="robots" content="${NOINDEX_DIRECTIVES}" />`));
  assert.equal(block.includes('rel="canonical"'), false);
  assert.equal(block.includes("application/ld+json"), false);
  assert.match(block, /<meta property="og:type" content="website" \/>/);
  assert.match(block, /<meta property="og:site_name" content="SilverChat" \/>/);
  assert.match(block, new RegExp(`<meta property="og:image" content="${OG_IMAGE_URL}" \\/>`));
  assert.match(block, /<meta name="twitter:card" content="summary_large_image" \/>/);
  assert.match(block, new RegExp(`<meta name="twitter:url" content="${ORIGIN}/" />`));
  assert.match(block, /<meta property="og:image:width" content="1200" \/>/);
  assert.match(block, /<meta property="og:image:height" content="630" \/>/);
});

test("the noindex directive covers indexing, snippets and archives", () => {
  for (const directive of ["noindex", "nofollow", "noarchive", "nosnippet", "noimageindex"])
    assert.ok(NOINDEX_DIRECTIVES.includes(directive), `missing ${directive}`);
});

test("robots.txt opts AI crawlers out without blocking search engines", () => {
  const robots = renderRobotsTxt();
  assert.match(robots, /^User-agent: \*$/m);
  assert.match(robots, /^Allow: \/$/m);
  for (const crawler of AI_CRAWLERS) {
    assert.ok(
      robots.includes(`User-agent: ${crawler}\nDisallow: /`),
      `missing Disallow: / for ${crawler}`,
    );
  }
  assert.ok(robots.includes("User-agent: ia_archiver\nDisallow: /"));
  assert.equal(robots.includes("Sitemap:"), false);
  assert.equal(robots.includes("sitemap.xml"), false);
});
