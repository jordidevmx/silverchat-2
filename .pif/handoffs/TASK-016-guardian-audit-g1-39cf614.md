# TASK-016 — G1 Plan Audit (AUD-028)

- **Project:** SilverChat
- **Task / requirement:** TASK-016 (privacy-security) / FR-015
- **Date / auditor:** 2026-11-28 / PIF Guardian
- **Canonical approved baseline:** fceb0e51750eb06ee9f6f18652f7c43f18d11585
- **Observed main / task base:** 39cf614855cee5d36a8a3132ba80aace3fdadbcb
- **Audited branch / worktree:** task/016-privacy-security / `.worktrees/task-016-privacy-security`
- **Audited stage:** G1, uncommitted plan and delivery; no implementation
- **Governance branch / worktree:** governance/task-016-g1 / `.worktrees/governance-task-016-g1`
- **Disposition:** CHANGES REQUIRED; G1 BLOCKED pending corrections and direct Product Owner confirmation/plan approval

## Evidence and limits

Independently inspected:

- `docs/superpowers/plans/2026-11-28-task-016-privacy-security.md`, SHA-256 `424acdc04c4fd73f97cefc8e9faf2452ee10d6db7a2cff0f612937b2b3547d78`.
- `.pif/inbox/TASK-016-privacy-security-delivery.md`, SHA-256 `786160f831de60abdcdf876c3ad67aded5981146693489d786fd4be524fd9b58`.
- `.roadmap/15-privacy-security.md`, including S1/S4/S5, exclusions and final verification checklist; `.pif/project.md` CON-004; FR-015, TASK-016 and traceability entries; ADR-002; EVID-020/EVID-021 and AUD-027 for prior verification boundaries.
- Git status, HEAD, linked-worktree metadata, main-relative log/stat and worktree list. Task branch equals main at the observed revision; only the two G1 files are untracked. No tracked implementation delta or unrelated task commits were observed.
- `package.json`: `test:settings` runs `tests/settings.test.ts`; this confirms the command exists, not coverage of the proposed feature.
- Existing Graphify report, `graphify query 'useSecuritySettings useSecuritySummary useStorageUsage SecuritySummaryCard' --budget 2200`, and `graphify explain` for `useSecuritySettings` and `signOutOtherDevices`. Graph supports connections from StoragePage to existing settings hooks, and from signOutOtherDevices to authApi/withSessionLock. It does not establish runtime correctness, endpoint semantics, RLS permissions or complete feature absence. Query output was budget-truncated.

No application source, SQL implementation or test source was directly read. No technical tests, browser sessions, database queries, installations or remote mutations were performed. Engineer source-inspection claims remain REPORTED. Source access authorized in another chat to Engineer does not authorize Guardian access.

## Findings requiring correction

### F1 — Summary freshness is unspecified (MEDIUM)

**Evidence:** Plan section 3 proposes a cached `security-summary` result combining `auth.user.factors` with backup-code/device counts and `staleTime: 30_000`. Sections 3 and 6 do not specify any refresh/invalidation integration with existing enable, disable or backup-code generation flows. Delivery G4 explicitly expects those operations to update the card; the Prompt 15 checklist requires those transitions too.

**Impact:** The plan does not establish how the card will stop showing the previous 2FA/backup-code state after a successful operation. A freshness duration alone does not document the event that refreshes a mounted card or the auth-factor input used by that refresh. This is a planning gap, not an observed runtime defect.

**Required correction:** Specify the exact update mechanism for factor changes and backup-code generation, including how current auth state reaches the summary. Reuse existing events/query conventions where possible; list any additional affected files explicitly. Define behavior when auth factors are unavailable or queries fail, avoiding a claimed authoritative security state from unavailable evidence. Cover successful transitions and failure recovery in verification.

### F2 — Required backup-code read access remains unresolved (MEDIUM)

**Evidence:** Plan section 5 explicitly leaves read permission on `two_factor_backup_codes` uncertain, citing existing inserts and deferring verification to QueryState/G4. The feature depends on an authenticated count of unused codes.

**Impact:** Existing insert capability is not evidence of select capability. Error rendering is necessary but does not establish that the required count can work. With migrations/RPCs/remote operations excluded, discovering an incompatible read contract after implementation may require a new owner decision.

**Required correction:** Before G1 approval, provide revision-bound evidence of the existing grants/RLS or an already-established authenticated read contract for both counts. Verify the existing column/filter contract as part of that investigation. Use an authorized read-only inspection; do not broaden database access or modify policies. If the required read is unsupported, return the design/scope decision to the Product Owner. Do not treat a query error as successful completion of the check.

### F3 — Verification does not yet demonstrate the new behavior or final Prompt 15 coverage (MEDIUM)

**Evidence:** Plan section 7 lists formatting, typecheck and the existing settings test command, but specifies no added/extended behavioral tests or exact existing tests covering the new hook/card. G4 is a short list focused on the new card. The original Prompt 15 checklist also includes storage, other-device sign-out, account/email/deletion, blocking, receipts and visibility/exclusions. Plan section 2 calls these areas verified based on Engineer inspection alone.

**Impact:** A successful existing suite cannot be assumed to cover code that has not yet been added. Existing screen wiring is not proof of acceptance. Restricting implementation to actual gaps is compatible with documenting evidence for already-working screens.

**Required correction:** Name the focused tests to add/extend (and their files), covering the four indicators, count errors, refresh after 2FA/code changes and user-key isolation. Add an acceptance/evidence matrix mapping the original checklist to existing current evidence, narrowly scoped new checks, or an explicit owner-approved deferral. Do not require blanket retesting or rewriting historical features contrary to CON-004. Resolve the original spec's inconsistency between deferred device-row cleanup in section 7 and its final expectation that only the current device remains after sign-out; state the existing behavior and request owner direction if acceptance changes. Provide reproducible G4 steps and expected outcomes, including loading/error and en/es states.

## Approval and classification blockers

- The reported owner decisions to close only real gaps and adapt the specification to existing architecture are still **REPORTED / PENDING GUARDIAN RECORD**. Direct confirmation was requested in this Guardian session; no confirmation was available when this report was prepared. The relayed audit request is not approval of those decisions or of the plan.
- ADR-002 approves the existing custom i18n architecture for TASK-015. It supports reuse, but does not itself approve every TASK-016 adaptation or waive its acceptance criteria. Once confirmed, record the TASK-016 scope/adaptation decision with provenance in authorized governance records.
- Plan section 2 is titled "Verified current state" although its findings are Engineer reports from Guardian's perspective. Keep their provenance explicit; Guardian has independently verified only the artifacts and Git/graph observations listed above.
- Treat a missing offline factor list as unavailable evidence rather than proof that 2FA is disabled. The proposed fallback needs explicit treatment in the corrected plan; no security bypass has been observed or alleged.

## Quality gates

| Gate | Result | Basis |
| --- | --- | --- |
| G0 | PASS | Linked task worktree, task branch at main base, only the two expected uncommitted G1 documents |
| G1 | BLOCKED | F1-F3 corrections, direct scope confirmation and explicit approval of the corrected plan remain pending |
| G2 | NOT_RUN | No implementation |
| G3 | NOT_RUN | No technical verification; only documentary/Git/graph inspection |
| G4 | NOT_RUN | No human verification |
| G5 | NOT_RUN | No delivery readiness finding or remote authorization |
| G6 | N/A | Deployment/remote operations excluded from this plan |

## Memory integrity and next action

Canonical records remain unchanged; TASK-016 / FR-015 stay IN_PROGRESS. Their storage-pending statements conflict with Engineer's reported inspection, so do not promote storage to VERIFIED without independent evidence. Manifest/state still reference `92bd820` and CHG-016 awaiting delivery, whereas local main includes PR #88 and is now at `39cf614` (PR #90). Graphify reports 478 files / 1,980 nodes / 8,666 edges / 75 communities, differing from state.md. Graph build-revision binding was not established in this review; freshness relative to current main is UNKNOWN. Do not rebuild the graph or copy those metrics as current verified architecture totals.

Engineer should revise the same uncommitted plan/delivery, provide F2 evidence and a new G1 handoff. Product Owner should confirm/correct the reported scope decisions; approval of implementation must wait for the corrected G1 review. A separate explicit source-read authorization would be required for Guardian to independently inspect application or SQL implementation.

This is a completed G1 audit deliverable, not task closure, implementation approval or final merge readiness. Canonical manifest/state and all affected records must be reconciled before final merge readiness. Before any owner merge, verify that reconciliation and arrange authorized cleanup of merged local worktrees/branches.

```text
[HANDOFF → PIF ENGINEER | AUD-028 — CHANGES REQUIRED]
Task: TASK-016 (privacy-security) | Branch: task/016-privacy-security | Audited: .worktrees/task-016-privacy-security (uncommitted G1 at base 39cf614855cee5d36a8a3132ba80aace3fdadbcb)
Audit report: .worktrees/governance-task-016-g1/.pif/handoffs/TASK-016-guardian-audit-g1-39cf614.md
Gates: G0 PASS | G1 BLOCKED | G2-G5 NOT_RUN | G6 N/A
Action required: 1. Specify summary refresh and unavailable/error behavior. 2. Resolve existing authenticated read permissions/contracts without schema changes. 3. Add focused behavioral tests and an acceptance/evidence matrix with reproducible G4 checks. Keep owner decisions REPORTED until Guardian confirms them; resubmit G1 and wait for explicit plan approval before coding.
```
