# Engineer → Guardian Delivery Submission

- **Task ID:** `TASK-016` (`FR-015`)
- **Stage:** `G2/G3 IMPLEMENTATION` (D01–D04 follow-up from `AUD-034`)
- **Plan reference:** `docs/superpowers/plans/2026-11-28-task-016-privacy-security.md` (§13 added)
- **Worktree / Branch:** `.worktrees/task-016-privacy-security` (`task/016-privacy-security`, base `main` @ `39cf614855cee5d36a8a3132ba80aace3fdadbcb`)
- **Commit SHA(s):** `d504c4fdae73bc25d52c31b4d55cdaffadfec05f` (D01–D04 follow-up)
- **Claim status:** `REPORTED` (until independently audited by PIF Guardian)
- **Authority:** `ADR-003`; `CHG-019`/`EVID-024`, `CHG-021`/`EVID-026`, `CHG-022`/`EVID-027`, `CHG-023`/`EVID-028`; direct owner G4 feedback in `AUD-034`

## Requested behavior and scope

Preserve C1/C2 and every earlier correction; implement owner-approved D01–D04 only. No new dependency, migration, RPC, backend/authorization change, remote delivery or acceptance. The owner-scoped `devices_select_own` RLS policy (no AAL2 clause) is the verified contract for device independence; AAL2-only backup-code policies remain untouched.

## modern-web-guidance workflow (executed before UI work)

Searches (`2026_11_10-47b4c80e`): `animate circular progress`, `confirmation modal dialog`. Retrieved and read in full: `progress-ring`, `dialog`, `html`, `accessibility` (`/tmp/mwg-guide-115108-1795908110365.md`). Applied guidance: semantic `<progress>` as the single source of truth with themed `conic-gradient`, `background-clip: border-area` plus a `mask-image` fallback, and **separate** engine-specific rules for hiding native bars because one unsupported selector in a list invalidates the whole rule; native dialog naming with `aria-labelledby` instead of a duplicated visible heading; visible focus and whole-row native links.

## Changes made

- `useSecuritySummary.ts` — always issues the owner-scoped device count query; backup counts remain AAL2/verified-factor gated.
- `securitySummary.ts` — derives `activeDevices` only from its exact-count input, independent of factor metadata/assurance; null totals still stay `unavailable`, errors still use the shared retry path.
- `SecuritySummaryCard.tsx` — count only in the status badge; bold normal-foreground localized `Manage` / `Gestionar` below `Active devices` / `Dispositivos activos`; whole row stays one native link with trailing chevron.
- `settings.css` — auto-width themed count badge, normal-foreground Manage styling, and separate native-progress hiding rules; static centered check with only the conic-gradient ring depleting.
- `modal.tsx` / `motion-overlay.tsx` — optional `labelledBy` so a dialog can be named by its single visible message without rendering a duplicate heading; all other dialogs unchanged.
- `SecuritySuccessDialog.tsx` — no duplicate `<h2>`, message between the check and `Done`, shared by enrollment completion and disable success; 3 s timer/ring synchronization and cleanup preserved.
- Tests — expanded unit and focused browser regressions for both data shapes, badge/Manage composition, one visible message, rendered ring screenshots, reduced motion and manual close.

## Checks and evidence

| Check | Command | Result |
|---|---|---|
| Biome (changed files) | `pnpm exec biome check <changed files>` | `PASS`, no fixes applied |
| Typecheck | `pnpm typecheck` | `PASS` |
| Unit tests | `pnpm test:settings` | `PASS` 14/14 |
| Focused browser suite | `UI_BASE_URL=http://127.0.0.1:5175 node tests/security-summary-browser.mjs` on isolated Vite, mocked BFF/Supabase, disposable `VITE_*` | `PASS` — 23 cases: previous C1/C2/assurance/count/invalidation/i18n/confirmation/deletion cases plus no-2FA and omitted-factor device counts, AAL1 backup-only untrust, count-once badge with bold Manage, 375/768/desktop + Spanish + dark-purple layout, no duplicate success heading, ring/check ordering, reduced-motion static ring, Done close |
| Rendered ring captures | `page.screenshot` clipped to the dialog at start / 1.3 s / 2.5 s → `/tmp/opencode/task016-ring-start.png`, `-mid.png`, `-end.png` | Inspected visually: only the outer ring depletes; check remains static and unobscured; no rectangular native bar; engine-specific hiding rules survive in CSSOM and native appearance is `none` |
| Dark accent capture | `/tmp/opencode/task016-ring-dark-purple.png`, `/tmp/opencode/task016-security-375-dark-purple.png`, `/tmp/opencode/task016-security-375-es.png` | Inspected visually: purple themed ring, normal-foreground `Gestionar`, count badge; no hardcoded green |
| Full settings browser suite | `node tests/settings-browser.mjs` | `BLOCKED` (pre-existing `/^Chats$/` timeout on `main`, reproduced in `AUD-031`) |
| G4 human verification | Plan §6/§11/§12/§13 steps | `NOT_RUN`; unaffected checks previously confirmed by owner, corrected exceptions need fresh confirmation |
| Remote DB/deploy | — | `N/A` |

## Risks / open gates

- Live RLS privileges and exact-count header exposure remain `REPORTED`/`UNKNOWN`; no remote DB query.
- Reduced motion intentionally keeps a static ring and the 3 s dismissal; visual depletion is skipped by user preference.
- Firefox/WebKit and live Staging rendering were not exercised; Chromium was the available target engine.
- Full suite remains blocked by an unrelated `/chats` timeout.
- Canonical `.pif/` reconciliation is Guardian-owned; G4 reconfirmation and acceptance pending.

## Requested Guardian action

Audit D01–D04 against the approved correction scope, preserving C1/C2 verification, and relay the §13 reconfirmation steps. No acceptance, push, PR or merge readiness is claimed.

---

## Mandatory Copy-Paste Handoff Block (include in chat reply to Product Owner)

```text
[HANDOFF → PIF GUARDIAN | G2/G3 IMPLEMENTATION]
Audit TASK-016 (privacy-security) D01–D04 follow-up on branch task/016-privacy-security at commit d504c4fdae73bc25d52c31b4d55cdaffadfec05f (worktree .worktrees/task-016-privacy-security).
Delivery: .pif/inbox/TASK-016-privacy-security-delivery.md
```
