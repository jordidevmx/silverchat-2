# TASK-016 — Privacy & Security wiring gaps (G1 plan, revised after AUD-029)

- **Task:** `TASK-016` (`FR-015`) — Prompt 15, `.roadmap/15-privacy-security.md`
- **Stage:** `G1 PLAN` (resubmission; awaiting explicit Product Owner approval; no implementation before approval)
- **Worktree / branch:** `.worktrees/task-016-privacy-security` (`task/016-privacy-security`, base `main` @ `39cf614855cee5d36a8a3132ba80aace3fdadbcb`)
- **Audits addressed:** `AUD-028` (F1–F3), `AUD-029` (R1–R3) — `.worktrees/governance-task-016-g1/.pif/handoffs/TASK-016-guardian-audit-g1-revised-39cf614.md`
- **Confirmed scope:** `ADR-003` (`APPROVED`, strategic scope only) / `CHG-017` / `EVID-022` — scope decisions are now `USER_APPROVED`; this does **not** approve the plan or verify implementation.
- **Claim status:** `REPORTED` until independently audited by PIF Guardian

## 1. Problem, scope and decision provenance

Governance records mark `TASK-016` as `IN_PROGRESS` and describe `SecuritySummaryCard`/`useSecuritySummary` and `StorageScreen`/`useStorageUsage` as remaining. Authorized inspection shows most of Prompt 15 is already implemented in the brownfield application. The task is a **gap-completion pass**, not a re-implementation.

`ADR-003` approves, as strategic scope only: (1) complete only real gaps; (2) adapt the locked spec to existing routes/hooks and custom i18n; (3) reuse the existing BFF `logout-all` instead of a new Netlify Function; (4) retain historical `devices` rows after revoking other sessions, superseding the original “only current device appears” criterion. The ADR explicitly states that `devices.last_active_at` within 30 days denotes recent activity, **not** an authoritative live-session count, and that existing access JWTs may remain usable until expiry after refresh-token revocation (`docs/profile-settings.md:62`).

Explicitly **out of scope**: Fase 2 features, app lock/PIN/biometrics/passkeys, per-device sign-out, device-row deletion, new migrations/RPCs/dependencies/Netlify Function, remote DB operations, deployment, push, PR and merge. Guardian-verified source facts in `AUD-029` are cited as such; all runtime behavior remains unverified until G3/G4.

## 2. Reported current state (provenance)

Engineer-reported source findings at base `39cf614`; Guardian independently verified the artifacts, Git state, Graphify observations and the enumerated source/SQL files listed in `AUD-029`. No runtime behavior is `VERIFIED`.

| Area | Engineer-reported finding | Evidence |
|---|---|---|
| Storage usage | Wired: RPC `get_my_storage_usage`, paginated per-bucket `file_uploads`, `app_config` soft indicator | `routes/settings.storage.tsx:5-52`, `hooks.ts:132-165` |
| Devices / sign-out-all | Wired: list, fingerprint badge, confirmation → `signOutOtherDevices()` → `authApi("logout-all", { scope: "others" })` | `routes/settings.devices.tsx:20-84`, `useSettingsDialogActions.ts:33-42`, `lib/auth.ts:127-128` |
| Account / blocked / visibility / receipts | Already wired | `routes/settings.account.tsx`, `settings.privacy.blocked.tsx`, `settings.privacy.visibility.tsx`, `settings.privacy.tsx` |
| 2FA section | Exists with enrollment, backup-code generation/download/copy and disable; **no summary card** | `routes/settings.security.tsx:9-172`, `useSecuritySettings.ts:13-144` |
| Settings index | Security entry exists but after Notifications, not between Account and Devices (S1) | `routes/settings.tsx:22-31` |
| i18n | `useI18n()` maps Spanish strings, English keys fall back; `Security: "Seguridad"` exists | `app/providers/i18n-provider.tsx:17-29,267,274` |

Guardian-verified timing facts used by §3: `refreshUser()` awaits only `refreshSession()` (`auth-provider.tsx:53-55`); `refreshSession()` updates the snapshot and notifies listeners (`lib/auth.ts:73-109`); the provider separately awaits `supabase.auth.getUser()` and a profile read before `setUser()` (`auth-provider.tsx:131-147`); `useAuth()` context does **not** expose `aal` (`auth-provider.tsx:252-277`).

## 3. R1 — factor/assurance freshness without hydration races

**Problem.** Invalidating immediately after `refreshUser()` can recompute with old `auth.user.factors`, because `setUser()` happens later in the provider effect. The previous user-only query key provided no later refetch when fresh factors arrived.

**Solution (within declared files).**

1. `useSecuritySummary()` subscribes to the auth snapshot with `useSyncExternalStore(subscribeSession, getSessionSnapshot)` (`lib/auth.ts:22-30`) to observe `aal` changes, and reads `user.factors` from `useAuth()`.
2. The query key is `["security-summary", user?.id, factorSignature, assurance]`, where `factorSignature` is a stable string derived from `user?.factors` (`"unavailable" | "none" | "verified:<factorId>" | "unverified:<ids>"`) and `assurance` is `snapshot?.aal === "aal2" ? "aal2" : "aal1-or-unknown"`. A factor or assurance change **changes the key**, so React Query refetches with fresh inputs when provider hydration completes — no dependence on invalidation ordering.
3. Explicit `invalidateQueries({ queryKey: ["security-summary"] })` is still added in `useSecuritySettings.ts` after successful transitions (including the backup-code-insert failure branch) and in `useSettingsDialogActions.ts` after `signOutOtherDevices()` succeeds, to refresh counts that do not change the key.
4. `staleTime: 30_000` and `refetchOnWindowFocus` remain backstops only.
5. Failure-to-save backup codes (`useSecuritySettings.ts:61-70`) leaves TOTP enabled with zero codes: the factor signature changes, the card refetches and shows `Enabled` + `Not set up`, never a false `Saved`; the existing error message stays visible.

**Files additionally affected:** `src/features/settings/hooks/useSecuritySettings.ts`, `src/features/settings/hooks/useSettingsDialogActions.ts` (both already in scope); `src/features/settings/hooks/useSecuritySummary.ts` (new). No change to `AuthProvider` is required.

## 4. R2 — assurance-aware counts (RLS-filtered zero ≠ success)

Guardian-verified SQL contract: `0004_auth_backup_codes.sql:13-20` (GRANT SELECT, `backup_codes_select_own` requiring `user_id = auth.uid()` **and** `auth.jwt()->>'aal' = 'aal2'`), restrictive `mfa_assurance_required` at `:26-40`, `0002_rls_policies.sql:183-197` (`devices_select_own`), `0001_initial_schema.sql:65-76` (columns). Live privileges remain `UNKNOWN`; no remote catalog was queried and no policy/grant/RPC is changed.

PostgreSQL RLS can silently filter rows, so a successful zero count under insufficient assurance is not evidence of “no codes/devices”. The hook therefore applies this decision table:

| Factor state | Assurance (`snapshot.aal`) | Backup indicator | Active devices indicator |
|---|---|---|---|
| `factors === undefined` (offline hydration) | any | `Unavailable` | `Unavailable` |
| No verified TOTP factor | any | `Not set up` (no count query; restrictive predicate permits AAL1 reads) | Count query result authoritative; `0` allowed |
| Verified TOTP factor | `aal2` | Count query authoritative: `>0` → `Saved`, `0` → `Not set up` | Count query authoritative; `0` allowed |
| Verified TOTP factor | not `aal2` / unknown | `Unavailable` — zero rows may be RLS-filtered | `Unavailable` — same reason |
| Any | Count query error | Error state via `QueryState` with retry; **no stale or zero-as-success values** | Same |

Email verified remains `Verified` as a documented locked MVP assumption, not an evidence-derived claim. A `Unavailable` indicator never renders “Not enabled”/“Not set up”. No policy is weakened to make a count succeed.

## 5. Proposed changes

1. **NEW** `src/features/settings/hooks/securitySummary.ts` — pure `securitySummaryKey(userId, factorSignature, assurance)` and `deriveSecuritySummary({ factorsState, assurance, backupCount, deviceCount, error })` implementing §4; testable with `node:test`.
2. **NEW** `src/features/settings/hooks/useSecuritySummary.ts` — `useQuery` with the composite key, `enabled: !!user`, `staleTime: 30_000`; subscribes to the auth snapshot for `aal`; throws on count errors.
3. **NEW** `src/features/settings/components/SecuritySummaryCard.tsx` — read-only four-indicator card using `useI18n()`, `QueryState`, `settings-card`/`SettingsPageSurface` conventions, lucide icons and `NavLink` manage links to `/settings/devices` and `/settings/account`.
4. **MODIFY** `src/routes/settings.security.tsx` — render the card before the existing 2FA section and add the two manage links; do not alter the 2FA flow.
5. **MODIFY** `src/features/settings/hooks/useSecuritySettings.ts` and `src/features/settings/hooks/useSettingsDialogActions.ts` — explicit invalidations from §3.
6. **MODIFY** `src/app/providers/i18n-provider.tsx` — add missing Spanish strings (`Unavailable`, indicator labels, manage links); English remains key/fallback; reuse existing `Security`, `Saved`, `Enabled`.
7. **MODIFY** `src/routes/settings.tsx` — move `security` between `account` and `devices` in `SETTINGS_NAV` (S1).
8. **MODIFY** `tests/settings.test.ts` — focused pure tests for the decision table and key isolation (supporting, not a substitute for §6).
9. **MODIFY** `tests/settings-browser.mjs` — focused integration cases in §6, reusing `launchBrowser()` from `tests/lib/browser.mjs`, the existing `**/api/auth/**` and `https://supabase.test/**` mocks, JWT with `aal` claim, `failBackupInsert`, `user.factors`, and new `authUserGate`/`countGate` gates.

No new files outside these paths; no Netlify Function, migration, RPC, dependency or remote operation.

## 6. R3 — integration coverage and completed G4 procedures

### Focused browser cases (extend `tests/settings-browser.mjs`)

| Case | Setup with existing harness | Assertion |
|---|---|---|
| Delayed hydration (R1) | Add `authUserGate` delaying the `https://supabase.test/auth/v1/user` response until after enabling 2FA and completing the mutation/invalidation | Final card shows Enabled/Saved **without reload**; no stale “Not enabled” flash after hydration |
| Failure-to-save codes | Use existing `failBackupInsert = true` path | Card shows Enabled + Not set up and the existing error; never false `Saved` |
| Genuine count failure + retry | `countGate` makes `GET /rest/v1/two_factor_backup_codes` return 503 once, then success | Error/retry state appears; after retry the correct count renders; no stale values meanwhile |
| AAL1 filtered-zero (R2) | JWT `aal: "aal1"` plus a verified TOTP factor; count endpoints return `[]` with HTTP 200 | Backup and device indicators show `Unavailable`, not `Not set up`/`0`; 2FA may still show Enabled from factor evidence |
| Prior-user isolation | Change mocked `user.id` and JWT `sub` to `otherId` | No values from the previous user appear; count reflects the new user's mocks |
| Manage links | On `/settings/security` click each Manage link | Navigate to `/settings/devices` and `/settings/account` respectively |

Pure tests in `tests/settings.test.ts` cover the §4 decision table and key isolation but are **not** claimed to verify mutation/invalidation/provider timing or retryable UI; the browser cases do.

### Acceptance / evidence matrix (original Prompt 15 checklist)

| Original check | Current evidence / procedure | New narrow check | Acceptance decision |
|---|---|---|---|
| Security row between Account & Devices | `settings.tsx:22-31`; S1 reorder planned | G4 step 1 | — |
| Card + 2FA + two links | Existing 2FA in `settings.security.tsx`; card and links planned | Browser cases above; G4 steps 2–4 | — |
| 2FA on/off updates card | Existing `auth.refreshUser()` flows; §3 key + invalidation | Browser delayed-hydration and failure cases; G4 step 3 | — |
| Devices list & badge | `settings.devices.tsx:20-84`; `docs/profile-settings.md:62` manual checklist | G4 step 5 references that procedure | no blanket retest (CON-004) |
| Sign out others | Existing BFF call; `docs/profile-settings.md:62` | G4 step 5 | Rows retained; refresh tokens revoked, access JWT may live until expiry; count = 30-day activity (ADR-003) |
| Storage total/breakdown | `settings.storage.tsx:5-52`; `docs/profile-settings.md:71` | G4 step 6 references that procedure | no rewrite |
| Blocked/unblock | `settings.privacy.blocked.tsx`; `docs/profile-settings.md:64` | G4 step 6 | no rewrite |
| Receipts warning | `settings.privacy.tsx`; `docs/profile-settings.md:66` | G4 step 6 | no rewrite |
| Visibility/exclusions | `settings.privacy.visibility.tsx`; `docs/profile-settings.md:65` | G4 step 6 | no rewrite |
| Account email/delete/cancel | `settings.account.tsx`; `docs/profile-settings.md:61,69` | G4 step 6 | no rewrite |

### Reproducible G4 steps (all `NOT_RUN`; PO confirmation required)

1. `/settings` in `en`: Security row between Account and Devices; in `es`: “Seguridad” between “Cuenta” and “Dispositivos”.
2. `/settings/security` with 2FA off: Not enabled / Not set up, Verified email, numeric or Unavailable device count; loading uses `QueryState`.
3. Enable 2FA + generate codes; after closing the dialog the card shows Enabled/Saved **without reload** (`es`: Activada/Guardados). Simulate backup-save failure: Enabled + Not set up and the existing error, no false Saved. Disable 2FA: card returns to Not enabled/Not set up without reload.
4. Click both Manage links: expect `/settings/devices` and `/settings/account` with those pages rendered.
5. On `/settings/devices`, confirm “Sign out all other devices”: feedback appears, summary device count refreshes; historical rows remain; interpret count as 30-day activity, not live sessions, per ADR-003.
6. Spot-check only by referencing `docs/profile-settings.md` manual procedures: storage (`:71`), blocked/unblock (`:64`), receipts (`:66`), visibility/exclusions (`:65`), email (`:61`) and deletion/cancel (`:69`). Record which were confirmed; do not claim unrun checks as PASS.
7. Force `aal1` with a verified factor and zero rows → card shows Unavailable; force a count 503 → error/retry, then recovery. No stale or zero-as-success value at any point.

## 7. Verification strategy (G3)

| Check | Command / procedure | Gate |
|---|---|---|
| Formatting/lint (changed files) | `pnpm exec biome check <changed files>` | G3 |
| Typecheck | `pnpm typecheck` (`tsc -b`) | G3 |
| Focused pure tests | `pnpm test:settings` | G3 |
| Focused browser suite | Start isolated Vite dev server with disposable `VITE_*` values, then `node tests/settings-browser.mjs` (`TEST_BASE_URL`/`UI_BASE_URL` if non-default port) | G3 |
| Full unit suite only if needed/on request | `pnpm test` | G3 |
| Human checks | §6 steps | G4 (PO confirmation only) |

## 8. Alternatives considered

Literal spec tree/new dependencies/new `auth-logout-all`: rejected by ADR-003. Only two `.pif/` items: rejected after inspection (storage already wired). Delete device rows: rejected by ADR-003. Helper-only tests as proof of integration: rejected by AUD-029 R3; browser cases added. Treating zero count as authoritative under AAL1: rejected by R2.

## 9. Impact, risk and mitigation

| Risk | Mitigation |
|---|---|
| Provider hydration completes after invalidation | Composite query key keyed on factor signature + assurance (§3) |
| RLS-filtered zero mistaken for absence | Assurance decision table (§4) and AAL1 browser case |
| Count failure shown as success | Error state + retry case; no stale values |
| Missing Spanish keys | New keys; G4 `en`/`es` checks |
| Canonical `.pif/` records still say storage pending | `REPORTED`; Guardian-only reconciliation |
| Graphify metrics vs `state.md` | `UNKNOWN`; not used as current totals |

## 10. Gates

- G0: **PASS** (linked worktree, clean base, only the expected uncommitted G1 documents).
- G1: **PENDING** — R1–R3 addressed; explicit PO approval of this corrected plan still required.
- G2–G6: `NOT_RUN` / `N/A` per `AUD-029`.

## 11. Owner-approved G4 correction scope (`AUD-032`, F01–F06)

`AUD-032` records G4 FAIL for six owner-reported exceptions and `USER_APPROVED` corrective scope (`CHG-021` / `EVID-026`). This extends the earlier wiring-only boundary to named Security/2FA dialogs, backup-code dialog, account danger area and deletion dialog, without changing backend/data contracts. No new dependencies, migration, RPC or remote operation is authorized.

Implemented corrections:

| Finding | Implementation |
|---|---|
| F01 | Themed, responsive summary rows in `SecuritySummaryCard.tsx` + `src/styles/settings.css` (grid icon/label/value/link, status surfaces, `--neon`/`--primary`/`--destructive` tokens, `--ease-out` transitions, narrow-screen stacking, reduced-motion handling). Four indicators and both Manage destinations retained; C1 error gating intact. |
| F02 | Internal `status: "unavailable"` preserved, display copy changed to `Not set up` / `Sin configurar`. Missing factors, insufficient assurance and missing exact totals remain distinct from verified zero; no factor inference or zero substitution. Diagnostics contain no tokens/secrets. |
| F03 | Authenticator and backup-code dialogs wrapped in scoped `security-dialog-*` sections with spacing; footer uses Cancel left / Verify right via `security-dialog-actions` inside `.auth-modal.settings-dialog`. Existing enrollment, navigation lock and disable behavior preserved. |
| F04 | All affected visible/accessible copy routed through `useI18n()` in `settings.security.tsx`, `useSecuritySettings.ts` and `DeleteAccountModal.tsx`; new Spanish keys added to `i18n-provider.tsx`. English keys remain the fallback; no new i18n dependency. |
| F05 | On successful disable only, a localized confirmation `SettingsDialog` is shown and dismissed after 3000 ms via a cleaned-up timer; failure paths set no confirmation. |
| F06 | `settings.account.tsx` danger area heading is `Danger zone` / `Zona peligrosa` with a trash icon; `DeleteAccountModal` uses scoped spacing and ordered footer. DELETE guard, scheduling/cancellation and grace period unchanged. |

### Updated G4 reconfirmation steps (F01–F06)

1. At 375 px and desktop width, confirm each summary row shows a themed icon, a distinct label, a separate value and a reachable chevron, with no overlap or horizontal overflow; verify light/dark and accent changes keep contrast.
2. With missing factor evidence, AAL1, or an unavailable exact count, confirm the card reads `Not set up` / `Sin configurar` while no authoritative zero or "disabled" claim is implied; retry still recovers.
3. In both the authenticator and Save-backup-codes dialogs, confirm spaced text/QR/code/actions and Cancel-left / Verify-right at the narrowest viewport; enrollment, navigation lock and disable still work.
4. Switch `en` → `es` and back on the mounted Security screen and inside an open 2FA dialog; all labels, notices, dialog titles, buttons and accessible names update immediately.
5. Disable 2FA successfully: a localized confirmation appears and closes by itself after ~3 s. Repeat with an invalid code: no success confirmation appears and the existing error remains.
6. On `/settings/account`, confirm the `Danger zone` / `Zona peligrosa` heading with trash icon and one `Delete account` action; open the deletion dialog and verify title, explanation, DELETE instruction/input and ordered footer without cramped spacing.

C1/C2 regressions and the original §6 checks remain valid; owner confirmation of unaffected checks from `AUD-032` is preserved but does not auto-accept these corrected exceptions.

## 12. Follow-up G4 corrections (`AUD-033`, R01–R05)

`AUD-033` records owner-approved corrective instructions and explicitly requires the `modern-web-guidance` search/retrieve workflow before UI work. Scope: only the named summary-row interactions/alignment, reused-component localization, shared success feedback, and destructive-button/copy corrections. No backend, schema, dependency or authorization changes.

Searches executed with skill version `2026_11_10-47b4c80e`: `confirmation modal dialog`, `animate circular progress`, `responsive card layout`. Retrieved and read in full: `dialog`, `html`, `accessibility`, `progress-ring`, `card` (`/tmp/mwg-guide-103931-1795905058770.md`).

| Finding | Implementation |
|---|---|
| R01 | All four summary rows are native `NavLink` anchors wrapping the full row: pointer and keyboard activation, `cursor: pointer`, hover and `:focus-visible` ring. 2FA/backup rows navigate to `#two-factor` (existing management controls); email to `/settings/account`; devices to `/settings/devices`. No silent security action. Device count is shown in the status badge; trailing localized `Manage` / `Gestionar` plus chevron. |
| R02 | Card list is a size container; rows group leading badge + label/value text + trailing action on a shared vertical center using `@container (max-width: 420px)`. Screenshot reviewed at 375 px; no overlap or detached chevrons. |
| R03 | `CodeInput` and `BackupCodesSurface` now use `useI18n()` for legend, digit labels, `Download .txt` and `Copy all`; Spanish keys added. OTP paste/focus and backup acknowledgement/lock unchanged. |
| R04 | One shared `SecuritySuccessDialog` for completed initial enrollment (only after codes are acknowledged via Done, never on regeneration) and successful disable. Native project dialog system reused, check icon with themed `conic-gradient` depletion ring, semantic `<progress>` with localized label, 3 s synchronized timer/ring, cleanup on close/unmount, reduced-motion path. |
| R05 | Trash icon moved inside the `Delete Account` destructive button; exact `Delete Account`/`Eliminar Cuenta` and `Danger Zone`/`Zona Peligrosa` strings via i18n. DELETE guard and scheduling/cancellation unchanged. |

### Updated G4 reconfirmation steps (R01–R05)

1. Click each summary row background and activate it with the keyboard: 2FA/backup reach the existing 2FA management section, email reaches Account, devices reaches Devices. Confirm visible pointer and focus states.
2. At phone width (including 375 px and longer Spanish strings), confirm icon/count badge, label/value block and trailing action share a centered alignment with no overlap or detached elements.
3. In both locales, confirm `Authenticator code`, digit labels, `Download .txt` and `Copy all` translate, including with dialogs mounted; OTP paste/focus and backup acknowledgement still work.
4. Complete initial enrollment (Codes → Done) and disable 2FA: each shows the same themed check/progress-ring modal, auto-closing after 3 s. Regenerating codes, downloading/copying and failures show no success modal.
5. Confirm the trash icon sits inside the `Delete Account` button and the exact localized `Delete Account` / `Danger Zone` casing; DELETE guard and cancel/schedule behavior remain intact.

C1/C2, assurance/count, responsive/theme/transition and prior G4 conditions remain in force. `AUD-033` confirmation of unaffected checks is preserved but does not auto-accept these corrected exceptions.

## 13. Follow-up G4 corrections (`AUD-034`, D01–D04)

`AUD-034` records owner-approved corrective instructions with reference images and explicitly continues the `modern-web-guidance` search/retrieve requirement. Scope is limited to device independence, badge/Manage composition, single success copy and the themed ring. No backend, schema, dependency or authorization change is included. The effective device contract is the composition of `devices_select_own` (0002, owner-scoped) with `AS RESTRICTIVE FOR ALL mfa_assurance_required` (0004); `auth_mfa_satisfied()` permits reads with AAL2 or when no verified server-side factor exists. AAL2-only backup-code policies remain in force.

Searches executed with skill version `2026_11_10-47b4c80e`: `animate circular progress`, `confirmation modal dialog`. Retrieved and read in full: `progress-ring`, `dialog`, `html`, `accessibility` (`/tmp/mwg-guide-115108-1795908110365.md`).

| Finding | Implementation |
|---|---|
| D01 | `useSecuritySummary()` always issues the owner-scoped device count query, including when `user.factors` is empty or absent; an authorized no-2FA account therefore keeps its independent count. `deriveSecuritySummary()` treats the exact device total as authoritative only when AAL2 is present or the loaded factor state establishes no verified factor; a verified factor at AAL1 (or unknown metadata at AAL1) may be a restrictive-policy filtered zero and stays `Not set up`. Null/missing exact totals remain `unavailable`; query errors still use the existing card error/retry. C1/C2, 30-day activity and retained device rows unchanged. |
| D02 | `SecuritySummaryCard` renders the device count only in the status badge (auto-width, theme-toned) and places a bold, normal-foreground localized `Manage` / `Gestionar` directly beneath `Active devices` / `Dispositivos activos`. The whole row remains one native link with a trailing chevron and no nested control; trailing chrome no longer uses the neon action color. |
| D03 | `Modal`/`MotionOverlay` accept an optional `labelledBy` so `SecuritySuccessDialog` replaces its duplicate `<h2>` with a single visible message between the static check and `Done`; the native dialog is named by that message via `aria-labelledby`. Enrollment still requires codes → Done, disable success uses the same component, regeneration/failures show nothing. |
| D04 | Native `<progress>` appearance is removed and engine-specific pseudo-elements are hidden in **separate** rules so one unsupported selector cannot invalidate the others. Only the conic-gradient ring (with `background-clip: border-area` and a `mask-image` fallback) depletes; the centered check has no clipping or fill animation. Themed `--neon` tokens, `@property` transition, `@media (forced-colors: active)` and reduced-motion behavior retained. |

### Updated G4 reconfirmation steps (D01–D04)

1. With 2FA disabled (empty factor list), confirm the exact device count appears in its badge and the request is actually made. With factor metadata omitted at AAL2 the authorized count still appears; at AAL1 the same omitted metadata stays explicitly uncertain rather than proving "no factor". With a verified factor at AAL1, confirm an MFA-filtered zero never appears as a device total, while AAL2 restores the exact count. Null totals stay `Not set up`, errors retry, and a genuinely denied policy is never coerced into a count.
2. At phone (375 px), tablet (768 px) and desktop widths, in `en`/`es`, light/dark and alternate accents, confirm the count appears once in the badge and bold `Manage`/`Gestionar` sits directly below the label with normal foreground color; the entire row remains keyboard/pointer navigable with the chevron trailing.
3. In enrollment and disable confirmations, confirm exactly one visible success phrase between the static check and `Done`/`Listo`, with a valid accessible dialog name. Confirm failures and regeneration show no success modal, including with language switched while dialogs are mounted.
4. Inspect rendered ring/check screenshots at the start, midpoint and end of the three-second window: only the outer circular ring depletes, the check stays unchanged, and no native rectangular bar appears. Confirm 3 s auto-close, `Done` close, timer cleanup and reduced-motion static ring. Synthetic screenshots only; no real setup seeds or recovery codes in artifacts.

Earlier C1/C2 and G4 confirmations remain in force but do not accept these corrected exceptions; task acceptance remains with the owner.

## 14. Narrow assurance correction (`AUD-035`, C3)

`AUD-035` recorded G4 PASS from the owner for the D02–D04 UI and required one technical correction without re-opening visual scope. The effective RLS contract is ownership **plus** 0004's restrictive `mfa_assurance_required`: `auth_mfa_satisfied()` allows reads only with AAL2 or when no verified server-side factor exists. Restrictive policies combine with AND and filter rows silently, so a successful exact-count response of `0` can describe visible rows only.

- Device fetching remains independent: every session issues the owner-scoped count query, including empty/omitted client factor metadata, so authorized no-2FA accounts keep their exact count.
- Trust is restored from the complete contract: AAL2, or a loaded factor state (`none`/`unverified`) that establishes no verified factor. A verified factor at AAL1 and unknown metadata at AAL1 stay `unavailable` with `Not set up` copy; no filtered zero is presented as the real total.
- D02–D04 visuals, localization, shared confirmation, reduced motion and the owner's G4 PASS are preserved; no policy, migration, RPC, dependency or backend change.

### Targeted G2/G3 evidence

1. Unit cases cover verified/AAL1 filtered zeros for backup **and** devices, omitted metadata at AAL1 vs AAL2, no-2FA empty factors, and a real AAL2 zero.
2. The focused browser suite models restrictive filtering with a synthetic zero response while owned rows exist, asserts the query still runs, asserts no zero or real total is shown, then switches to AAL2 and asserts the exact count returns. Prior no-2FA, omitted-metadata-at-AAL2, missing-header, C1 retry, user-switch and D02–D04 cases remain green.
