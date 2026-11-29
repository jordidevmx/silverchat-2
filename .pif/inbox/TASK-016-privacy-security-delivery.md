# Engineer → Guardian Delivery Submission

- **Task ID:** `TASK-016` (`FR-015`)
- **Stage:** `G2/G3 IMPLEMENTATION` (narrow C3 correction from `AUD-035`)
- **Plan reference:** `docs/superpowers/plans/2026-11-28-task-016-privacy-security.md` (§14 added)
- **Worktree / Branch:** `.worktrees/task-016-privacy-security` (`task/016-privacy-security`, base `main` @ `39cf614855cee5d36a8a3132ba80aace3fdadbcb`)
- **Commit SHA(s):** `53254c5f07e28e968ef77b60ab5c317d24892e60` (C3 assurance correction)
- **Claim status:** `REPORTED` (until independently audited by PIF Guardian)
- **Authority:** `ADR-003`; `CHG-019`/`EVID-024`, `CHG-021`/`EVID-026`, `CHG-022`/`EVID-027`, `CHG-023`/`EVID-028`, `CHG-024`/`EVID-029`; direct owner G4 PASS recorded by Guardian

## Requested behavior and scope

Preserve C1/C2, D02–D04 and the owner's G4 PASS; apply only the C3 assurance correction from `AUD-035`. The effective device contract is `devices_select_own` (0002, ownership) composed with the `AS RESTRICTIVE FOR ALL mfa_assurance_required` policy (0004): `auth_mfa_satisfied()` allows reads only with AAL2 or when no verified server-side factor exists. Restrictive policies filter rows silently, so an exact-count `0` can describe visible rows only. No policy, migration, RPC, dependency, backend or authorization change; no remote delivery or acceptance.

## modern-web-guidance workflow (executed before UI work)

Searches (`2026_11_10-47b4c80e`): `animate circular progress`, `confirmation modal dialog`. Retrieved and read in full: `progress-ring`, `dialog`, `html`, `accessibility` (`/tmp/mwg-guide-115108-1795908110365.md`). Applied earlier and preserved here: semantic `<progress>` with themed conic-gradient ring and mask fallback, separately valid native-bar hiding rules, `aria-labelledby` naming of one visible success message, whole-row native links and visible focus. This narrow correction adds no new UI mechanism.

## Changes made

- `securitySummary.ts` — the device exact total is authoritative only under the complete effective contract (AAL2, or loaded factor state `none`/`unverified` that establishes no verified factor). A verified factor at AAL1, or unknown metadata at AAL1, stays `Not set up`; a filtered zero is never a real total. Corrected comments.
- `useSecuritySummary.ts` — device querying stays independent of 2FA setup; corrected the misleading owner-policy-only comment and kept null/error handling.
- `tests/settings.test.ts` — replaced the incorrect AAL1-zero expectation; added regressions for verified/AAL1 filtered zeros, omitted metadata at AAL1 vs AAL2, and a real AAL2 zero.
- `tests/security-summary-browser.mjs` — mock models restrictive filtering with an exact-count zero while owned rows exist; asserts the query still runs, no zero/total is rendered, then AAL2 restores the exact count. Prior C1/C2, no-2FA, user-switch and D02–D04 cases retained.
- Plan §14 and this delivery record the corrected authorization contract and G2/G3 evidence.

## Checks and evidence

| Check | Command | Result |
|---|---|---|
| Biome (changed files) | `pnpm exec biome check <changed files>` | `PASS`, no fixes applied |
| Typecheck | `pnpm typecheck` | `PASS` |
| Unit tests | `pnpm test:settings` | `PASS` 16/16 |
| Focused browser suite | `UI_BASE_URL=http://127.0.0.1:5175 node tests/security-summary-browser.mjs` on isolated Vite, mocked BFF/Supabase, disposable `VITE_*` | `PASS` — 23 cases, including new filtered-AAL1 zero regression (no `0`/authoritative total, query still made) and AAL2 exact-count restoration; prior no-2FA, omitted-at-AAL2, missing-header, C1 retry, user-switch, badge/Manage, single-message and ring cases remain green |
| Rendered captures | Previously generated `/tmp/opencode/task016-ring-*.png`, `/tmp/opencode/task016-security-375*.png` | Inspected in `AUD-034`/`AUD-035`; not regenerated because this correction does not alter visuals, and the owner recorded G4 PASS |
| Full settings browser suite | `node tests/settings-browser.mjs` | `BLOCKED` (pre-existing `/^Chats$/` timeout on `main`, reproduced in `AUD-031`) |
| G4 human verification | Owner confirmation in `AUD-035` | `PASS / USER_APPROVED` for the UI/flows already inspected; this technical correction does not change their scope |
| Remote DB/deploy | — | `N/A` |

## Risks / open gates

- Live RLS privileges and exact-count header exposure remain `REPORTED`/`UNKNOWN`; no remote DB query. The client decision follows the checked-in contract without claiming live execution.
- Unknown client factor metadata at AAL1 intentionally remains uncertain until AAL2 or authenticated hydration establishes the server-side factor state.
- Reduced motion intentionally keeps a static ring and the 3 s dismissal; Firefox/WebKit and live Staging were not exercised.
- Full suite remains blocked by an unrelated `/chats` timeout.
- Canonical `.pif/` reconciliation remains Guardian-owned; formal task acceptance and next-step readiness are not claimed.

## Requested Guardian action

Audit the narrow C3 correction against `AUD-035`, preserving the verified D02–D04 scope and recorded G4 PASS, and confirm the revised G2/G3 evidence. No acceptance, push, PR or merge readiness is claimed.

---

## Mandatory Copy-Paste Handoff Block (include in chat reply to Product Owner)

```text
[HANDOFF → PIF GUARDIAN | G2/G3 IMPLEMENTATION]
Audit TASK-016 (privacy-security) C3 assurance correction on branch task/016-privacy-security at commit 53254c5f07e28e968ef77b60ab5c317d24892e60 (worktree .worktrees/task-016-privacy-security).
Delivery: .pif/inbox/TASK-016-privacy-security-delivery.md
```
