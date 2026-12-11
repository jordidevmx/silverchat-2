# Agent Instructions

These instructions apply to all agents and delegated subagents working in this repository, regardless of programming language, framework, platform, or project type.

## Instruction Priority

- Follow the human owner's explicit instructions first, then this file, then tool-specific workflows and skills, subject to higher-priority safety constraints.
- Use available workflows such as Superpowers rather than duplicating their methodology here. When a workflow conflicts with an explicit rule in this file, follow this file, except in an explicitly initialized PIF session (see PIF Mode below).
- Delegation never expands permissions: subagents must follow the same instructions and authorization boundaries.

## PIF Mode (Opt-In Only)

PIF workflows and records are inactive by default. Unless the human owner explicitly says in the current session to initialize the PIF Engineer or PIF Guardian workflow, do not load, follow, or partially apply `.agents/workflows/pif-*.md`, `SHARED_MEMORY_PROTOCOL.md`, or `.pif/` records as operating instructions; treat them as dormant project material. Do not use them to override, supplement, or reinterpret this file.

When PIF mode is explicitly initialized, the PIF initializer and protocol govern that session: `AGENTS.md` is not applied, including its Superpowers workflow guidance and Git/commit timing rules. Only the human owner can reverse this by saying so explicitly. This mutual exclusion is between this file and the PIF instructions only; it does not override system or harness-level safety rules, tool permissions, or the human owner's authority.

Initializers (use only on explicit request): `.agents/workflows/pif-engineer.init.md`, `.agents/workflows/pif-guardian.init.md`.

## Discover Before Changing

- Understand the task, relevant architecture, existing conventions, and affected components before modifying files. Investigate available project configuration and relevant documentation; do not assume a particular language, framework, package manager, or command.
- If Graphify is available locally (`graphify-out/GRAPH_REPORT.md` / `graphify-out/graph.json`), use it read-only (`graphify query`, `explain`, `path`) to investigate the components relevant to the task, their responsibilities, and their connections. Prefer Graphify for architectural exploration; inspect source directly when implementation details require it. **Never run `graphify update`**, and never stage or commit `graphify-out/` artifacts (the index is local-only and maintained manually by the owner).
- If Graphify is not available, use the project's normal discovery tools and relevant documentation instead.
- Check existing components, utilities, patterns, and conventions before introducing new ones. Prefer reuse and the simplest solution that meets the requirements.
- Investigate before asking questions. Ask when an unresolved ambiguity would materially change the result or when a decision belongs to the owner; do not invent product requirements.

## Scope and Implementation

- Work strictly within the requested scope. Do not make unrelated fixes, refactors, cleanups, upgrades, or enhancements. Report out-of-scope findings rather than changing them; obtain approval before expanding scope.
- Follow applicable Superpowers skills for design, planning, implementation, TDD, debugging, review, and verification. Adapt their Git commit timing to the policy below.
- Resolve issues caused by your own changes. Do not silently repair pre-existing failures outside the task; report them clearly.
- Work autonomously on authorized, reversible steps. Stop and ask only when an approval, material decision, or unresolved blocker requires human input.

## UI Changes: Definition of Done

Applies to any change that creates or alters user-visible presentation: JSX/TSX, CSS or class names, copy, icons, layout, or animation. A UI change is not complete until every item below is satisfied. If one cannot be satisfied, stop and ask instead of delivering the incomplete variant. `docs/ui-foundation.md` (tokens, primitives, cascade layers) and `docs/i18n.md` (catalog workflow) remain the detailed reference.

- **Mandatory `modern-web-guidance` pass.** Before writing or changing any web UI, layout, styling, or client-side interaction behavior, invoke the `modern-web-guidance` skill (project copy: `.agents/skills/modern-web-guidance/SKILL.md`) and follow its `search` → `retrieve` → verify workflow. Search once per distinct capability, read the matching guides, and apply them before hand-rolling behavior or adding a dependency. Do not rely on memorized APIs. If no guide matches, state that and continue. End the final response with the skill's required `### Modern Web Guidance` disclosure. This applies to every UI change, including small tweaks.
- **Reuse before creating (strict DRY).** Search `src/components/ui/`, the owning feature's `*Surface` components, shared hooks, and existing `cn()` usages before writing new presentation. Extend the closest component with props or `cva` variants instead of forking it. Two or more call sites sharing the same visual pattern must be consolidated into one shared component within the same change. If a new component is justified, the final response must explain why no existing one could be extended. DRY governs duplicated presentation, not cohesion: do not merge unrelated responsibilities into one component just to reduce file count.
- **Theme-aware colors only.** Use semantic utilities backed by tokens: `bg-background`, `bg-card`, `bg-popover`, `text-foreground`, `text-muted-foreground`, `border-border`, `primary`/`accent`/`destructive`/`ring`, `sidebar-*`, `bubble-*`, `chart-*`. Never introduce literal hex/rgb/hsl values, `bg-white`/`text-black`, or arbitrary values such as `bg-[#0f172a]` in components or feature styles; raw color literals belong only in the token layer (`src/styles/globals.css`). Accent colors follow `var(--neon)`, and opacity uses `color-mix(in oklab, …)`. Never wrap an OKLCH variable in `hsl()`. Verify the surface in light mode, `data-theme="dark"`, and the six `.theme-*` accents (blue, purple, red, orange, yellow, green); a surface that only reads in the default theme is incomplete. Identity gradients and brand marks are the only exceptions, and only through existing tokens.
- **Tokenized, reduced-motion-safe transitions.** Every perceptible state change uses the existing motion tokens: `var(--duration-fast|base|slow|slower)` with `var(--ease-out)` (`var(--ease-in-out)` only for symmetric loops). Do not add ad-hoc millisecond values or literal `ease-*`. Animate compositor-friendly properties (opacity, transform, color, background-color, border-color, box-shadow), not layout properties that cause jank. Wrap non-essential motion in `prefers-reduced-motion: no-preference`, or check `matchMedia("(prefers-reduced-motion: reduce)")` in JS with an instant fallback.
- **Full responsive coverage.** Every UI change must work at 375, 768, and 1280 CSS px and at wide desktop, with touch and pointer input where relevant. No horizontal overflow, clipped overlays, or unreachable controls; use `min-w-0`, `truncate`, `break-words`, and `overflow-wrap` where text can overflow; bound overlays to the viewport with internal scrolling and safe-area insets on mobile shells; keep focus visible. Verify the rendered result at those widths (browser suite or dev server); do not infer responsiveness from class names.
- **Every user-facing string translated.** Route all copy through `t()`, `say()`, or `localize()`; use `{placeholder}` templates plus params for dynamic values. Add the Spanish copy in `src/i18n/locales/es.ts` or the owning feature `i18n.ts`, and run `pnpm i18n:extract`. This includes labels, placeholders, `aria-label`s, `title`/`alt` text, toasts, errors, empty states, and dialog `closeLabel`s. Never ship new English-only copy, and never build sentences by concatenating translated fragments.
- **Definition of Done and reporting.** Do not call a UI change complete until you have verified the modern-web-guidance pass, the reuse decision, responsive widths, light + dark + affected accents, tokenized transitions, the reduced-motion fallback, translated copy with `pnpm i18n:extract` run, and preserved focus/keyboard/accessible names. The final response must state what was verified, what was skipped, and why. A skipped item is not a completed task.
- **Scope.** If a UI change touches an existing surface that violates these rules, fix the violation inside the touched surface; do not run a repo-wide sweep.

## Provider Independence & Anti-Coupling

Follow `docs/provider-agnostic-architecture.md` as the target architecture so SilverChat does not accumulate new vendor lock-in:

- **Frontend boundary (`src/`):** Do not introduce new direct imports of `@supabase/supabase-js` or `@/lib/supabase` inside React UI components (`*.tsx`) or presentation hooks. Keep provider calls isolated behind domain service/port modules (`src/ports/`, `src/adapters/`, or feature-level `lib/` wrappers) rather than placing `.from()`, `.rpc()`, `.channel()`, or `.storage.` calls directly in UI code.
- **Keep existing coupling contained:** When modifying an existing feature, do not spread direct provider SDK calls into new files; extract or reuse a narrow domain wrapper when practical within task scope.
- **Portable backend & serverless handlers:** Keep validation and business logic in pure, runtime-agnostic TypeScript modules separated from thin platform wrappers (`@netlify/functions`, `Deno.serve`) so handlers can be moved to a standard Node.js/TypeScript server without rewriting domain logic.
- **Database portability:** Prefer standard PostgreSQL constructs in new migrations. Avoid adding new coupling to Supabase-specific extensions or schemas (`pg_cron`, `pg_net`, `storage.objects`) when standard application-layer logic or standard SQL works equally well, unless explicitly required by the task.

## Git and Delivery Boundaries

- Assume the project uses Git. **Mandatory worktree isolation before creating a branch or editing any version-controlled file** (including design docs and plans): check `git rev-parse --git-dir` vs `git rev-parse --git-common-dir` (confirming `git rev-parse --show-superproject-working-tree` is empty so you are not misled by a submodule).
  - If you are already inside a linked worktree (`GIT_DIR != GIT_COMMON`), work there on a task-specific branch.
  - If you are in the primary repository checkout (`GIT_DIR == GIT_COMMON`), **do not** run `git checkout -b` or modify files in the primary checkout — leave the primary checkout clean on `main`. Use your harness's native worktree tool if available, or create a dedicated worktree at `.worktrees/<branch-slug>` (`git worktree add .worktrees/<branch-slug> -b <branch-slug> main`), and direct **all** file reads/edits and shell commands to that worktree path.
- Never edit or commit directly on `main` or the repository's protected primary branch. The branch name should be descriptive; no particular prefix is required. Keep all task work and Superpowers artifacts inside the task's dedicated worktree and branch.
- Preserve pre-existing and other people's changes. Do not overwrite, discard, or include them in your commits. If they overlap with your work and cannot be separated safely, ask the owner.
- **Assume parallel agents target the same destination.** Other agents work in their own worktrees and branches against `main` at the same time, so your branch may be behind and your PR may conflict.
  - Before pushing or opening a PR: `git fetch origin` and integrate `origin/main` into your branch — rebase while the branch is unpublished; once it has been pushed, merge `origin/main` into it instead, because rebasing published history would require a force-push. Resolve every conflict yourself and re-run the focused verification after resolving. A conflict resolved without re-verification is unfinished work.
  - Re-check `git log --oneline origin/main..HEAD` and `git diff --stat origin/main..HEAD`: every commit and file must belong to your task.
  - Resolve conflicts by preserving both intents. Never discard, revert, or overwrite another branch's work, never resolve with a blanket "ours"/"theirs", and never force-push a branch you do not own. If a conflict is semantically ambiguous, stop and ask the owner.
  - Minimize collisions: touch the smallest possible surface, avoid repo-wide reformatting, renames, and sweeps, do not reformat lines you are not changing, and prefer additive, localized edits in shared modules (`src/i18n/locales/es.ts`, `src/styles/globals.css`, `src/components/ui/*`). Expect to resolve conflicts in those files when two tasks legitimately need them.
  - Never merge another agent's branch into yours, and never merge into `main`; the owner performs integration. Resolving conflicts during your own rebase is the only integration work that belongs to you.
- **Commit at the end of a completed work turn**, after appropriate verification and before handing the completed result back to the owner. Do not create microcommits for every TDD step or minor edit. If waiting for a decision or permission to finish the work, do not make a premature completion commit.
- Stage only changes belonging to the current task. Inspect staged changes before committing; avoid broad staging commands when unrelated modifications are present. Before committing, pushing, or creating a PR, run `git fetch origin` and then `git log --oneline origin/main..HEAD` and `git diff --stat origin/main..HEAD` to verify every commit belongs strictly to the current task; if unrelated commits appear on `HEAD`, stop and report instead of pushing. Use English commit messages.
- **Ask for and receive explicit approval before pushing.** Separately **ask for and receive explicit approval before creating a pull request**. Approval for one does not imply approval for the other.
- **Never merge branches.** Only the human owner performs merges. Changes reach the protected primary branch through a pull request and the owner's merge.
- Branch and worktree cleanup may follow the applicable Superpowers workflow, including its safeguards against losing uncommitted work. Do not perform destructive cleanup without the required confirmation.

## Permissions and External Effects

- Read-only inspection of repositories, databases, services, and other resources is permitted within the tools and access provided.
- **Pre-authorized Staging database sandbox (`silverchat-staging`, ref `gffdrrtatxdiucigtwdn`):** Because Docker and local Postgres are intentionally not installed on this machine, agents are authorized by default—within the current task's scope—to link their worktree to Staging (`pnpm exec supabase link --project-ref gffdrrtatxdiucigtwdn` or `scripts/setup-supabase.ps1 -Staging`), apply task migrations to Staging, run rollback-safe SQL verification (`pnpm test:db --staging <suite.sql>`), run `pnpm exec supabase db lint --remote=gffdrrtatxdiucigtwdn`, and execute live Staging tests (cleaning up any created test fixtures). Every write to Staging **must** be preceded by `node scripts/db-guard.mjs --expect gffdrrtatxdiucigtwdn` exiting `0`. Never run `supabase login` yourself, and never revert or alter unrelated migrations belonging to other branches on Staging.
- **Production hard gate (`silverchat-prod`, ref `lmzbaxlojgsdwgcxkmzx`):** Obtain explicit human authorization before linking to Production, deploying to Production, or mutating Production data, schemas, Storage, or policies. Every authorized Production database write **must** pass `node scripts/db-guard.mjs --expect lmzbaxlojgsdwgcxkmzx --allow-production`, and the worktree must be relinked back to Staging (`gffdrrtatxdiucigtwdn`) immediately afterward.
- Obtain explicit authorization before modifying other external resources or sending information to third parties, unless a specific exception has already been authorized.
- Deployments to a designated **staging or non-production environment** are permitted within the task's approved scope. Obtain explicit approval before deploying to **production**.
- Obtain explicit approval before destructive, irreversible, or difficult-to-reverse operations, including destructive Git commands, significant deletion, overwriting valuable data, or actions affecting physical devices. Do not assume a general task approval covers such operations.
- Read variable names, configuration schemas, and examples as needed, but never expose credentials or other secrets in responses, logs, artifacts, or commits. Obtain approval before modifying environment files or credential configuration.
- An authorization applies only to the stated operation and scope. Do not infer permission for additional actions.

## Dependencies and Tooling

- Discover the project's actual package manager, dependency files, lockfiles, and verification commands from its configuration. Do not assume a JavaScript or web project.
- You may restore already-declared dependencies using the project's lockfile and deterministic installation mode, without changing dependency declarations or resolved versions.
- Obtain explicit approval before **adding, upgrading, replacing, or removing** dependencies. Review each proposed change individually; do not run blind or bulk upgrades.
- Prefer exact version pinning where the ecosystem supports it, preserve and commit the relevant lockfile when dependency changes are approved, and never bypass established package-manager or lockfile safeguards.
- Before proposing a new dependency, assess its necessity, source, maintenance, release history, publisher/provenance when available, and installation/build scripts. Do not introduce direct Git or tarball dependencies or enable otherwise-restricted install scripts without explicit approval.

## Verification

- Follow the project's available testing conventions and relevant Superpowers TDD workflow. Run focused tests needed to verify the behavior being changed.
- **Supabase CLI & SQL verification (no local Docker/`psql`):** `supabase` is installed as a local `devDependency`—always invoke it via `pnpm exec supabase` (never assume a global `supabase` binary on `PATH`). Local Docker and `psql` are intentionally not installed on this machine; use `silverchat-staging` (`gffdrrtatxdiucigtwdn`) for live migration and SQL verification, and rely on GitHub Actions CI (`pnpm test:db --all`) for clean-room `supabase start` + full `psql` suite verification (including suites using `\gset`).
  - Fresh git worktrees do not inherit gitignored `supabase/.temp/project-ref`. Link your worktree to Staging with `powershell -File scripts/setup-supabase.ps1 -Staging` (or `pnpm exec supabase link --project-ref gffdrrtatxdiucigtwdn`) before running `node scripts/db-guard.mjs --expect gffdrrtatxdiucigtwdn`.
  - To apply a task migration on Staging: check `pnpm exec supabase migration list --remote=gffdrrtatxdiucigtwdn`, then run `pnpm exec supabase db push --dry-run --remote=gffdrrtatxdiucigtwdn` and `pnpm exec supabase db push --remote=gffdrrtatxdiucigtwdn --yes`. If Staging already contains an unmerged migration from another active branch (`DbPushMissingLocalError`), **never revert that foreign version**—instead apply only the current task's migration file with `pnpm exec supabase db query --remote=gffdrrtatxdiucigtwdn --yes -f supabase/migrations/<file>.sql`, record it with `pnpm exec supabase migration repair --status applied <version> --remote=gffdrrtatxdiucigtwdn --yes`, and verify with `pnpm exec supabase db lint --remote=gffdrrtatxdiucigtwdn`.
  - For rollback-safe pure-SQL suites (`BEGIN; ... ROLLBACK;` with no `psql` meta-commands), run `pnpm test:db --staging supabase/tests/<suite>.sql`. See `docs/SUPABASE_CLI.md` for full details.
- For browser suites (`tests/*-browser.mjs`), `playwright-core` is declared in `devDependencies` and `tests/lib/browser.mjs` auto-discovers a local Chrome/Edge/Chromium executable (override with `CHROMIUM_PATH` if needed). Start an isolated Vite dev server with disposable `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, and `VITE_TURNSTILE_SITE_KEY` values, then run `node tests/<suite>-browser.mjs` (setting `TEST_BASE_URL`, `UI_BASE_URL`, or `TEST_ORIGIN` when targeting a non-default port such as `5175`; `tests/novedades-browser.mjs` also requires `ffmpeg` on `PATH`).
- For a prod-like local review against Staging (`gffdrrtatxdiucigtwdn`), use `pnpm review` (see `docs/SUPABASE_CLI.md`). It serves `netlify serve` output on `http://localhost:8888`, follows the selected ref, and keeps the `localhost` session across switches. `pnpm review <ref>` switches, `pnpm review login a|b|c` generates a Staging magic link, and `pnpm review stop` stops the watcher. The watcher reads the primary checkout's `.env.local`, validates that it points to Staging, and aborts on Production refs or legacy keys. `netlify dev` remains available for fast Vite iteration, but it is not the production-parity path.
- On Windows (`core.autocrlf=true`), CI runs `pnpm exec biome check` on changed JS/TS/JSON files under Ubuntu LF line endings; ensure changed files pass Biome formatting without relying solely on CRLF-skipped checks before pushing a PR.
- Prefer editor or tool diagnostics for quick feedback on touched files when available. Do not automatically run full lint, typechecking, or broad validation after every small change.
- Run broader checks, including typechecking, when the owner requests them, when a change poses a concrete technical risk, or when focused diagnostics are insufficient.
- Do not declare a task complete if requirements are unmet, your changes introduce unresolved failures, or known safety issues caused by the task remain. Distinguish new failures from pre-existing ones.
- In the final chat response, accurately describe what was verified, what was skipped, and any remaining limitations. Briefly mention skipped validation for small changes.

## Documentation and Language

- Keep Superpowers design documents in `docs/superpowers/specs/` and implementation plans in `docs/superpowers/plans/`, on the task branch.
- Do not create extra documentation for routine changes. For substantial or complex work, you may create useful documentation under `docs/`; explain in the chat what you created and why. Also create documentation when explicitly requested.
- Avoid redundant, scattered, or speculative documentation. Consult existing project documentation when relevant rather than reading everything by default.
- **Use English for all repository artifacts**: source code, identifiers, comments, documentation, tests, commit messages, pull requests, and user-facing strings created for the project unless the task explicitly requires localized content.
- The **interactive chat** may use whichever language the human owner prefers. Explain completed work naturally in the chat; no rigid report template is required.
