# TASK-016 — Implementation Audit (AUD-031)

- **Project / task / requirement:** SilverChat / TASK-016 (privacy-security) / FR-015
- **Date / auditor:** 2026-11-28 / PIF Guardian
- **Governance baseline:** fceb0e51750eb06ee9f6f18652f7c43f18d11585
- **Implementation:** 1866019580f90a9215565f15892e1fa2891fde35
- **Evidence / observed task HEAD:** 6e1bf468d5025dbe4703682236dee141171e70ac
- **Task branch / worktree:** task/016-privacy-security / `.worktrees/task-016-privacy-security`
- **Governance branch / worktree:** governance/task-016-g1 / `.worktrees/governance-task-016-g1`
- **Disposition:** CHANGES REQUIRED. Two independently reproduced implementation defects prevent G2/G3 PASS. Scope/plan approval remains valid; no acceptance or merge readiness is issued.
- **Authority / memory:** ADR-003; CHG-019/EVID-024 (plan approval); CHG-020/EVID-025 (this audit and expanded read permission).

## Review authorization and scope

This audit started as an uncommitted interim record while source access was pending. The Product Owner then explicitly authorized Guardian to read TASK-016 changed application/test files and their directly reused components/utilities. That authorization resolved the access blocker and was exercised read-only. Guardian inspected the new helper/hook/card, changed settings hooks/routes/i18n, focused/full test changes and unit tests, plus shared QueryState/NavLink, auth/session/Supabase wiring, QueryClient retry defaults, settings styles and the browser launcher. No application/test implementation was edited by Guardian.

Both commits exist and the task worktree is clean. The main-relative delta is 13 files, 1,096 insertions and 6 deletions. No dependency declaration/lockfile, database/Netlify implementation or canonical governance changes are included. The evidence-only commit binds the implementation SHA in four delivery lines; it has no runtime delta. The committed plan SHA-256 is `a7fd8df78d2dbbec7fd79b631e1e2f358c35eb100c9e319aa59be348fe87ecbe`, matching AUD-030/CHG-019 approval. G1-pending wording inside that historical plan does not supersede canonical approval.

## Independently reproduced blocking findings

### C1 — Cached security indicators remain visible after a refetch error (MEDIUM)

**Source:** `src/features/settings/components/SecuritySummaryCard.tsx:20,44-50,69` builds/renders rows whenever `summary.data` exists, independently of `summary.error`. `QueryState` displays error/retry but does not remove the subsequent list. The production hook throws query errors; it never supplies `failed: true` to the pure helper used by the unit error test. TanStack Query can retain last successful data after a refetch error ([official useQuery reference](https://tanstack.com/query/latest/docs/framework/react/reference/functions/useQuery)).

**Reproduction (VERIFIED):** On the isolated task app with mocked BFF/Supabase, load a verified-factor/AAL2 summary with two backup codes and three devices. Keep count requests failing, dispatch the existing online invalidation event without reloading, and wait for retry exhaustion. Observed output:

```text
BASELINE ["Enabled","Saved","Verified","3"]
ERROR_STATE {"indicators":["Enabled","Saved","Verified","3"],"retryCount":1}
REPRODUCED: stale Saved and old device count remain visible beside error/retry
RECOVERY: explicit retry recovers after failure is removed
```

The original 503 reproduction waited 30 seconds without reaching the error UI because transport/query retry timing interfered. A persistent deterministic HTTP 400 count error was then used to reach the same query-error rendering path. This is not a claim that the 503 case passed. The explicit retry action was independently observed to recover once failure was removed.

**Required correction:** Gate or clear authoritative indicator rendering when the summary has failed, including a failed refetch with cached data. Preserve the approved loading/error/Unavailable contract. Add a regression that first loads successful data, fails a same-key refetch through retry exhaustion without reload, verifies no stale Saved/device count remains beside error UI, clicks the real retry action, and verifies recovery. Do not substitute a fresh-page failure or pure helper assertion.

### C2 — Missing exact counts silently fall back to a partial row count (MEDIUM)

**Source:** `src/features/settings/hooks/useSecuritySummary.ts:42-46,52-61` uses GET selection and substitutes `data.length` (or zero) when `count` is null. GET can return a limited page; its length does not establish the requested exact total. Supabase documents count-only HEAD selection and the default result-size limit ([official select reference](https://supabase.com/docs/reference/javascript/select)).

**Reproduction (VERIFIED):** Fulfill the device-count GET with one row and `Content-Range: 0-0/1501`, first without exposing that header to cross-origin JavaScript, then with `Access-Control-Expose-Headers: content-range`. Same implementation, same declared total:

```text
COUNT_WITH_UNEXPOSED_TOTAL ["Enabled","Saved","Verified","1"]
COUNT_WITH_EXPOSED_TOTAL ["Enabled","Saved","Verified","1501"]
REPRODUCED: row-length fallback undercounts when exact total is inaccessible; exposing header restores exact total
```

This identifies a mock/response-header explanation for the earlier HEAD-count difficulty and a reproducible inaccurate fallback. It does not assert that live Supabase currently omits the header.

**Required correction:** Preserve exact-count semantics. Prefer the approved count-only request, fix count mocks to expose the header correctly, and handle missing exact totals as unavailable/error rather than certifying a partial length or zero. If retaining GET, justify it and still avoid treating an unverified page length as an exact total. Add a test with total greater than returned rows and a separate missing-count-header case; verify authenticated-user and 30-day filters remain intact. No dependency, schema or RPC change is needed or authorized.

## Verification and coverage assessment

- `pnpm typecheck`: exit 0.
- Scoped Biome on all 11 changed app/test files: exit 0, 11 files checked, no fixes applied.
- `pnpm test:settings`: exit 0. This host reports one top-level file subtest; the TAP rerun also reports one. Source inspection confirms twelve declared tests (five existing and seven new), while the delivery reports six new. Do not misstate the runner's granularity.
- `git diff --check main..HEAD`: exit 0.
- Focused browser command on isolated port 5187: exit 0, eight PASS lines (baseline, AAL1 filtered zero, AAL2 counts, delayed hydration, backup insert failure, failed-count recovery, Manage links, user switch). These results are real but do not cover C1: its failed-count test reloads the page, waits only one second, then restores responses, so it never establishes the planned terminal error/retry UI. The pure `failed: true` helper test is not the production error path.
- The source confirms the intended composite factor/assurance query key, RLS trust decision table, user/unused-code/30-day filters, summary invalidations, S1 reorder, translation additions and preserved existing 2FA flow. No server authorization bypass was found or alleged.
- The focused suite split is reasonable to keep task cases reachable despite the full-suite blocker. However, copied fixtures leave JWT sub/AAL static while mock user/session fields change, and the user-switch case uses reload rather than the same-page auth transition. Strengthen the mocked auth consistency and user-transition assertion in the corrective evidence; do not present it as live RLS/auth verification.
- Full settings suite against task source: nine PASS steps, then `/^Chats$/` timeout at `settings-browser.mjs:618` / `visit:305`. The same task script against unchanged baseline app source in the governance worktree on port 5188 produced the same nine PASS steps and timeout. This corroborates a baseline blocker under the tested conditions. Baseline Vite blocked symlinked font assets, so exact visual/environment parity is not claimed. Historical baseline browser debt is also recorded in EVID-020/EVID-021. Do not fix that unrelated suite blocker as part of this task without scope authorization.

## Reproduction environment, provenance and cleanup

Node v26.13.1, pnpm v12.23.0, installed Vite v8.3.5 and local Playwright Chromium. Disposable `VITE_SUPABASE_URL=https://supabase.test`, anon and Turnstile values; mocked BFF/Supabase HTTP boundaries. No Staging/Production query, migration, fixture, deployment, push or PR operation occurred. Initial server/Chromium attempts were sandbox-blocked and rerun with approved escalation.

Temporary reproduction script: `/tmp/task016-guardian-probe.mjs`, SHA-256 `6afb467ac3d19408d16b0bc51219f94e336b5610a643961ae457fb3cc917e6cb`. It reuses the focused suite's fixtures, replaces its relative browser import with the task launcher path, and performs the C1/C2 steps above without changing app/test files. Command: `UI_BASE_URL=http://127.0.0.1:5187 node /tmp/task016-guardian-probe.mjs`, final exit 0. The temporary script may not survive host cleanup; the procedure and exact observed outputs are preserved here.

Baseline verification temporarily symlinked existing task dependencies. The package-manager runner printed an automatic lockfile-satisfied dependency restoration check when baseline Vite started; no explicit install/upgrade command or package/lockfile change occurred. Servers were stopped (exit 130); the exact Guardian-created dependency symlink was removed with an ownership guard. No graph artifact changed. Final task worktree remains clean at 6e1bf46.

## Gates, memory and corrective handoff

| Gate | Result | Basis |
| --- | --- | --- |
| G0 | PASS | Clean linked task branch, expected two commits, no unrelated changes observed |
| G1 | PASS | Approved plan unchanged; ADR-003 / CHG-019 / EVID-024 |
| G2 | FAIL | C1 stale error-state indicators and C2 inaccurate fallback violate approved data/error contracts |
| G3 | FAIL | Routine/focused commands pass, but independent reproductions expose C1/C2 and mandatory regression coverage is incomplete |
| G4 | NOT_RUN | Human checks/acceptance pending |
| G5 | BLOCKED | Required implementation/verification corrections outstanding |
| G6 | N/A | Deployment excluded |

TASK-016/FR-015 remain IN_PROGRESS / CHANGES REQUIRED. Record bounded source/test evidence in EVID-025/CHG-020; no task acceptance or full project-wide reconciliation is claimed. Storage hook source evidence remains distinct from unverified full screen/live behavior. Engineer should fix C1/C2, add the corresponding browser assertions, align delivery counts/claims with actual evidence, and resubmit corrected implementation plus delivery for G2/G3 re-audit. Existing source-read authorization covers the changed task code/tests and directly reused utilities; no repeat permission is needed within that scope.

Before any owner merge, verify full applicable canonical .pif reconciliation and coordinate authorized cleanup of merged local worktrees/branches. Guardian withholds closure and final merge readiness while these findings remain open.

```text
[HANDOFF → PIF ENGINEER | AUD-031 — CHANGES REQUIRED]
Task: TASK-016 (privacy-security) | Branch: task/016-privacy-security | Audited: 1866019580f90a9215565f15892e1fa2891fde35; evidence 6e1bf468d5025dbe4703682236dee141171e70ac
Audit report: .worktrees/governance-task-016-g1/.pif/handoffs/TASK-016-guardian-audit-1866019.md
Gates: G0 PASS | G1 PASS | G2 FAIL | G3 FAIL | G4 NOT_RUN | G5 BLOCKED | G6 N/A
Action required: Fix C1 stale indicators on failed same-key refetch and C2 partial-length count fallback; add deterministic error/retry and exact/missing-count browser coverage, strengthen user-transition evidence, update delivery and resubmit G2/G3. No remote operation or merge readiness is authorized.
```
