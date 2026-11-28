# TASK-016 — Corrective Implementation Review and G4 Feedback (AUD-032)

- **Project / task / requirement:** SilverChat / TASK-016 (privacy-security) / FR-015
- **Date / auditor:** 2026-11-28 / PIF Guardian
- **Corrective implementation:** 42b7d9cfb73b1f209a781526185cb9974effda96
- **Evidence / observed task HEAD:** 4b2023047735f317e20fa25fd863b064eb77ae4c
- **Task branch / worktree:** task/016-privacy-security / `.worktrees/task-016-privacy-security`
- **Governance branch / worktree:** governance/task-016-g1 / `.worktrees/governance-task-016-g1`
- **Authority / memory:** ADR-003; CHG-021 / EVID-026; approved plan CHG-019 / EVID-024.
- **Disposition:** CHANGES REQUIRED for the owner-reported G4 findings. AUD-031 C1/C2 are CLOSED for this inspected corrective revision; the bounded C1/C2 implementation/technical verification passes. Overall G4 FAIL and delivery G5 BLOCKED; no acceptance or merge readiness.

## Corrective implementation evidence (independently verified)

Both cited commits exist; the task worktree is clean. The correction changes only the card, count hook, two browser suites and delivery. The evidence-only delta updates the delivery's implementation SHA. No dependency/database/backend changes were observed. Guardian's existing read permission covers this task code/tests and directly reused utilities; no repeat permission was requested.

- **C1 CLOSED:** Card rows and Manage links now require `summary.data && !summary.error`. The focused browser regression first obtains data, forces a same-key refetch to fail, asserts stale Saved/device indicators and the list are absent, then clicks actual Try again and observes recovery.
- **C2 CLOSED:** Both queries use `count: "exact", head: true`; counts remain null when unavailable. The partial `data.length`/zero fallback is gone. Browser mocks expose `content-range`. The regression proves total 1501 is used, and missing count headers produce the existing unavailable state instead of a partial total.
- Auth mocks now build JWT sub/AAL from the current mocked identity/session and assert count user_id filters after switching user. The test still reloads; it is not evidence of a same-page auth transition or live RLS.
- `pnpm typecheck`: exit 0.
- `pnpm test:settings`: exit 0; this host groups output as one file subtest (prior source inspection established twelve declarations).
- Biome on all eleven changed app/test files: exit 0, no fixes applied.
- `git diff --check main..HEAD`: exit 0.
- `UI_BASE_URL=http://127.0.0.1:5187 node tests/security-summary-browser.mjs`: exit 0, ten PASS lines, including corrected C1/C2 regressions and missing-count handling.

The full settings suite was not repeated: its unrelated Chats timeout was already reproduced on task/baseline source in AUD-031, with the recorded environment caveat, and this delta does not address that blocker. No full build, live DB/RLS or deployment validation was run; these are not claimed passed. The isolated Vite used disposable Supabase/Turnstile values and HTTP mocks. The server was stopped after verification; no application or test source was changed by Guardian.

## Direct Product Owner G4 evidence and authority

The Product Owner supplied six screenshots and explicit correction instructions while performing G4. Guardian directly observed the supplied visual evidence; the surrounding runtime actions are USER_APPROVED / owner-reported, not independently replayed against live Staging. The owner states that all other G4 checks not mentioned work. Record that as confirmation of the unaffected checks, not as overall G4 PASS or formal task acceptance. Aggregate G4 is FAIL until the exceptions below are corrected and reconfirmed.

Image 1 shows a summary with icons, labels, values and links stacked/misaligned, including joined label/value text and unstyled status icons. Image 3 shows the same problem on mobile and mixed-language Security/2FA content. Images 2/4 show tightly packed, English-only authenticator dialogs while Spanish is selected in the reported flow. Images 5/6 show the duplicate account-deletion title/button copy and cramped deletion dialog. Images are referenced by owner-supplied ordinal only; no screenshots, QR codes, authenticator setup secrets or account identifiers are copied into repository artifacts.

**Source corroboration:** The card emits `security-summary-*` classes, but searching `src/styles` finds no matching rules. Indicator glyphs are already imported from Lucide; the missing layout/status styles, rather than a need for a new icon dependency, are directly supported by source. Existing 2FA route text remains literal English. Screenshot evidence does not by itself identify the precise live cause of missing summary data.

The new UI/localization requirements are directly owner-approved corrective scope. They extend the earlier wiring-only boundary to the named Security/2FA dialogs, backup-code dialog, account danger area and account-deletion dialog. Preserve the existing data/security/backend contracts. Update the task plan/delivery to reflect this approved corrective scope; do not ask the owner to approve these same requirements again. Escalate only a material choice outside this scope.

## Mandatory Engineer corrections (owner-approved G4 feedback)

### F01 — Security summary layout and icon treatment (Images 1 and 3)

- Implement actual layout rules for the summary rows: deliberate alignment of icon, label, status/value and navigation affordance, with adequate gaps and wrapping. On narrow screens keep every label/value readable and distinct; no concatenation, overlap or detached chevrons.
- Match the established SilverChat settings surfaces and official icon/component conventions, including the styled shield treatment already used by Security summary and Two-factor authentication. Use themed icon/status surfaces and semantic colors through existing tokens; preserve recognizable status meaning and text labels.
- Keep the four indicators and both Manage destinations, and preserve C1's hidden stale-data behavior during errors.

### F02 — Owner-requested summary copy and missing-data investigation

- Replace the displayed `Unavailable` copy with `Not set up` in English and `Sin configurar` in Spanish, as explicitly requested by the owner. This supersedes the previous unavailable-display wording only; preserve separate internal unavailable/assurance/error states. Do not set missing counts to zero, infer factors are disabled, or remove the error/retry behavior to satisfy a label assertion.
- Investigate why the owner encountered missing summary evidence in a working account; possible inputs in the current helper include missing hydrated factors, insufficient assurance and missing exact totals. Image 1's three unavailable indicators are consistent with missing factor evidence, but no exact live cause was independently established. Do not hide a data-loading defect merely by relabeling it. Keep diagnostics free of tokens, authenticator material and personal data.
- Update translations and assertions for the requested display copy while retaining the C1/C2 and assurance regressions.

### F03 — Authenticator and backup-code dialogs: spacing and action layout (Images 2 and 4)

- Add coherent vertical spacing among descriptive text, QR/setup area, code label, code inputs and actions. Apply the same spacing review to the subsequent Save backup codes dialog.
- Place Cancel on the left and Verify and continue on the right in a properly spaced footer; keep both usable at the narrowest supported viewport without overflow or overlap.
- Use scoped existing dialog/layout primitives so these corrections do not unintentionally restyle unrelated dialogs. Preserve existing enrollment, backup-save/navigation lock and disable behavior.

### F04 — Complete dynamic localization in the affected flow (Images 2–4)

- Route all affected visible and accessible copy through the existing translation system: Security subtitle, summary labels/status/navigation, complete Two-factor authentication section, enable/disable/regenerate controls, dialog titles/descriptions/warnings, authenticator/setup labels, backup-code save/download/copy/confirmation controls, success/error notices and Cancel/Verify actions.
- Switching language must update mounted screens and open dialogs immediately, including English to Spanish. Add keys/translations to the established supported-locale catalogs and reuse existing keys where appropriate. Do not leave literal English in Spanish flows or introduce a new i18n dependency. Follow the existing architecture so future configured locales use the same translation path; no unrequested new language catalog is implied.

### F05 — Successful 2FA-disable confirmation

- Only after the disable operation succeeds, show a localized confirmation modal that automatically dismisses after three seconds. The owner confirmed the underlying disable action works; this is the requested feedback/UX addition.
- Preserve failure handling, clear its timer on unmount/navigation, and ensure focus is restored when it closes. Reuse the established modal system and include an appropriate accessible announcement. Test both the successful dismissal and absence of a success confirmation on failure.

### F06 — Account danger area and deletion dialog (Images 5 and 6)

- Replace the duplicate Delete account section heading with `Danger zone` / `Zona peligrosa`, with the project's trash icon treatment. Keep Delete account as the single destructive action label.
- Fix gaps/alignment among deletion-dialog title, explanation, DELETE instruction/input and action footer. Preserve the DELETE guard, scheduling/cancellation semantics, disabled-button behavior and thirty-day grace period.
- Localize any affected visible/accessibility strings through the existing system. Do not change deletion/backend behavior.

### Cross-cutting acceptance conditions for F01–F06

1. Full responsive behavior across the project's existing breakpoints and narrow mobile, tablet and desktop sizes; verify wrapping, modal width/height, keyboard visibility and no horizontal overflow.
2. Colors/backgrounds/borders/icons derive from the current light/dark mode and theme/accent tokens, including the configured accent choices. Avoid fixed colors that break theme switching or contrast.
3. Smooth transitions using the established easing tokens such as `--ease-out`; honor existing reduced-motion behavior.
4. Dynamic localized text throughout affected screens/dialogs, including accessible labels and transient notices. Check mounted language switching as well as initial rendering.
5. Keep exact counts, assurance separation, correct user filters and C1/C2 regressions intact. Styling/copy must not weaken backend authorization or convert unknown evidence into authoritative data.

## Required verification and G4 handoff

Engineer should add focused visual/responsive and locale-switch checks for the affected screens/dialogs, including representative narrow/mobile and desktop sizes and light/dark/accent variants. Add assertions for the three-second confirmation lifecycle, translated dialog/footer content and non-overlapping/wrapping summary layout. Run scoped Biome/typecheck/settings checks and the focused browser regressions, reporting exact results. Preserve the known unrelated full-suite blocker transparently.

Provide updated G4 steps for F01–F06 and ask the owner to reconfirm these corrected exceptions after implementation. The current owner confirmation of unaffected G4 checks is preserved at this reviewed revision; later changes require a proportionate freshness check rather than automatically accepting all affected behavior. Do not copy sensitive enrollment screenshots into evidence.

| Gate | Current result | Scope / reason |
| --- | --- | --- |
| G0 | PASS | Clean task worktree at corrected evidence commit |
| G1 | PASS for original plan; corrective requirements USER_APPROVED | Original plan approval retained; current direct owner instructions authorize F01–F06 scope |
| G2 | PASS for reviewed C1/C2 corrective scope | New G4 UI/localization corrections remain to implement and verify |
| G3 | PASS for reviewed C1/C2 corrective scope | Ten focused browser checks and routine checks pass; new G4-correction tests not yet implemented/run |
| G4 | FAIL | Owner-reported/screenshot-supported exceptions F01–F06; unaffected checks confirmed by owner |
| G5 | BLOCKED | G4 exceptions and final acceptance/reconciliation outstanding |
| G6 | N/A | No deployment in this task scope |

TASK-016/FR-015 remain IN_PROGRESS / CHANGES REQUIRED. Reconcile this bounded audit and the owner-approved changes in CHG-021/EVID-026 and ADR-003. Guardian does not implement the application or send messages to another independent chat automatically; the block below is the exact relay. Before any owner merge, verify canonical .pif reconciliation and coordinate authorized cleanup of merged worktrees/branches.

```text
[HANDOFF → PIF ENGINEER | AUD-032 — CHANGES REQUIRED]
Task: TASK-016 (privacy-security) | Branch: task/016-privacy-security | Audited: 42b7d9cfb73b1f209a781526185cb9974effda96; evidence 4b2023047735f317e20fa25fd863b064eb77ae4c
Audit report: .worktrees/governance-task-016-g1/.pif/handoffs/TASK-016-guardian-audit-42b7d9c.md
Gates: G0/G1 PASS | G2/G3 PASS for C1/C2 corrective scope | G4 FAIL | G5 BLOCKED | G6 N/A
Action required: Implement owner-approved F01–F06: responsive summary rows and themed official icons; Not set up/Sin configurar copy with missing-data investigation and internal unknown/error semantics preserved; authenticator/backup-code dialog gaps and Cancel-left/Verify-right footer; complete dynamic localization; successful-disable confirmation modal auto-dismissed after 3 seconds; Danger zone/Zona peligrosa with trash icon and deletion-dialog spacing. Apply dynamic light/dark/accent colors, smooth token-based transitions and reduced-motion support throughout. Update plan/delivery, preserve C1/C2 regressions, run focused checks, and resubmit G2/G3 plus targeted G4 reconfirmation. No new dependencies, backend changes, remote delivery or task acceptance is authorized.
```
