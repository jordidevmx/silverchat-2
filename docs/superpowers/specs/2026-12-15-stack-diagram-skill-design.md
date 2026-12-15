# stack-diagram skill and SilverChat stack diagram

Date: 2026-12-15

## Intent

The owner wants the `stack-diagram` agent skill
(<https://github.com/caru-ini/stack-diagram>) installed in this repository so it
can be used for future architecture diagrams, and wants the first use to be a
diagram of how SilverChat is actually assembled today.

## Goals

- Install the skill under `.agents/skills/stack-diagram/`, pinned to a specific
  upstream commit, and record it in `skills-lock.json` the same way the existing
  GitHub-sourced skill (`modern-web-guidance`) is recorded.
- Produce one architecture diagram of the SilverChat stack, labelled in English,
  delivered as a self-contained HTML file plus light and dark PNG renders in
  `docs/`.

## Non-goals

- No changes to `src/`, the Netlify functions, the Supabase functions, or the
  database.
- No new pnpm/npm dependencies, no lockfile changes.
- No publishing to the skill's public gallery (`stacks.caru.moe`).
- No restyling of the skill's template; the diagram uses its tokens as shipped.
- No README or docs prose beyond the two Superpowers artifacts of this task.

## Constraints

- `AGENTS.md` requires worktree isolation and a task branch; the owner performs
  integration.
- Logos are not redistributed with the skill. The icon directory and the
  intermediate build inputs stay in `.tmp/` (git-ignored); only the finished
  deliverables are committed.
- Python 3.15 is available. Python Playwright is **not** installed. The repo
  already declares `playwright-core` and discovers the system Chrome, so the PNG
  render reuses that instead of installing Playwright.
- Repository artifacts are written in English.
- The skill's `fetch_icons.py` downloads logos from svgl, devicon,
  gilbarbara/logos and vendor repositories; this network use was approved by the
  owner as part of this task.

## Approaches considered

**Installation**

1. `npx skills add caru-ini/stack-diagram` — the documented path, but it pulls a
   CLI that is not part of the project's toolchain and writes through its own
   resolver. Rejected: extra tooling and less control over the pin.
2. Clone at a pinned commit and copy `skills/stack-diagram/` in, then write the
   `skills-lock.json` entry by hand (chosen). Matches the existing lock format,
   adds no tooling, and makes the pin explicit.
3. Clone into `.tmp/` only and discard — rejected by the owner: the skill should
   stay available to the repository.

**PNG rendering**

1. `pip install playwright` + `python -m playwright install chromium` (~130 MB,
   a new machine-level tool). Rejected as the default: unnecessary weight when
   the repo already ships a Chromium driver.
2. A small throwaway Node script using the repo's `playwright-core` and the
   system Chrome (chosen). Same rendering engine family, zero new dependencies.
   If the result is visibly wrong, fall back to (1) with owner approval.

## Decisions

- Install path: `.agents/skills/stack-diagram/` (project convention; the
  directory is versioned and already holds 15 skills).
- Deliverables: `docs/stack-diagram.html`, `docs/stack-diagram.png`,
  `docs/stack-diagram-dark.png`.
- Diagram labels, roles and legend in English.
- Scratch space: `.tmp/stack-diagram/` for the upstream clone, the icon
  directory and the draft HTML.

## Diagram content sketch

Groups:

- **Browser** — React 19 SPA, service worker (Workbox), IndexedDB cache/outbox.
- **Netlify** — static CDN, Functions (`auth-*`, `cleanup-deleted-accounts`).
- **Supabase** — Postgres with RLS, Auth, private Storage, Realtime, Edge
  Functions (`livekit-token`, `send-push`, `sign-channel-media`).
- **External services** — LiveKit Cloud, Resend, Web Push (VAPID), Cloudflare
  Turnstile.
- **Tooling** — pnpm, Biome, node:test + Playwright, GitHub Actions.

Edges:

- Accent, primary: user → Netlify CDN → SPA → Supabase.
- Solid, secondary: Netlify Functions → Supabase; SPA → Edge Functions; Auth
  email hook → Resend; SPA → LiveKit; Edge Functions → Web Push.
- Dashed, deploy/CI: GitHub Actions → Netlify, GitHub Actions → Supabase.

## What is left to the builder

- Exact coordinates, icon choices and edge routing, within the sketch above.
- If the self-contained HTML is very large (over ~1 MB), report the size rather
  than silently dropping the HTML from `docs/`.
