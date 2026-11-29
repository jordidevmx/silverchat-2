# TASK-016 — Corrected G1 Review (AUD-029)

- **Project / task / requirement:** SilverChat / TASK-016 (privacy-security) / FR-015
- **Date / role:** 2026-11-28 / PIF Guardian
- **Approved governance baseline:** fceb0e51750eb06ee9f6f18652f7c43f18d11585
- **Audited branch / base:** task/016-privacy-security / 39cf614855cee5d36a8a3132ba80aace3fdadbcb
- **Audited worktree:** `.worktrees/task-016-privacy-security`
- **Review scope:** Corrected uncommitted G1 plan and delivery against AUD-028 F1-F3; documentary/Git/graph review followed by explicitly authorized source/SQL inspection.
- **Status:** CHANGES REQUIRED; G1 BLOCKED on the remaining technical planning findings below. Owner scope confirmation and evidence-access permission are now resolved (CHG-017, ADR-003). No G1 implementation approval or task acceptance is issued.

## Record progression

This record began as an uncommitted documentary review while owner input was pending. The Product Owner subsequently answered "Si, te autorizo implementar ambos puntos" to the two enumerated requests (source-read permission and scope confirmation). Guardian performed those reads and records the final assessment below. Initial evidence-access limitations are preserved explicitly as historical observations, not current blockers. The authorization does not transfer implementation responsibility from Engineer or approve an unresolved plan.

## Exact artifacts reviewed

- `docs/superpowers/plans/2026-11-28-task-016-privacy-security.md` SHA-256: `924337b8ea00884ce3d780699098061d904bf4fbf00022c43d44b57923456206`.
- `.pif/inbox/TASK-016-privacy-security-delivery.md` SHA-256: `6ce11bdcd4d5aa0300c2a473371472dca1470266579f197bd81fbf74e0177001`.
- Prior audit: `.pif/handoffs/TASK-016-guardian-audit-g1-39cf614.md` on governance/task-016-g1, commit 40e5cd55db362995c24940498bf44cc9f14a3cb5.
- Current canonical manifest, FR-015 / TASK-016 entries, project documentation (`docs/authentication.md`, `docs/profile-settings.md`), and existing Graphify explain results for useSecuritySettings, useOtherDevicesConfirmation, useDeviceList and refreshSession.
- Task branch still equals main at 39cf614; only the two expected G1 files are untracked. GIT_DIR differs from GIT_COMMON_DIR; no superproject was reported. No implementation or unrelated branch commits were observed.

## Historical documentary assessment (before authorized source inspection)

The following table records the initial documentary stage. The final findings below supersede its pending-inspection limitations.

| Prior finding | Corrected plan | Guardian assessment |
| --- | --- | --- |
| F1: freshness unspecified | Section 4 adds explicit invalidations after security and other-device operations; names additional affected files; missing factors become Unavailable; query errors must hide stale values | The missing planning detail is supplied. Whether the described existing transitions and refresh sequence are correct remains REPORTED pending authorized source inspection. No runtime behavior is VERIFIED. |
| F2: read contract unresolved | Section 3 cites backup-code SELECT grants/AAL2 policy, device ownership policy/columns and an existing authenticated device read; device table-level grant remains UNKNOWN | Evidence references are substantially improved, with uncertainty preserved. Guardian has not read the cited SQL/source, so cannot independently verify their meaning or completeness. No remote query is requested or implied. |
| F3: verification incomplete | Section 6 names five tests, a checklist/evidence matrix and seven G4 steps; device-row acceptance deviation is explicit | The matrix and test targets are supplied. Tests on pure derivation/key helpers alone do not establish that actual mutations invalidate the mounted query or that query failures reach retryable UI. Clarify how focused verification exercises those connections, rather than only recomputing a helper with different inputs. G4 needs explicit link-navigation expectations; broad historical spot-check instructions should reference concrete procedures or prior current evidence. |

The changed section title and provenance now correctly distinguish Engineer-reported source findings from independent Guardian verification.

## Final independent findings after authorization

### R1 — Awaiting refreshUser does not await updated auth.user factors (MEDIUM; F1 remains open)

`src/lib/auth-provider.tsx:53-55` defines refreshUser as awaiting only refreshSession. Session notifications originate in `src/lib/auth.ts:73-109`, but the provider separately awaits `supabase.auth.getUser` and a profile read before `setUser` (`auth-provider.tsx:131-147`). The mutation paths call refreshUser at `useSecuritySettings.ts:68,90`. These source facts are VERIFIED at 39cf614.

**Inference / impact:** The corrected plan assumes invalidating immediately after refreshUser guarantees fresh factors. It does not establish that guarantee: a query can recompute with the old factors before the provider hydration finishes. The unchanged user-only query key does not document any later refetch when factors arrive. This is a concrete timing gap in the proposed plan, not an executed reproduction of the unimplemented feature.

**Correction:** Specify how the summary follows actual factor/auth readiness changes and avoids caching an earlier factor snapshot. Keep the solution within the declared file/scope boundaries, or explicitly list any necessary changes. Add a focused integration/browser test that deliberately delays auth-user hydration until after mutation/invalidation and verifies correct final Enabled/Not enabled and Saved states without reload. Pure-helper recomputation with already-fresh inputs cannot verify this ordering.

### R2 — RLS-hidden rows are not necessarily query errors (MEDIUM; F2 error-handling assumption)

The backup-code GRANT SELECT and ownership/AAL2 predicate are VERIFIED in `0004_auth_backup_codes.sql:13-20`. The restrictive MFA predicate at `:26-40` also gates device rows. Device ownership policy and columns are VERIFIED in the authorized portions of `0002_rls_policies.sql:183-197` and `0001_initial_schema.sql:65-76`; an existing authenticated device read is VERIFIED as source wiring in `hooks.ts:54-68`. Live table privileges/runtime success remain UNKNOWN; no remote catalog was inspected. F2's original request for revision-bound read-contract evidence is satisfied at this bounded source level.

The plan's G4 step 7 groups AAL1 with failed requests, while section 4 relies on throwing query errors to avoid false zero/Not set up states. PostgreSQL SELECT RLS can filter rows without producing a query error. Under an insufficient-assurance JWT, a successful zero count is therefore not sufficient evidence of no backup codes/devices. This follows from the inspected predicates and [PostgreSQL row-security semantics](https://www.postgresql.org/docs/current/ddl-rowsecurity.html); it is not a live DB observation.

**Correction:** Document how assurance/auth readiness is established before treating the count as authoritative, and how transitions/filtered results avoid false success. Do not weaken policies, create RPCs/migrations, or conflate zero with a privilege error. Cover an AAL1/unknown-assurance case with zero rows and no error, plus a genuine count failure and recovery. A generic QueryState error path alone does not cover the filtered-result case.

### R3 — Verify integration behavior and finish the G4 procedures (MEDIUM; F3 partially open)

The new acceptance matrix and explicit owner-approved row-retention deviation address the previous scope/coverage omission. However, tests 4 and 5 exercise pure derivation/key values, not the actual mutation/invalidation/provider timing or account transition. Identify focused integration coverage for R1/R2, including failure-to-save backup codes, retry recovery and absence of prior-user values. Do not add more helper-only assertions as a substitute.

The G4 steps should explicitly navigate both Manage links and state expected destinations. Replace the broad historical spot-check instruction with concrete referenced procedures/evidence and outstanding checks; preserve CON-004 and do not require blanket regression of accepted features. For sign-out-others, use the approved historical-row semantics and the documented refresh-token revocation boundary; a still-valid access JWT need not stop immediately (`docs/profile-settings.md:62`).

## Historical pending owner input (now resolved)

Two questions were submitted directly in this Guardian session:

1. Authorize read-only inspection of migrations `0001_initial_schema.sql`, `0002_rls_policies.sql`, `0004_auth_backup_codes.sql`, `0009_device_fingerprint.sql`, `20261119133500_devices_realtime.sql`, and source files `src/lib/auth.ts`, `src/lib/auth-provider.tsx`, `src/features/settings/hooks.ts`, `src/features/settings/hooks/useSecuritySettings.ts`, `src/features/settings/hooks/useSettingsDialogActions.ts`, without remote database access or modifications. The PIF initializer explicitly requires permission before Guardian reads application source. Engineer's reported permissions do not transfer automatically.
2. Confirm/correct the reported scope decisions: complete only real gaps; adapt to existing architecture; reuse the existing BFF instead of a new Netlify function; retain historical device rows when other sessions are revoked. Row retention changes the original final-checklist criterion and requires direct owner approval. Relaying the corrected plan does not itself approve those decisions or the plan.

No answer was available at the initial documentary stage. Both requests were then confirmed directly by the Product Owner in this Guardian session; record those decisions as USER_APPROVED through ADR-003 / CHG-017, not as implementation verification or final plan approval.

## Gates and boundaries

| Gate | Result | Basis |
| --- | --- | --- |
| G0 | PASS | Independently rechecked task isolation and unchanged base |
| G1 | BLOCKED | Scope confirmed and authorized source check completed; R1-R3 corrections and explicit corrected-plan approval outstanding |
| G2-G5 | NOT_RUN | No implementation, technical tests, human verification or delivery-readiness evaluation |
| G6 | N/A | Deployment excluded from this task plan |

At the initial documentary stage no application/SQL source was read. After authorization, Guardian read the five listed source files, migrations 0004/0009/20261119133500, and the cited sections of 0001/0002 in the task worktree. No tests or remote database operations ran, and no Engineer files were edited. The public [React effect documentation](https://react.dev/reference/react/useEffect) and PostgreSQL row-security documentation were consulted to cross-check asynchronous-effect and SELECT-filtering semantics. No new UI, API or dependency design was implemented. Graphify was not regenerated. Its earlier explain command updated a tracked query timestamp as a side effect; the exact observed timestamp change was restored with a concurrent-change guard, leaving main clean. No graph artifacts are part of this audit deliverable.

Canonical records now record the approved TASK-016 scope and this bounded source review (ADR-003, CHG-017, EVID-022). TASK-016/FR-015 remain IN_PROGRESS; the prior project-wide snapshot and Graphify metric discrepancies are not claimed fully reconciled. This review does not clear task closure or final merge readiness. Before any owner merge, reconcile canonical .pif records and coordinate authorized cleanup of merged worktrees/branches.

## Next action

Engineer: correct R1-R3 in the same uncommitted plan/delivery and resubmit G1, referencing the now-confirmed scope decisions in ADR-003. Guardian will recheck the corrected plan. Implementation must wait for explicit approval of the final plan.

```text
[HANDOFF → PIF ENGINEER | AUD-029 — CHANGES REQUIRED]
Task: TASK-016 (privacy-security) | Branch: task/016-privacy-security | Audited: .worktrees/task-016-privacy-security (corrected uncommitted G1, base 39cf614)
Audit report: .worktrees/governance-task-016-g1/.pif/handoffs/TASK-016-guardian-audit-g1-revised-39cf614.md
Gates: G0 PASS | G1 BLOCKED | G2-G5 NOT_RUN | G6 N/A
Action required: Resolve R1 auth-factor hydration ordering, R2 AAL/RLS-filtered zero-count handling, and R3 integration tests/G4 procedures. Scope and source-read permission are USER_APPROVED (ADR-003); resubmit G1 and do not implement before explicit plan approval.
```
