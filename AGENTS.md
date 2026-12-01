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
- **Commit at the end of a completed work turn**, after appropriate verification and before handing the completed result back to the owner. Do not create microcommits for every TDD step or minor edit. If waiting for a decision or permission to finish the work, do not make a premature completion commit.
- Stage only changes belonging to the current task. Inspect staged changes before committing; avoid broad staging commands when unrelated modifications are present. Before committing, pushing, or creating a PR, run `git log --oneline main..HEAD` and `git diff --stat main..HEAD` to verify every commit belongs strictly to the current task; if unrelated commits appear on `HEAD`, stop and report instead of pushing. Use English commit messages.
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
- For live Staging verification (`gffdrrtatxdiucigtwdn`), run `netlify dev --offline` on `http://localhost:8891` with the `/api/auth/*` functions active, setting `SITE_URL=http://localhost:8891` and `ALLOWED_ORIGINS=http://localhost:8891,http://127.0.0.1:8891` (use a dedicated Vite `--target-port` if `5173` is already in use). Because the primary checkout's `.env.local` has previously pointed to Production (`lmzbaxlojgsdwgcxkmzx`), always verify the target before using any local environment file and confirm that the served app points to Staging (`gffdrrtatxdiucigtwdn`). For multi-account tests, use `test-a+silverchat@example.com` (normal window), `test-b+silverchat@example.com` (incognito window), and `test-c+silverchat@example.com` (separate browser or profile for busy/third-party checks): generate a Staging magic link for each account via `admin.auth.admin.generateLink({ type: "magiclink", email })` and construct the single-use callback `http://localhost:8891/api/auth/callback?token_hash=<hashed_token>&type=magiclink` (do not pre-fetch the callback URL, as doing so consumes the one-time token).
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
