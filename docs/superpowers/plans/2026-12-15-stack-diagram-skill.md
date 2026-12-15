# stack-diagram skill and stack diagram — implementation plan

Spec: `docs/superpowers/specs/2026-12-15-stack-diagram-skill-design.md`

## Global Constraints

- Follow `AGENTS.md`: worktree isolation, no new dependencies, no database
  changes, English repository artifacts, one commit at the end of the work turn.
- Do not modify `src/`, `netlify/`, `supabase/`, or any application file.
- Logos and build scratch stay in `.tmp/stack-diagram/` (git-ignored). Only the
  finished deliverables are committed.
- The skill's Python scripts are third-party code executed locally; network use
  for icons was approved in the spec.
- This task ships no executable application code, so there is no RED→GREEN unit
  test to write. Each task's verification is the `Expected:` line of its steps:
  the JSON check, the build script's own failure modes, and a visual inspection
  of the rendered PNG (the render is read back and reviewed before delivery).

## Task 1: Install the skill and record it in the lockfile

**Files:** new `.agents/skills/stack-diagram/**`, `skills-lock.json`

**Steps**

1. Compute `sha256` of `.agents/skills/modern-web-guidance/SKILL.md` and compare
   it with that skill's `computedHash` in `skills-lock.json`.
   Expected: the values match, confirming the lock stores the SKILL.md digest.
   If they differ, determine the real convention before writing the entry.
2. Clone `https://github.com/caru-ini/stack-diagram` into `.tmp/stack-diagram/src`
   and resolve `HEAD` to a full commit SHA.
   Expected: clone succeeds and `git rev-parse HEAD` prints a 40-char SHA.
3. Copy `skills/stack-diagram/` from the clone into
   `.agents/skills/stack-diagram/`, without any nested `.git`.
   Expected: `SKILL.md`, `scripts/`, `references/`, `assets/` present; no `.git`.
4. Add a `stack-diagram` entry to `skills-lock.json` mirroring the existing
   GitHub-sourced entry: `source`, `commit`, `sourceType: "github"`,
   `skillPath: "skills/stack-diagram/SKILL.md"`, `computedHash`, `installMode: "copy"`.
   Expected: `node -e "JSON.parse(require('fs').readFileSync('skills-lock.json','utf8'))"`
   exits 0 and the new entry sits alongside `modern-web-guidance`.
5. Confirm the installed copy carries valid frontmatter.
   Expected: `SKILL.md` starts with `---`, `name: stack-diagram`, and a
   `description:` line.

## Task 2: Build the diagram

**Files:** `.tmp/stack-diagram/**` only (nothing committed in this task)

**Steps**

1. Read the skill's `references/geometry.md`, `assets/template.html` and
   `scripts/build.py` usage.
   Expected: coordinate system, node/group markup and the `%%ICON_x%%` /
   `%%FONT_x%%` token contract are understood before writing markup.
2. Run `fetch_icons.py` into `.tmp/stack-diagram/icons` for the node set from
   the spec sketch (React, Vite, TanStack, Tailwind, Supabase, Postgres, Netlify,
   LiveKit, Resend, Cloudflare, GitHub Actions, Biome, pnpm, plus generic
   user/service-worker/IndexedDB glyphs).
   Expected: `manifest.json` written; every entry resolves (no `FAIL`), and any
   miss is fixed with an explicit `name=URL` before continuing.
3. Write the draft HTML from the template with the spec's groups, nodes and
   edges, then run `build.py`.
   Expected: build exits 0 and reports no unresolved `%%...%%` tokens.
4. Render both themes with a Node script that uses the repo's `playwright-core`
   and the system Chrome.
   Expected: `out.png` and `out-dark.png` are written and non-empty.
5. Open the renders and inspect them against the skill's checklist: no arrow
   crossing label text, no arrowhead inside text, every icon visible in both
   themes, group labels clear of nodes, nothing clipped at the canvas edge.
   Expected: clean. Otherwise adjust coordinates and repeat from step 3.

## Task 3: Deliver, verify and commit

**Files:** new `docs/stack-diagram.html`, `docs/stack-diagram.png`,
`docs/stack-diagram-dark.png`

**Steps**

1. Copy the built HTML and both PNGs into `docs/` and record their sizes.
   Expected: three files present; report the HTML size in the final message.
2. Run `pnpm exec biome check skills-lock.json`.
   Expected: pass (formatting and parse). Use the primary checkout's Biome
   binary if this worktree has no `node_modules`.
3. Run `git status --porcelain` and `git diff --stat`.
   Expected: only `.agents/skills/stack-diagram/**`, `skills-lock.json`, the
   three `docs/stack-diagram*` files, and the two Superpowers artifacts.
4. Commit every task file in one commit with an English message.
   Expected: `git log --oneline -1` shows the new commit; `git status` is clean.
