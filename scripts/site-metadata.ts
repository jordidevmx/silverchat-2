/**
 * Single source of truth for the public site metadata.
 *
 * Every consumer of the production origin reads it from here:
 *   - scripts/vite-plugin-seo.ts -> injects the head tags at build time,
 *     prerenders the public routes and writes robots.txt.
 *
 * The origin is baked into build output on purpose: social scrapers need
 * absolute URLs, and they never run the Netlify Functions environment where
 * SITE_URL lives. When the production domain changes, edit ORIGIN here and
 * rebuild — nothing else has to change.
 *
 * The site is intentionally not indexed: every generated page carries a
 * noindex directive and robots.txt opts AI crawlers out. Search engines are
 * still allowed to fetch the pages so they can read the noindex signal and
 * remove existing results.
 */
export const ORIGIN = "https://silverchat.online";

export const SITE_NAME = "SilverChat";

export const SITE_TAGLINE = "Privacy-first messaging";

/**
 * Landing description, shared by the social card and the head block.
 * Social previews trim it at ~158 characters on desktop (~3 mobile lines),
 * so it must stay well below that.
 */
export const SITE_DESCRIPTION =
  "Privacy-first messaging for the conversations that matter. Real-time chats, stories, communities, and voice & video calls.";

/** Directives published in both the HTML meta tag and the HTTP header. */
export const NOINDEX_DIRECTIVES = "noindex, nofollow, noarchive, nosnippet, noimageindex";

/**
 * AI training, search and agent crawlers that must stay out. robots.txt is
 * advisory, but the named crawlers honour it; the account boundary is the
 * Turnstile-protected auth flow plus RLS.
 */
export const AI_CRAWLERS = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "ClaudeBot",
  "Claude-User",
  "anthropic-ai",
  "PerplexityBot",
  "Perplexity-User",
  "Google-Extended",
  "CCBot",
  "Bytespider",
  "Amazonbot",
  "Applebot-Extended",
  "Meta-ExternalAgent",
  "Meta-ExternalFetcher",
  "cohere-ai",
  "Diffbot",
  "DeepSeekBot",
  "GrokBot",
  "MistralAI-Crawler",
  "Omgilibot",
  "Timpibot",
  "ImagesiftBot",
] as const;

export type PublicRoute = {
  /** Route path, always starting with a slash. */
  path: string;
  /** <title> and og:title for the route. */
  title: string;
  /** <meta name="description"> and og:description for the route. */
  description: string;
};

/**
 * The routes that are public and reachable without a session.
 *
 * Everything else in the app (chats, channels, communities, settings, profiles)
 * requires authentication. These routes are still prerendered so each one has
 * its own title and social card, but they all carry noindex.
 *
 * Declared as a const tuple so PUBLIC_ROUTES[0] is known to be the root route
 * under noUncheckedIndexedAccess.
 */
export const PUBLIC_ROUTES = [
  {
    path: "/",
    title: `${SITE_NAME} — ${SITE_TAGLINE}`,
    description: SITE_DESCRIPTION,
  },
  {
    path: "/auth/login",
    title: `Log in — ${SITE_NAME}`,
    description:
      "Sign in to SilverChat with your email. No password needed — we send you a secure magic link.",
  },
  {
    path: "/auth/signup",
    title: `Create your account — ${SITE_NAME}`,
    description:
      "Create your SilverChat account with your email. Privacy-first messaging for the conversations that matter.",
  },
] as const satisfies readonly PublicRoute[];

export const OG_IMAGE_PATH = "/og-image.png";

/** Absolute URL of the social card. */
export const OG_IMAGE_URL = `${ORIGIN}${OG_IMAGE_PATH}`;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Absolute URL of a route. */
export function routeUrl(path: string): string {
  return path === "/" ? `${ORIGIN}/` : `${ORIGIN}${path}`;
}

/**
 * The head block for a route: title, description, the noindex directive, the
 * Open Graph card and the Twitter card.
 *
 * Everything here depends on the route or on the origin, so it is generated
 * rather than written by hand. The markers delimit the block so the build can
 * replace it when prerendering another route.
 */
export function renderSeoBlock(route: PublicRoute): string {
  const url = routeUrl(route.path);
  const title = escapeHtml(route.title);
  const description = escapeHtml(route.description);

  return `    <title>${title}</title>
    <meta name="description" content="${description}" />
    <meta name="robots" content="${NOINDEX_DIRECTIVES}" />

    <!-- Open Graph (Facebook, LinkedIn, WhatsApp, Telegram) -->
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="${escapeHtml(SITE_NAME)}" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:url" content="${url}" />
    <meta property="og:image" content="${OG_IMAGE_URL}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:type" content="image/png" />
    <meta
      property="og:image:alt"
      content="The SilverChat logo: a silver S on an electric-blue circle, next to the SilverChat wordmark."
    />
    <meta property="og:locale" content="en_US" />

    <!-- Twitter Card -->
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:url" content="${url}" />
    <meta name="twitter:title" content="${title}" />
    <meta name="twitter:description" content="${description}" />
    <meta name="twitter:image" content="${OG_IMAGE_URL}" />
    <meta
      name="twitter:image:alt"
      content="The SilverChat logo and wordmark on a silver and electric-blue background."
    />`;
}

/**
 * robots.txt content: search engines may fetch the pages to read the noindex
 * signal, while AI crawlers and web archivers are opted out. No sitemap is
 * advertised because the site must stay out of search results.
 */
export function renderRobotsTxt(): string {
  const lines = [
    "# https://www.robotstxt.org/robotstxt.html",
    "#",
    "# SilverChat is a private application. Search engines may fetch the public",
    "# pages so they can read the noindex header and remove existing results.",
    "# AI crawlers and web archivers are opted out.",
    "",
    "User-agent: *",
    "Allow: /",
    "",
    "# AI crawlers opt-out",
  ];
  for (const crawler of AI_CRAWLERS) {
    lines.push(`User-agent: ${crawler}`, "Disallow: /", "");
  }
  lines.push("# Web archive opt-out", "User-agent: ia_archiver", "Disallow: /", "");
  return lines.join("\n");
}
