# TASK-016 — Corrected Plan Readiness Audit (AUD-030)

- **Project / task / requirement:** SilverChat / TASK-016 (privacy-security) / FR-015
- **Date / auditor:** 2026-11-28 / PIF Guardian
- **Approved governance baseline:** fceb0e51750eb06ee9f6f18652f7c43f18d11585
- **Audited branch / worktree:** task/016-privacy-security / `.worktrees/task-016-privacy-security`
- **Audited base:** 39cf614855cee5d36a8a3132ba80aace3fdadbcb (same as current local main)
- **Governance branch:** governance/task-016-g1
- **Disposition:** VERIFIED for correction of the reviewed planning findings; G1 PASS after subsequent explicit Product Owner approval (CHG-019, EVID-024). The initial readiness finding and approval sequence are distinguished below. No implementation/runtime verification or task acceptance is claimed.
- **Scope authority:** ADR-003 / CHG-017; prior evidence EVID-022; this review EVID-023 / CHG-018; subsequent plan approval EVID-024 / CHG-019.

## Exact artifacts and review boundary

- Plan: `docs/superpowers/plans/2026-11-28-task-016-privacy-security.md`, uncommitted, SHA-256 `a7fd8df78d2dbbec7fd79b631e1e2f358c35eb100c9e319aa59be348fe87ecbe`.
- Delivery: `.pif/inbox/TASK-016-privacy-security-delivery.md`, uncommitted, SHA-256 `ce9ca9ee6af811287e1ece9c1badc2e647cc2700c72f05e6022b1dbd28768b22`.
- Independently read both artifacts in full, prior AUD-029 findings and canonical TASK-016 records; checked ADR-003 and `docs/profile-settings.md:61-71` procedure references.
- Independently checked Git status, base, main-relative log/stat and linked-worktree metadata. Only the two expected G1 documents are untracked in the task worktree; no tracked implementation delta or unrelated task commits were observed. Existing authorized source findings in AUD-029 remain bound to this unchanged source revision.
- The new browser-test harness reuse claims are Engineer-REPORTED; Guardian did not expand the authorized source list to read tests or run them. The plan's named integration scenarios are reviewed as proposed verification, not executed evidence. No new source/SQL reads, tests, remote operations, installations or graph regeneration were needed for this documentary delta review.

## AUD-029 correction closure (plan level only)

| Finding | Corrected contract | Assessment |
| --- | --- | --- |
| R1: refreshUser can resolve before auth.user hydration | Plan section 3 subscribes to the session snapshot and keys the query by user, stable factor signature and assurance. The later factor/assurance change changes the query key instead of relying on immediate invalidation alone. Invalidations remain for unchanged-key count updates. Section 6 adds deliberately delayed auth-user hydration and backup-insert failure cases. | CLOSED at plan level. The design explicitly handles the timing gap exposed by inspected source. Correct signatures, subscriptions, cache behavior and timing still require G2/G3 verification. |
| R2: filtered zero is not necessarily a query error | Section 4 distinguishes missing factors, no verified TOTP, verified TOTP plus AAL2, verified TOTP plus insufficient/unknown assurance, and query errors. Untrusted counts display Unavailable; actual errors retry without stale values. Section 6 specifies verified-factor/AAL1 with zero rows and HTTP 200, separately from a genuine count failure/recovery. | CLOSED at plan level. No weakening of RLS, grants or assurance is proposed. Live table privileges and runtime success remain UNKNOWN until applicable evidence is produced. |
| R3: helper tests do not establish integration behavior; G4 incomplete | Section 6 names browser integration cases for delayed hydration, failed backup insertion, count retry, filtered zeros, user switch and both Manage destinations. Pure tests are explicitly supporting only. G4 references the existing concrete storage/privacy/account procedures and records historical device-row semantics from ADR-003. | CLOSED at plan level. The implementation delivery must report actual case results and any skips/failures, rather than treating this plan or mocks as live backend acceptance. |

There are no remaining mandatory technical planning corrections in this reviewed revision. This is a risk-proportional G1 finding, not a guarantee that the future implementation will be correct. Informational card behavior does not replace server authorization. Recent-device activity remains distinct from live sessions, as approved in ADR-003.

## Approved scope and delivery conditions

The proposed file set is bounded to settings helpers/hooks/card, existing settings routes and i18n provider, and focused settings unit/browser tests. The plan preserves the existing 2FA flow and BFF, retains historical devices, and excludes new dependencies, migrations, RPCs, Netlify functions and remote/deployment operations. Plan and delivery correctly cite ADR-003 as strategic scope approval without claiming final plan approval or runtime success.

The implementation must preserve the original count contract: unused backup codes for the authenticated user; device rows for that user with last activity within 30 days; no cross-user results. Verify it during G2/G3 along with the plan's freshness/assurance/error cases. The missing-functions/screens claims and full existing screen correctness remain REPORTED where Guardian has not inspected/verified them.

At G3, Engineer must execute the focused checks promised in section 7 and supply exact commands, results and revision-bound evidence. In particular, a pure-helper test is not a replacement for the promised browser integration cases. Report failures or unavailable prerequisites accurately. G4 remains direct Product Owner verification; none is presumed. Previously approved authorization is sufficient for the listed read-only Guardian evidence inspection and scope decision; it does not authorize additional remote operations.

## Quality gates

| Gate | Result | Reason |
| --- | --- | --- |
| G0 | PASS | Linked task worktree and branch at clean source base, only expected uncommitted G1 artifacts |
| G1 technical review | READY | R1-R3 resolved in the reviewed plan, ADR-003 scope respected |
| G1 formal gate | PASS | Subsequent direct PO approval "Aprobado" of this unchanged hashed plan; CHG-019 / EVID-024 |
| G2-G5 | NOT_RUN | No implementation, technical tests, human verification or delivery-readiness review |
| G6 | N/A | Deployment excluded |

## Memory and next step

Record this readiness finding and its exact artifact hashes in the canonical TASK-016 map (CHG-018, EVID-023). Preserve ADR-003 scope approval and AUD-029 source evidence/history. TASK-016/FR-015 remain IN_PROGRESS. Project-wide historical snapshot/Graphify discrepancies are not recertified or silently erased by this scoped review. No final merge or closure readiness is issued.

At initial audit delivery, Product Owner approval of this exact plan was pending. The subsequent explicit approval below now records G1 PASS and authorizes Engineer to implement the approved plan. Any material scope/plan change must be reviewed accordingly. No push, PR, merge or deployment authorization is implied.

## Subsequent Product Owner approval — 2026-11-28

The Product Owner answered **"Aprobado"** to Guardian's explicit question asking approval of the corrected plan for Engineer implementation. Guardian rechecked that the plan and delivery hashes above, source base and two-file uncommitted G1 status were unchanged. **G1 is now PASS** (CHG-019, EVID-024). This closes the approval-only blocker; it does not assert implementation or test success. Engineer may implement and run the declared G3 checks, update the same delivery file with actual evidence, commit the coherent implementation/delivery and submit a G2/G3 handoff. Guardian remains the independent auditor. No additional remote operation is authorized.

Before any owner merge, verify canonical .pif reconciliation and arrange authorized cleanup of merged local worktrees/branches.

```text
[HANDOFF → PIF ENGINEER | AUD-030 — G1 READY]
Task: TASK-016 (privacy-security) | Branch: task/016-privacy-security | Audited: .worktrees/task-016-privacy-security (uncommitted G1, base 39cf614)
Plan: docs/superpowers/plans/2026-11-28-task-016-privacy-security.md
Plan SHA-256: a7fd8df78d2dbbec7fd79b631e1e2f358c35eb100c9e319aa59be348fe87ecbe
Audit report: .worktrees/governance-task-016-g1/.pif/handoffs/TASK-016-guardian-audit-g1-ready-39cf614.md
Gates: G0 PASS | G1 PASS (PO approved; CHG-019 / EVID-024) | G2-G5 NOT_RUN | G6 N/A
Action required: PO approval is recorded. Implement this exact plan within ADR-003; execute the declared G3 and integration checks, update the delivery with actual evidence, and submit G2/G3. No push/PR/deploy authorization is implied.
```
