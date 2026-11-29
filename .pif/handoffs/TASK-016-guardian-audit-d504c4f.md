# TASK-016 — D01–D04 Audit and Owner G4 Confirmation (AUD-035)

- **Date / auditor:** 2026-11-28 / PIF Guardian
- **Task / requirement:** TASK-016 (privacy-security) / FR-015
- **Implementation:** d504c4fdae73bc25d52c31b4d55cdaffadfec05f
- **Evidence / task HEAD:** 2fca688ded9b9b279da45d9652920cc762d187b2
- **Branch / worktree:** task/016-privacy-security / `.worktrees/task-016-privacy-security`
- **Governance branch:** governance/task-016-g1
- **Authority / records:** ADR-003; CHG-024 / EVID-029; existing scoped source-read permission and corrective authorization.
- **Disposition:** CHANGES REQUIRED on C3 (device-count assurance). D02–D04 technically verified; D01 partially corrected. Direct owner G4 PASS is recorded separately from the unresolved technical finding. TASK-016 remains IN_PROGRESS; no final acceptance or merge readiness asserted.

## Independent verification

Task worktree is clean at the evidence commit. The implementation follow-up from `f917efa` changes eleven files, including two directly reused modal primitives, without dependencies, backend/schema or remote-system changes. The evidence-only commit updates delivery SHA references without runtime changes. Source-read authorization covers the changed files and directly reused components/contracts. Graphify's historical report and `graphify query "settings dialog modal overlay security" --budget 1000` identify the shared Modal/MotionOverlay/SettingsDialog boundary; the query is truncated and the index is not current implementation evidence. Direct source review establishes the changes below.

| Check independently executed | Result |
| --- | --- |
| `pnpm typecheck` | Exit 0 |
| `pnpm test:settings` | Exit 0; fourteen declared cases inspected, host reports one file subtest |
| Biome on eighteen task-changed JS/TS files | Exit 0; no fixes applied |
| `git diff --check main..HEAD` | Exit 0 |
| `UI_BASE_URL=http://127.0.0.1:5187 node tests/security-summary-browser.mjs` | Exit 0; twenty-three PASS lines |
| Additional mocked browser probe `/tmp/task016-guardian-d504c4f-probe.mjs` | Exit 0; reproduces trusted filtered zero with verified factor/AAL1, while authorized AAL2 and no-2FA device counts work |

The Vite server used disposable `VITE_*` values and mocked Supabase/BFF, and was stopped after verification. Guardian changed no application/test files. Full build, live DB/RLS execution, Firefox/WebKit and deployment were not run. The unrelated full settings-browser `/^Chats$/` blocker was already contrasted in AUD-031; it was not repeated. These limits must not be turned into passing live/runtime claims.

## D01–D04 results

| Item | Technical result | Evidence |
| --- | --- | --- |
| D01 independent device evidence | PARTIAL; C3 remains | Empty/omitted factor metadata no longer prevents a device query; authorized mock counts stay visible with 2FA off. However, all exact device totals are now trusted regardless of applicable restrictive MFA policy. |
| D02 badge / Manage composition | VERIFIED in tested scope | Count appears once in the badge; localized Manage is bold normal foreground directly below the label; whole-row native navigation and trailing chevron preserved. Browser suite covers pointer/keyboard, 375/768/desktop, English/Spanish and dark-purple styling. |
| D03 one visible success message | VERIFIED in tested scope | Unique `useId` associates the single body message with the native dialog through optional `labelledBy`; message sits between check and Done. Other modal callers retain their previous heading/name when that prop is absent. No unrelated dialog rewrite observed. |
| D04 static check / circular time indicator | VERIFIED in Chromium | Separate vendor rules survive CSSOM; native appearance is none. Guardian visually inspected newly generated start/mid/end captures: check stays static/unobscured and only the outer ring depletes. Light-blue and dark-purple examples inspected. Shared success-only enrollment/disable behavior, regeneration exclusion, dismissal and reduced-motion cases pass. |

Fresh rendered captures inspected locally: `/tmp/opencode/task016-ring-start.png`, `task016-ring-mid.png`, `task016-ring-end.png`, `task016-ring-dark-purple.png`, and `task016-security-375-es.png`. These are synthetic fixtures and are not committed; future availability is not assumed. The progress fallback for unsupported `background-clip: border-area` remains present but was not executed in another engine. Existing C1 stale-error and C2 missing-header/exact-total cases still pass; this does not preserve the separate assurance safeguard removed in this revision.

## C3 — A filtered device zero is treated as authoritative (mandatory correction)

**Locations:** `src/features/settings/hooks/securitySummary.ts:105`–111; `src/features/settings/hooks/useSecuritySummary.ts:46`–60; incorrect expected behavior in `tests/settings.test.ts:199` and `tests/security-summary-browser.mjs:419`–436; misleading authorization statements in plan section 13 and delivery.

The new comments and delivery say devices are owner-scoped only, with no AAL2 restriction. That inspects only the permissive `devices_select_own` policy in `supabase/migrations/0002_rls_policies.sql:185`. The same table also receives `mfa_assurance_required`, created **AS RESTRICTIVE FOR ALL** for existing public tables in `0004_auth_backup_codes.sql:36`–43. Its `auth_mfa_satisfied()` predicate at lines 26–32 requires either AAL2 or no verified server-side factor. No later removal/redefinition of that device restriction or function was found in the checked-in migrations; the later devices-Realtime migration explicitly acknowledges the restrictive gate.

These policies compose; ownership alone does not make a verified-factor AAL1 request authoritative. Restrictive policies combine with AND, and rows failing visibility predicates are filtered rather than necessarily yielding an HTTP error. See [PostgreSQL 15 row-security documentation](https://www.postgresql.org/docs/15/ddl-rowsecurity.html). Consequently, a successful exact-count response of zero can describe zero **visible** rows while actual owned device rows still exist. This is a source-contract conclusion, not a claim that Guardian executed live RLS or observed the owner's database in that state. Backend access protections remain unchanged; the defect is false summary information.

The new unit and browser assertions explicitly expect neutral/authoritative `0` with a verified factor and AAL1. The browser fixture does not enforce the additional RLS predicate, so its PASS locks in the wrong contract. Guardian's additional probe supplies the filtered-zero response for a fixture whose control device count is 24, then switches the same account to AAL2 and restores the authorized count. It also confirms the desired empty/omitted-factor fixes still work when the count is authorized:

```text
FILTERED_AAL1_WITH_VERIFIED_FACTOR {"row":"0\nActive devices\nManage","countQueries":1}
AUTHORIZED_AAL2 "24\nActive devices\nManage"
NO_2FA_EMPTY_FACTORS "24\nActive devices\nManage"
OMITTED_FACTORS_AUTHORIZED_FIXTURE "24\nActive devices\nManage"
```

Probe command: `UI_BASE_URL=http://127.0.0.1:5187 node /tmp/task016-guardian-d504c4f-probe.mjs`; SHA-256 `56ee5d9b9d426218d74ee080ee79d04c13d8f7641b2c77cca8b57ad872829cbe`. It derives the existing fixture prefix and uses synthetic boundary responses only. Its output/procedure is the durable evidence; the temporary script need not survive future sessions.

**Required correction:** preserve independent device fetching/presentation for genuinely authorized no-2FA accounts while deriving trust from the complete effective authorization contract. A known verified factor with insufficient assurance must not produce an authoritative zero. When factor metadata is missing at insufficient assurance, resolve it through the existing authenticated hydration path or retain explicit uncertainty until sufficient evidence exists; do not assume that an omitted field proves no server factor. Do not restore blanket suppression of every device query simply because 2FA is off or metadata is omitted. AAL2 or established no-verified-factor access must continue to display legitimate exact counts, including real zero.

Replace the incorrect AAL1 device-zero assertions with a regression that models restrictive filtering; cover transition to authoritative AAL2, no-2FA access, omitted metadata, user switching, missing headers and refetch errors. Preserve the now-correct badge/Manage and success modal. Correct the source comments, plan and delivery's owner-policy-only claim. No policy/migration/RPC/dependency change or access-control bypass is authorized or necessary for this client correction. This is within D01's already-approved requirement to preserve actual authorization; no additional scope approval is needed.

## Owner confirmation and gates

During this audit, the Product Owner directly stated: “Y ahora si funciona todo perfect como yo esperaba. Podemos proceder a lo siguiente”. Record **G4 PASS / USER_APPROVED** for the implemented UI/flows as inspected by the owner. This supersedes the earlier human G4 FAIL for the corrected visual exceptions. It does not override C3 or establish a successful live execution of the specific insufficient-assurance case. No fresh blanket visual retest is required merely because Guardian identified a separate technical defect; preserve that human confirmation unless the next correction materially affects its scope. Formal task acceptance/next roadmap task and delivery remain gated by the unresolved mandatory technical checks.

| Gate | Result | Basis |
| --- | --- | --- |
| G0 | PASS | Isolated clean task worktree at cited evidence commit |
| G1 | PASS | Approved plan and D01–D04 corrective scope remain authorized |
| G2 | FAIL | C3 removes assurance-aware trust from device totals |
| G3 | FAIL for required correctness | Routine commands and 23 existing cases pass, but additional probe exposes C3 and tests encode the wrong contract |
| G4 | PASS / USER_APPROVED | Direct current owner confirmation; no technical override implied |
| G5 | BLOCKED | C3 correction and revised evidence outstanding; no final merge clearance |
| G6 | N/A | Deployment excluded |

## Modern web guidance

Guardian executed the focused search `animate circular progress` using the supplied skill version, then retrieved/read `progress-ring`, `dialog`, `html`, `accessibility` in full (`/tmp/mwg-guide-120440-1795908995809.md`). Applied to audit criteria only: semantic progress, separately valid native-bar hiding, clipping fallback, static center content, reduced motion and association with a single visible modal label. No application code was changed, and no unrelated modal modernization or dependencies are requested. The CLI's newer-skill notice does not imply an upgrade.

Canonical TASK-016 records are reconciled in CHG-024 / EVID-029, retaining the approved baseline and explicitly historical project-wide snapshot. Before any owner merge, verify canonical .pif reconciliation and arrange authorized cleanup of merged worktrees/branches. Guardian provides the following block for the independent Engineer chat.

```text
[HANDOFF → PIF ENGINEER | AUD-035 — CHANGES REQUIRED]
Task: TASK-016 (privacy-security) | Branch: task/016-privacy-security | Worktree: .worktrees/task-016-privacy-security | Audited: d504c4fdae73bc25d52c31b4d55cdaffadfec05f; evidence 2fca688ded9b9b279da45d9652920cc762d187b2
Audit report: .worktrees/governance-task-016-g1/.pif/handoffs/TASK-016-guardian-audit-d504c4f.md
Gates: G0/G1 PASS | G2/G3 FAIL (C3) | G4 PASS (direct owner confirmation) | G5 BLOCKED | G6 N/A
Action required: Fix C3 within approved D01: preserve device independence for authorized no-2FA accounts but never present an MFA-restrictive filtered zero as authoritative with a verified factor/AAL1 or unresolved authorization evidence. Respect the complete effective RLS contract (0002 ownership plus 0004 restrictive MFA), retain independent query behavior, and correct misleading comments/plan/delivery and AAL1 zero assertions. Add focused regressions, preserve verified D02-D04 and owner G4 PASS, then return exact corrected G2/G3 evidence. No new scope approval or backend/dependency/policy change is needed. Do not start task closure or the next roadmap milestone until required technical gates pass.
```
