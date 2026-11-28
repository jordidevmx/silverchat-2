# Engineer → Guardian Delivery Submission

- **Task ID:** `TASK-016` (`FR-015`)
- **Stage:** `G2/G3 IMPLEMENTATION` (F01–F06 G4 corrections from `AUD-032`)
- **Plan reference:** `docs/superpowers/plans/2026-11-28-task-016-privacy-security.md` (§11 updated for the approved correction scope)
- **Worktree / Branch:** `.worktrees/task-016-privacy-security` (`task/016-privacy-security`, base `main` @ `39cf614855cee5d36a8a3132ba80aace3fdadbcb`)
- **Commit SHA(s):** `7b31d444512dd59e220803c5a8b2616fafe3400b` (G4 UI/localization corrections)
- **Claim status:** `REPORTED` (until independently audited by PIF Guardian)
- **Authority:** `ADR-003`, `CHG-019`/`EVID-024` (plan), `CHG-021`/`EVID-026` (owner-approved G4 correction scope)

## Requested behavior and scope

Preserve C1/C2 corrections and implement the six owner-approved G4 corrections: themed responsive summary rows, `Not set up`/`Sin configurar` display copy with internal unknown/error states preserved, authenticator/backup dialog spacing with Cancel-left/Verify-right, complete dynamic localization, successful-disable confirmation auto-dismissed after three seconds, and Danger zone with trash icon plus deletion-dialog spacing. No new dependencies, migrations, RPCs, backend/authorization changes, remote delivery or task acceptance.

## Changes made

- `src/features/settings/components/SecuritySummaryCard.tsx` — themed grid rows with separate icon/label/value/link, `data-status` kept internal, both Manage links.
- `src/styles/settings.css` — scoped summary/dialog/danger-zone rules using existing tokens (`--neon`, `--primary`, `--destructive`, `--ease-out`, `--duration-fast`), narrow-screen stacking and reduced-motion handling.
- `src/features/settings/hooks/securitySummary.ts` — unavailable display value is `Not set up`; internal `status: "unavailable"` and assurance behavior unchanged.
- `src/routes/settings.security.tsx` — localized copy, spaced `security-dialog-*` sections, Cancel-left/Verify-right footer, successful-disable confirmation with cleaned-up 3 s timer.
- `src/features/settings/hooks/useSecuritySettings.ts` — localized notices/errors and `disableSucceeded` flag; invalidation and 2FA flows unchanged.
- `src/app/providers/i18n-provider.tsx` — Spanish keys for all affected strings.
- `src/routes/settings.account.tsx` — Danger zone heading with trash icon; single Delete account action.
- `src/features/settings/components/DeleteAccountModal.tsx` — scoped spacing and ordered footer; DELETE guard unchanged.
- `tests/settings.test.ts`, `tests/security-summary-browser.mjs`, `tests/settings-browser.mjs` — updated and expanded regressions.

## Checks and evidence

| Check | Command | Result |
|---|---|---|
| Biome (changed files) | `pnpm exec biome check <changed files>` | `PASS`, no fixes applied |
| Typecheck | `pnpm typecheck` | `PASS` |
| Unit tests | `pnpm test:settings` | `PASS` 12/12 (5 existing + 7 summary) |
| Focused browser suite | `UI_BASE_URL=http://127.0.0.1:5175 node tests/security-summary-browser.mjs` on isolated Vite with disposable `VITE_*` values and mocked BFF/Supabase | `PASS` — 15 cases: 10 prior C1/C2/assurance/invalidation cases plus responsive 375 px layout separation, dynamic `en`→`es` screen/dialog localization, 3 s disable confirmation auto-dismiss, no confirmation on disable failure, Danger zone + deletion dialog footer |
| Full settings browser suite | `node tests/settings-browser.mjs` | `BLOCKED` (pre-existing `/^Chats$/` timeout, reproduced on unchanged `main` in `AUD-031`); not changed here |
| G4 human verification | Plan §6 + §11 steps | `NOT_RUN` / owner-confirmed unaffected checks preserved; corrected exceptions need fresh confirmation |
| Remote DB/deploy | — | `N/A` |

Missing-data investigation (F02): the owner-visible `Unavailable` state can arise from missing hydrated factors, insufficient AAL2 assurance, or a missing exact count header. No live account data was inspected; the implementation keeps these paths distinct and never turns them into zero or a disabled-2FA claim. Diagnostics contain no tokens, authenticator material or personal data.

## Risks / open gates

- Live RLS runtime privileges and exact-count header exposure remain `REPORTED`/`UNKNOWN`; no remote DB query was made.
- Browser locale case switches via the app's language selector with SPA navigation; it verifies mounted screens and newly opened dialogs, not a simulated in-place language change while a dialog stays open.
- Full settings suite remains blocked by the unrelated `/chats` heading timeout.
- Canonical `.pif/` reconciliation is Guardian-owned; G4 reconfirmation and acceptance pending.

## Requested Guardian action

Audit F01–F06 implementation and the preserved C1/C2 regressions, then relay the §11 reconfirmation steps to the Product Owner. No acceptance, push, PR or merge readiness is claimed.

---

## Mandatory Copy-Paste Handoff Block (include in chat reply to Product Owner)

```text
[HANDOFF → PIF GUARDIAN | G2/G3 IMPLEMENTATION]
Audit TASK-016 (privacy-security) F01–F06 corrections on branch task/016-privacy-security at commit 7b31d444512dd59e220803c5a8b2616fafe3400b (worktree .worktrees/task-016-privacy-security).
Delivery: .pif/inbox/TASK-016-privacy-security-delivery.md
```
