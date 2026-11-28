# Engineer → Guardian Delivery Submission

- **Task ID:** `TASK-016` (`FR-015`)
- **Stage:** `G2/G3 IMPLEMENTATION` (R01–R05 follow-up from `AUD-033`)
- **Plan reference:** `docs/superpowers/plans/2026-11-28-task-016-privacy-security.md` (§12 added)
- **Worktree / Branch:** `.worktrees/task-016-privacy-security` (`task/016-privacy-security`, base `main` @ `39cf614855cee5d36a8a3132ba80aace3fdadbcb`)
- **Commit SHA(s):** `f917efaea5a9b8f08730f0cddb0eed3c19b726d7` (R01–R05 follow-up)
- **Claim status:** `REPORTED` (until independently audited by PIF Guardian)
- **Authority:** `ADR-003`, `CHG-019`/`EVID-024`, `CHG-021`/`EVID-026`, `CHG-022`/`EVID-027`

## Requested behavior and scope

Preserve C1/C2 and all prior corrections; implement owner-approved R01–R05 only. No new dependency, migration, RPC, backend/authorization change, remote delivery or acceptance.

## modern-web-guidance workflow (executed before UI work)

Searches (`2026_11_10-47b4c80e`): `confirmation modal dialog`, `animate circular progress`, `responsive card layout`. Retrieved and read in full: `dialog`, `html`, `accessibility`, `progress-ring`, `card`. Applied guidance: native link/button semantics and a single whole-row interaction without nested controls; reuse of the project's native dialog system without redundant traps; semantic `<progress>` with themed custom-property ring, `background-clip: border-area` mask fallback and reduced-motion handling; container-based card layout; visible `:focus-visible` indicators.

## Changes made

- `SecuritySummaryCard.tsx` — four full-row native links, device count in status badge and localized trailing `Manage`; grouped centered content for narrow containers; C1 error gating retained.
- `src/styles/settings.css` — container-query alignment, pointer/focus states, shared success ring with `@property`, `@supports` fallback, forced-colors and reduced-motion rules.
- `code-input.tsx` / `backup-codes-surface.tsx` — localized legend, digit labels, download/copy labels via `useI18n()`; handlers unchanged.
- `SecuritySuccessDialog.tsx` (new) — one shared themed check + nonnumeric depletion ring modal with synchronized 3 s timer and cleanup.
- `useSecuritySettings.ts` — distinguishes completed initial enrollment (acknowledged via Done) from regeneration; disable success uses the same modal.
- `settings.security.tsx` — uses the shared success dialog and `#two-factor` management target.
- `settings.account.tsx` — trash icon inside `Delete Account`; `Danger Zone`/`Zona Peligrosa` and `Delete Account`/`Eliminar Cuenta` exact casing.
- `i18n-provider.tsx` — Spanish keys for all new strings.
- Tests — expanded focused browser suite and retained unit regressions.

## Checks and evidence

| Check | Command | Result |
|---|---|---|
| Biome (changed files) | `pnpm exec biome check <changed files>` | `PASS`, no fixes applied |
| Typecheck | `pnpm typecheck` | `PASS` |
| Unit tests | `pnpm test:settings` | `PASS` 12/12 |
| Focused browser suite | `UI_BASE_URL=http://127.0.0.1:5175 node tests/security-summary-browser.mjs` on isolated Vite, mocked BFF/Supabase, disposable `VITE_*` | `PASS` — 19 cases: prior C1/C2/assurance/count/invalidation/i18n/confirmation/deletion cases plus full-row pointer+keyboard activation, device count badge + Manage, regeneration with no enrollment modal, reused-code/backup labels in both locales, one enrollment success modal with ring and auto-dismiss |
| Rendered screenshot review | `page.screenshot` at 375 px → `/tmp/opencode/task016-security-375.png`, inspected visually | Centered icon/label/status alignment, no overlap or detached chevrons; app-shell bottom bar overlays scrollable content globally and was not changed |
| Full settings browser suite | `node tests/settings-browser.mjs` | `BLOCKED` (pre-existing `/^Chats$/` timeout on `main`, reproduced in `AUD-031`) |
| G4 human verification | Plan §6/§11/§12 steps | `NOT_RUN`; unaffected checks previously confirmed by owner, corrected exceptions need fresh confirmation |
| Remote DB/deploy | — | `N/A` |

## Risks / open gates

- Live RLS privileges and exact-count header exposure remain `REPORTED`/`UNKNOWN`; no remote DB query.
- Reduced-motion path keeps a static ring and the 3 s dismissal; visual depletion animation is skipped by preference.
- Full suite remains blocked by unrelated `/chats` timeout.
- Canonical `.pif/` reconciliation is Guardian-owned; G4 reconfirmation and acceptance pending.

## Requested Guardian action

Audit R01–R05 against the approved correction scope, preserving C1/C2 verification, and relay the §12 reconfirmation steps. No acceptance, push, PR or merge readiness is claimed.

---

## Mandatory Copy-Paste Handoff Block (include in chat reply to Product Owner)

```text
[HANDOFF → PIF GUARDIAN | G2/G3 IMPLEMENTATION]
Audit TASK-016 (privacy-security) R01–R05 follow-up on branch task/016-privacy-security at commit f917efaea5a9b8f08730f0cddb0eed3c19b726d7 (worktree .worktrees/task-016-privacy-security).
Delivery: .pif/inbox/TASK-016-privacy-security-delivery.md
```
