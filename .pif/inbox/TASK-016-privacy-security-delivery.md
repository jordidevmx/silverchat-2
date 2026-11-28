# Engineer → Guardian Delivery Submission

- **Task ID:** `TASK-016` (`FR-015`)
- **Stage:** `G2/G3 IMPLEMENTATION` (corrected after `AUD-031`)
- **Plan reference:** `docs/superpowers/plans/2026-11-28-task-016-privacy-security.md` (G1 PASS, `AUD-030` / `EVID-024`)
- **Worktree / Branch:** `.worktrees/task-016-privacy-security` (`task/016-privacy-security`, base `main` @ `39cf614855cee5d36a8a3132ba80aace3fdadbcb`)
- **Commit SHA(s):** `42b7d9cfb73b1f209a781526185cb9974effda96` (corrective implementation; prior implementation `1866019580f90a9215565f15892e1fa2891fde35`)
- **Claim status:** `REPORTED` (until independently audited by PIF Guardian)
- **Scope authority:** `ADR-003` / `CHG-017` / `EVID-022`; plan approval `CHG-019` / `EVID-024`

## Requested behavior and scope

Complete only real Prompt 15 gaps: a read-only four-check security summary card on `/settings/security`, S1 navigation order, assurance-aware exact counts, and focused tests. Exclusions unchanged: Fase 2 features, app lock/PIN/biometrics/passkeys, per-device sign-out, device-row deletion, migrations, RPCs, Netlify Function, dependencies, remote DB operations, deployment, push, PR and merge.

## Changes made (including AUD-031 corrections)

New files: `securitySummary.ts`, `useSecuritySummary.ts`, `SecuritySummaryCard.tsx`, `tests/security-summary-browser.mjs`.
Modified: `settings.security.tsx`, `useSecuritySettings.ts`, `useSettingsDialogActions.ts`, `i18n-provider.tsx`, `settings.tsx`, `tests/settings.test.ts`, `tests/settings-browser.mjs`.

Corrections to `AUD-031`:
- **C1:** `SecuritySummaryCard` now renders indicators and Manage links only when `summary.data && !summary.error`. A failed same-key refetch with cached data no longer shows stale `Saved`/device counts next to the error/retry UI.
- **C2:** count queries use count-only HEAD selection again (`{ count: "exact", head: true }`). `count === null` is passed to the decision table and becomes `Unavailable`; the partial `data.length`/zero fallback was removed. Count mocks expose `content-range` via `access-control-expose-headers`.
- Browser fixtures now derive JWT `sub`/`aal` from the currently mocked user/session, capture observed count `user_id` filters, and assert all counts stay scoped to the switched user. The user transition still uses a page reload; it is not presented as a same-page live auth verification.

## Checks and evidence

| Check | Command | Result | Evidence |
|---|---|---|---|
| Lint/format (11 changed files) | `pnpm exec biome check <11 files>` | `PASS` | no fixes applied |
| Typecheck | `pnpm typecheck` | `PASS` | exit 0 |
| Settings unit tests | `pnpm test:settings` | `PASS` | `tests 12`, `pass 12`, `fail 0` — 5 pre-existing + 7 new summary tests (corrected from earlier "6 new") |
| Focused browser suite | `UI_BASE_URL=http://127.0.0.1:5175 node tests/security-summary-browser.mjs` against isolated Vite with disposable `VITE_*` values | `PASS` | 10 PASS lines: baseline; AAL1 filtered zero; AAL2 counts; **failed same-key refetch hides stale indicators + real retry recovers**; **exact total 1501 beats one returned row**; **missing count header → Unavailable**; delayed auth hydration; failed backup insert; both Manage links; user-switch JWT/session/filter consistency |
| Full settings browser suite | `node tests/settings-browser.mjs` | `BLOCKED` (pre-existing) | `/^Chats$/` heading timeout after 9 earlier PASS steps; independently reproduced on unchanged `main` by `AUD-031` (§63). Not fixed here without scope authorization. |
| G4 human verification | Plan §6 | `NOT_RUN` | PO confirmation pending |
| Remote DB/deploy | — | `N/A` | Not performed |

## Human verification needed (`G4`)

Not performed; never mark `PASS` without PO confirmation. Plan §6 steps remain the reproducible checklist. A live Staging Netlify Dev environment at `http://localhost:8891` was prepared for the PO with test user A (`test-a+silverchat@example.com`); that setup is not G4 evidence by itself.

## Risks / open gates

- Live RLS runtime success and table privileges remain `REPORTED`/`UNKNOWN`; no remote DB query was made.
- Browser user-switch case uses reload, not an in-page auth transition; JWT/session/count-filter consistency is asserted.
- Full settings suite remains blocked by pre-existing `/chats` heading timeout; new behavior is covered by the focused suite.
- Canonical `.pif/` reconciliation remains Guardian-owned; G4 and acceptance pending.

## Requested Guardian action

Re-audit C1/C2 corrections and the new deterministic regressions. No acceptance or merge readiness is claimed.

---

## Mandatory Copy-Paste Handoff Block (include in chat reply to Product Owner)

```text
[HANDOFF → PIF GUARDIAN | G2/G3 IMPLEMENTATION]
Audit TASK-016 (privacy-security) corrected implementation on branch task/016-privacy-security at commit 42b7d9cfb73b1f209a781526185cb9974effda96 (worktree .worktrees/task-016-privacy-security).
Delivery: .pif/inbox/TASK-016-privacy-security-delivery.md
```
