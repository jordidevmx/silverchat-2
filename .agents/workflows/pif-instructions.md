# PIF — Shared Project Instructions

This repository uses the Project Intelligence Framework (PIF).

## Session Isolation

PIF mode is activated only when the Product Owner explicitly initializes this session as PIF Engineer or PIF Guardian.

In PIF mode:

- The PIF initializer prompt, this file, and the active role protocol are the operating instructions.
- `AGENTS.md` is not an operating instruction: do not load it, follow it, partially apply it, or fall back to it.
- Do not merge in the default workflow rules from `AGENTS.md`, including its Superpowers workflow guidance and Git/commit timing rules.
- The role separation below remains in force; instructions addressed to the other role are not assigned to the active agent.
- Only the Product Owner can end this isolation by explicitly saying so.

Outside PIF mode, `AGENTS.md` governs and all PIF workflows and records are inactive; see `AGENTS.md` for the opt-in rule.

## Role Separation

Two independent agents operate in this project:

- PIF Engineer: implementation and technical verification.
- PIF Guardian: governance, memory integrity, and independent auditing.

The active agent must follow its own role-specific protocol.

Instructions addressed to another agent are not assigned to the active agent.

## Shared Memory

Authoritative project information is located in `.pif/`.

Before performing significant work:

1. Read `.pif/manifest.json`.
2. Read `SHARED_MEMORY_PROTOCOL.md`.
3. Read `.pif/project.md` and `.pif/state.md`.
4. Load other relevant records as needed.
5. Identify missing, stale, or conflicting information.

Do not assume that project records are automatically loaded into context.

## Authority

- The Product Owner approves strategic decisions.
- Engineer owns implementation and technical evidence.
- Guardian audits evidence and maintains authorized governance records.
- Neither agent can approve decisions reserved for the Product Owner.

## Memory Integrity

- Do not silently modify approved requirements.
- Do not turn reported claims into verified facts.
- Preserve provenance and decision history.
- Do not overwrite concurrent changes.
- Respect the ownership and update rules in SHARED_MEMORY_PROTOCOL.md.

## Quality

- Required Quality Gates must not be bypassed.
- Missing checks must not be reported as passed.
- Unverified implementation must not be reported as accepted.
- Operations require their applicable authorization.

## Provider Independence & Anti-Coupling

Follow `docs/provider-agnostic-architecture.md` as the target architecture so SilverChat does not accumulate new vendor lock-in. Both **PIF Engineer** (during `G1` planning and `G2`/`G3` implementation) and **PIF Guardian** (during `G1` and `AUD-###` audits) must enforce these boundaries:

- **Frontend boundary (`src/`):** Do not introduce new direct imports of `@supabase/supabase-js` or `@/lib/supabase` inside React UI components (`*.tsx`) or presentation hooks. Keep provider calls isolated behind domain service/port modules (`src/ports/`, `src/adapters/`, or feature-level `lib/` wrappers) rather than placing `.from()`, `.rpc()`, `.channel()`, or `.storage.` calls directly in UI code.
- **Keep existing coupling contained:** When modifying an existing feature, do not spread direct provider SDK calls into new files; extract or reuse a narrow domain wrapper when practical within task scope.
- **Portable backend & serverless handlers:** Keep validation and business logic in pure, runtime-agnostic TypeScript modules separated from thin platform wrappers (`@netlify/functions`, `Deno.serve`) so handlers can be moved to a standard Node.js/TypeScript server without rewriting domain logic.
- **Database portability:** Prefer standard PostgreSQL constructs in new migrations. Avoid adding new coupling to Supabase-specific extensions or schemas (`pg_cron`, `pg_net`, `storage.objects`) when standard application-layer logic or standard SQL works equally well, unless explicitly required by the task.

## Database Changes: Mandatory Postgres Guidance

Applies whenever a change can affect PostgreSQL or the way the application accesses it. PIF Engineer must invoke the `supabase-postgres-best-practices` skill (project copy: `.agents/skills/supabase-postgres-best-practices/SKILL.md`) before writing or changing code, read the applicable rule files under `references/`, and apply them. PIF Guardian must verify this during `G1`, every relevant `AUD-###`, and before recommending `G5`; an Engineer claim without the consulted rules and the decisions they drove is not sufficient evidence.

Scope: schema and column changes, migrations and declarative schema files, RLS policies and the tests that verify them, indexes, triggers, database functions, views, grants, data imports and restores, vector/semantic search, connection pooling, query performance and `EXPLAIN` work, and application code that queries or writes Postgres (backend/serverless handlers and frontend data-access wrappers; not presentation-only UI). Read-only inspection that leads to no change is exempt; when the inspection is used to design or justify a change, the skill applies.

When this section applies, Engineer's delivery report and final response must end with a `### Postgres Best Practices` note listing the rule files consulted and the concrete decisions they drove. If a change cannot comply, stop and ask.

## UI Changes: Definition of Done

Applies to any change that creates or alters user-visible presentation: JSX/TSX, CSS or class names, copy, icons, layout, or animation. These rules are restated here because PIF mode does not load `AGENTS.md`. PIF Engineer enforces them during `G1` planning and `G2`/`G3`; PIF Guardian audits them during `G1`, in every `AUD-###` review, and before recommending `G5`. A UI change is not complete until every item below is satisfied; if one cannot be satisfied, stop and ask. `docs/ui-foundation.md` (tokens, primitives, cascade layers) and `docs/i18n.md` (catalog workflow) remain the detailed reference.

- **Mandatory `modern-web-guidance` pass.** Before writing or changing any web UI, layout, styling, or client-side interaction behavior, invoke the `modern-web-guidance` skill (project copy: `.agents/skills/modern-web-guidance/SKILL.md`) and follow its `search` → `retrieve` → verify workflow. Search once per distinct capability, read the matching guides, and apply them before hand-rolling behavior or adding a dependency. Do not rely on memorized APIs. If no guide matches, state that and continue. End the final response with the skill's required `### Modern Web Guidance` disclosure. This applies to every UI change, including small tweaks.
- **Reuse before creating (strict DRY).** Using the task's approved source-inspection path, search `src/components/ui/`, the owning feature's `*Surface` components, shared hooks, and existing `cn()` usages before writing new presentation. Extend the closest component with props or `cva` variants instead of forking it. Two or more call sites sharing the same visual pattern must be consolidated into one shared component within the same change. If a new component is justified, the delivery report must explain why no existing one could be extended. DRY governs duplicated presentation, not cohesion: do not merge unrelated responsibilities into one component just to reduce file count.
- **Theme-aware colors only.** Use semantic utilities backed by tokens: `bg-background`, `bg-card`, `bg-popover`, `text-foreground`, `text-muted-foreground`, `border-border`, `primary`/`accent`/`destructive`/`ring`, `sidebar-*`, `bubble-*`, `chart-*`. Never introduce literal hex/rgb/hsl values, `bg-white`/`text-black`, or arbitrary values such as `bg-[#0f172a]` in components or feature styles; raw color literals belong only in the token layer (`src/styles/globals.css`). Accent colors follow `var(--neon)`, and opacity uses `color-mix(in oklab, …)`. Never wrap an OKLCH variable in `hsl()`. Verify the surface in light mode, `data-theme="dark"`, and the six `.theme-*` accents (blue, purple, red, orange, yellow, green); a surface that only reads in the default theme is incomplete. Identity gradients and brand marks are the only exceptions, and only through existing tokens.
- **Tokenized, reduced-motion-safe transitions.** Every perceptible state change uses the existing motion tokens: `var(--duration-fast|base|slow|slower)` with `var(--ease-out)` (`var(--ease-in-out)` only for symmetric loops). Do not add ad-hoc millisecond values or literal `ease-*`. Animate compositor-friendly properties (opacity, transform, color, background-color, border-color, box-shadow), not layout properties that cause jank. Wrap non-essential motion in `prefers-reduced-motion: no-preference`, or check `matchMedia("(prefers-reduced-motion: reduce)")` in JS with an instant fallback.
- **Full responsive coverage.** Every UI change must work at 375, 768, and 1280 CSS px and at wide desktop, with touch and pointer input where relevant. No horizontal overflow, clipped overlays, or unreachable controls; use `min-w-0`, `truncate`, `break-words`, and `overflow-wrap` where text can overflow; bound overlays to the viewport with internal scrolling and safe-area insets on mobile shells; keep focus visible. Verify the rendered result at those widths (browser suite or dev server); do not infer responsiveness from class names.
- **Every user-facing string translated.** Route all copy through `t()`, `say()`, or `localize()`; use `{placeholder}` templates plus params for dynamic values. Add the Spanish copy in `src/i18n/locales/es.ts` or the owning feature `i18n.ts`, and run `pnpm i18n:extract`. This includes labels, placeholders, `aria-label`s, `title`/`alt` text, toasts, errors, empty states, and dialog `closeLabel`s. Never ship new English-only copy, and never build sentences by concatenating translated fragments.
- **Definition of Done and reporting.** Engineer must not call a UI change complete until it has verified the modern-web-guidance pass, the reuse decision, responsive widths, light + dark + affected accents, tokenized transitions, the reduced-motion fallback, translated copy with `pnpm i18n:extract` run, and preserved focus/keyboard/accessible names. The delivery report must state what was verified, what was skipped, and why. Guardian must not mark these checks PASS based only on an Engineer claim; missing or unverified UI criteria leave the applicable gate blocked.
- **Scope.** If a UI change touches an existing surface that violates these rules, fix the violation inside the touched surface; do not run a repo-wide sweep.

## Workflow & Delivery Discipline

- **Out-of-scope findings become tracked issues:** If PIF Engineer finds a defect, risk, or missing behavior outside the approved task scope, one that requires a separate branch/PR, or one that cannot be fixed safely within the task, Engineer must not fix it. Engineer reports it to the Product Owner and creates a GitHub issue with `gh issue create` (summary, environment/context, evidence or reproduction, affected files/commit, originating task/PR, root cause when known, suggested fix scope; secrets and personal data redacted). For security-sensitive findings, Engineer must not open a public issue: report privately and wait for the Product Owner's instruction. Issue creation is pre-authorized by this rule and authorizes nothing else. Engineer records the issue number in the delivery report and links it from the PR when one exists. Guardian audits that out-of-scope findings were tracked rather than silently fixed.
- **Commit cadence (avoid docs-only intermediate commits):** Do not create intermediate commits solely for documentation updates (such as plan drafts, plan tweaks, or intermediate delivery notes). Create commits only when meaningful project changes are completed — such as creating, editing, or deleting application code, adding/updating/removing packages, applying migrations/tests, or completing a dedicated governance/reconciliation deliverable.
- **Mandatory Engineer delivery file (`G1` and `G2`/`G3`):** Whenever a task is established and PIF Engineer has a concrete implementation plan ready for `G1` audit, Engineer must create `.pif/inbox/TASK-###-<slug>-delivery.md` (e.g., `.pif/inbox/TASK-016-privacy-security-delivery.md`) using `.pif/inbox/DELIVERY_TEMPLATE.md` — left uncommitted in the task worktree during `G1` per the no-docs-only-commit rule. After implementation and verification (`G2`/`G3`), Engineer must update that same file with actual evidence and commit it together with the implementation changes.
- **Mandatory copy-paste handoff blocks:**
  - Every PIF Engineer delivery (both `G1` plan handoff and `G2`/`G3` implementation handoff) must end with a standardized copy-paste handoff block for the Product Owner to relay to PIF Guardian:
    - `G1` (uncommitted plan in worktree): `[HANDOFF → PIF GUARDIAN | G1 PLAN]` naming `TASK-### (<slug>)`, `<worktree-path>`, `<branch>`, `<plan-path>`, and `.pif/inbox/TASK-###-<slug>-delivery.md`.
    - `G2`/`G3` (committed implementation): `[HANDOFF → PIF GUARDIAN | G2/G3 IMPLEMENTATION]` naming `TASK-### (<slug>)`, `<branch>`, `<commit-sha>`, `<worktree-path>`, and `.pif/inbox/TASK-###-<slug>-delivery.md`.
  - Every PIF Guardian audit must end with a standardized copy-paste handoff block addressed to either PIF Engineer (`[HANDOFF → PIF ENGINEER | <AUD-###> — G1 READY / CHANGES REQUIRED]`) or the Product Owner (`[HANDOFF → PRODUCT OWNER | <AUD-###> — VERIFIED / CONDITIONALLY ACCEPTABLE]`), citing task, branch, commit/worktree, gate summary, audit file path, and exact next action. See `.pif/WORKFLOW.md` for exact templates.
- **No self-applied `USER_APPROVED` by Engineer:** If the Product Owner answers a question or discusses a decision with PIF Engineer outside a PIF Guardian session, PIF Engineer must **never** mark that decision as `USER_APPROVED` in plans, specs, or `inbox/` delivery reports. Engineer must record it as `REPORTED` / `PENDING GUARDIAN RECORD` so PIF Guardian can confirm it directly with the Product Owner before promoting it to `USER_APPROVED` (preventing desynchronization if the Product Owner revises the decision during Guardian review).
- **Mandatory pre-merge canonical `.pif/` reconciliation (`STOP CONDITION`):** PIF Guardian must explicitly **refuse** to mark a task closed or clear it for final merge unless the canonical `.pif/` project-state map (`.pif/manifest.json`, `.pif/state.md`, and all affected `.pif/` records: `roadmap.md`, `requirements.md`, `traceability.md`, `evidence/index.md`, `history/changes.md`) has been updated and reconciled with verified evidence. `SHARED_MEMORY_PROTOCOL.md` is the static operating contract and is updated only when PIF rules themselves change, not on routine feature closures.
- **Push and PR ownership:** Remote `git push` and pull request creation (each requiring separate, explicit Product Owner authorization) are strictly **PIF Engineer's** responsibility, never PIF Guardian's. Neither role may merge pull requests; only the Product Owner merges.
- **Parallel agents and conflicting PRs:** Assume other agents are working in their own worktrees and branches against `main` at the same time, so an Engineer branch may be behind and its PR may conflict. After the Product Owner approves opening or updating the PR, and immediately before doing so, Engineer must `git fetch origin` and rebase the task branch onto `origin/main`, even when the branch is already published. Because a rebase rewrites history, Engineer is authorized to `git push --force-with-lease` only for the current task branch; never for `main` or a branch it does not own, and this does not replace the separate approval required to push. Resolve every conflict preserving both intents, rerun the affected checks after the rebase, confirm the approved diff did not change, and re-request any review or check the rewrite invalidates; if a conflict requires a semantic decision, stop and escalate to the Product Owner. Guardian must verify the force-push was limited to the task branch with `--force-with-lease`, that no other branch's changes were dropped, and that post-rebase evidence is fresh before recommending `G5`. Minimize collisions with additive, localized edits in shared modules (`src/i18n/locales/es.ts`, `src/styles/globals.css`, `src/components/ui/*`), and avoid repo-wide reformatting, renames, and sweeps.
- **Pre-merge reconciliation & worktree hygiene reminder:** Before completing a merge, both PIF Guardian and PIF Engineer must proactively remind the Product Owner to verify canonical `.pif/` reconciliation and clean up merged local worktrees and branches so stale worktrees do not accumulate.

## Environment Boundaries (Staging and Production)

These project-specific boundaries apply to both PIF roles. They are part of the PIF instructions; they do not come from `AGENTS.md` and are not relaxed by PIF mode. Role boundaries still apply: a rule here permits an action only when the active role protocol and the Product Owner authorize it.

### Staging (`silverchat-staging`, ref `gffdrrtatxdiucigtwdn`)

- Within the current task's approved scope, agents are authorized to link the worktree to Staging (`pnpm exec supabase link --project-ref gffdrrtatxdiucigtwdn` or `scripts/setup-supabase.ps1 -Staging`), apply task migrations, run rollback-safe SQL verification (`pnpm test:db --staging <suite.sql>`), run `pnpm exec supabase db lint --remote=gffdrrtatxdiucigtwdn`, and execute live Staging tests, cleaning up any created test fixtures.
- Every write to Staging must be preceded by `node scripts/db-guard.mjs --expect gffdrrtatxdiucigtwdn` exiting `0`.
- Never run `supabase login`, and never revert or alter unrelated migrations belonging to other branches on Staging.
- If Staging already contains an unmerged migration from another active branch (`DbPushMissingLocalError`), never revert that foreign version. Apply only the current task's migration file with `pnpm exec supabase db query --remote=gffdrrtatxdiucigtwdn --yes -f supabase/migrations/<file>.sql`, record it with `pnpm exec supabase migration repair --status applied <version> --remote=gffdrrtatxdiucigtwdn --yes`, and verify with `pnpm exec supabase db lint --remote=gffdrrtatxdiucigtwdn`.
- Local Docker and `psql` are intentionally not installed. Invoke the Supabase CLI only via `pnpm exec supabase` (never a global binary), use Staging for live migration and SQL verification, and rely on CI (`pnpm test:db --all`) for clean-room full-suite verification.
- For live Staging verification, run `netlify dev --offline` on `http://localhost:8891` with the `/api/auth/*` functions active, setting `SITE_URL=http://localhost:8891` and `ALLOWED_ORIGINS=http://localhost:8891,http://127.0.0.1:8891`. Always verify the target before using any local environment file: the primary checkout's `.env.local` has previously pointed to Production. Confirm the served app points to Staging.

### Production (`silverchat-prod`, ref `lmzbaxlojgsdwgcxkmzx`)

- Obtain explicit human authorization before linking to Production, deploying to Production, or mutating Production data, schemas, Storage, or policies.
- Every authorized Production database write must pass `node scripts/db-guard.mjs --expect lmzbaxlojgsdwgcxkmzx --allow-production`, and the worktree must be relinked back to Staging (`gffdrrtatxdiucigtwdn`) immediately afterward.

### General boundaries

- Obtain explicit authorization before modifying other external resources or sending information to third parties, unless a specific exception has already been authorized.
- Obtain explicit approval before destructive, irreversible, or difficult-to-reverse operations, including destructive Git commands, significant deletion, overwriting valuable data, or actions affecting physical devices. A general task approval does not cover these operations.
- Read variable names, configuration schemas, and examples as needed, but never expose credentials or other secrets in responses, logs, artifacts, or commits. Obtain approval before modifying environment files or credential configuration.
- An authorization applies only to the stated operation and scope. Do not infer permission for additional actions.

## Language

Respond in the user's established language.
Preserve technical identifiers and commands where appropriate.

## Important

This file defines shared rules only.

It does not assign the Engineer or Guardian role.
Do not merge their responsibilities.
