# Engineer → Guardian Delivery Submission

- **Task ID:** `TASK-016` (`FR-015`)
- **Stage:** `G2/G3 IMPLEMENTATION`
- **Plan reference:** `docs/superpowers/plans/2026-11-28-task-016-privacy-security.md` (G1 PASS, `AUD-030` / `EVID-024`)
- **Worktree / Branch:** `.worktrees/task-016-privacy-security` (`task/016-privacy-security`, base `main` @ `39cf614855cee5d36a8a3132ba80aace3fdadbcb`)
- **Commit SHA(s):** `1866019580f90a9215565f15892e1fa2891fde35`
- **Claim status:** `REPORTED` (until independently audited by PIF Guardian)
- **Scope authority:** `ADR-003` / `CHG-017` / `EVID-022`; plan approval `CHG-019` / `EVID-024`

## Requested behavior and scope

Complete only real Prompt 15 gaps: a read-only four-check security summary card (2FA, backup codes, email verified, active devices) on `/settings/security`, S1 navigation order, assurance-aware counts, and focused tests. No Fase 2 features, app lock/PIN/biometrics/passkeys, per-device sign-out, device-row deletion, migrations, RPCs, Netlify Function, dependencies, remote DB operations, deployment, push, PR or merge.

## Changes made

New files:
- `src/features/settings/hooks/securitySummary.ts` — pure factor-state/signature helpers, composite query key and the assurance-aware decision table.
- `src/features/settings/hooks/useSecuritySummary.ts` — `useQuery` with composite key `[security-summary, user.id, factorSignature, assurance]`, `useSyncExternalStore(subscribeSession, getSessionSnapshot)` for AAL state, user-scoped counts, `staleTime: 30_000`.
- `src/features/settings/components/SecuritySummaryCard.tsx` — read-only card with `QueryState`, `useI18n`, indicator glyphs and two Manage links (`/settings/devices`, `/settings/account`).
- `tests/security-summary-browser.mjs` — focused browser suite reused from the settings harness.

Modified files:
- `src/routes/settings.security.tsx` — card rendered before the existing 2FA section.
- `src/features/settings/hooks/useSecuritySettings.ts` — invalidate `["security-summary"]` after successful transitions and the backup-insert recovery branch.
- `src/features/settings/hooks/useSettingsDialogActions.ts` — invalidate `["security-summary"]` after revoking other devices.
- `src/app/providers/i18n-provider.tsx` — Spanish strings for new labels; English keys unchanged.
- `src/routes/settings.tsx` — S1: Security between Account and Devices.
- `tests/settings.test.ts` — six pure helper tests.
- `tests/settings-browser.mjs` — count mocks with `content-range`, gates for delayed auth hydration, and summary assertions appended.

Implementation note: count queries use `.select("id", { count: "exact" })` with `count ?? data.length` fallback instead of `head: true`; the mocked browser Supabase client did not expose `content-range` counts for HEAD requests. The user-scoped count contract and four indicators are preserved.

## Checks and evidence

| Check | Command / procedure | Result | Evidence |
|---|---|---|---|
| Lint/format changed files | `pnpm exec biome check <11 changed files>` | `PASS` | `Checked 11 files in 22ms. No fixes applied.` |
| Typecheck | `pnpm typecheck` (`tsc -b`) | `PASS` | exit 0 |
| Settings unit tests | `pnpm test:settings` | `PASS` | 12 tests, 12 pass, 0 fail; 6 new summary tests |
| Focused browser integration | `UI_BASE_URL=http://127.0.0.1:5175 node tests/security-summary-browser.mjs` against isolated Vite dev server with disposable `VITE_SUPABASE_URL=https://supabase.test`, `VITE_SUPABASE_ANON_KEY`, `VITE_TURNSTILE_SITE_KEY` | `PASS` | 8 PASS lines: baseline; AAL1 filtered zero → Unavailable; AAL2 counts → Saved + device count; delayed auth hydration; failed backup insert → Enabled + Not set up; failed counts no stale value/recovery; both Manage links; user switch isolation |
| Full settings browser suite | `UI_BASE_URL=http://127.0.0.1:5175 node tests/settings-browser.mjs` | `BLOCKED` (pre-existing) | Timeout waiting for heading `/^Chats$/` at `visit("/chats")` after 9 earlier PASS steps. Reproduced identically on clean `main` `39cf614` in a detached baseline worktree at the same step. Not caused by this task. |
| G4 human verification | Plan §6 seven steps | `NOT_RUN` | Requires direct Product Owner confirmation |
| Remote DB / migrations / deploy | — | `N/A` | Not authorized, not performed |

## Human verification needed (`G4`)

Not performed; never mark `PASS` without PO confirmation. Plan §6 steps: navigation order in `en`/`es`; card states with 2FA off/on and failure-to-save; both Manage links; sign-out-others row retention semantics from ADR-003; concrete `docs/profile-settings.md` procedures for historical screens; AAL1/error behavior.

## Risks / open gates

- Live table privileges and RLS runtime success remain `UNKNOWN`/`REPORTED`; no remote DB query was made.
- Browser count-failure case verifies no stale value plus recovery; React Query automatic retries prevented isolating the human-facing error state before recovery. The error branch is covered by pure tests and code review, not by a dedicated browser assertion.
- Canonical `.pif/` records still describe `StorageScreen` as pending; Guardian reconciliation required.
- Full `settings-browser.mjs` remains blocked by a pre-existing `/chats` heading timeout on `main`; the new behavior is covered by the focused suite instead.
- G4 and final acceptance remain pending; no push/PR/merge authorization is implied.

## Requested Guardian action

Audit the G2/G3 implementation evidence against the approved plan and ADR-003. Confirm the reported pre-existing browser-suite blocker and the count-query implementation note. No task acceptance or merge readiness is claimed.

---

## Mandatory Copy-Paste Handoff Block (include in chat reply to Product Owner)

```text
[HANDOFF → PIF GUARDIAN | G2/G3 IMPLEMENTATION]
Audit TASK-016 (privacy-security) on branch task/016-privacy-security at commit 1866019580f90a9215565f15892e1fa2891fde35 (worktree .worktrees/task-016-privacy-security).
Delivery: .pif/inbox/TASK-016-privacy-security-delivery.md
```
