# TASK-016 — G4 Follow-up and Corrective Handoff (AUD-033)

- **Project / task / requirement:** SilverChat / TASK-016 (privacy-security) / FR-015
- **Date / auditor:** 2026-11-28 / PIF Guardian
- **Implementation:** 7b31d444512dd59e220803c5a8b2616fafe3400b
- **Evidence / task HEAD:** 7d095b0f8f1427dbf85a637d39ffdbd83953b266
- **Branch / worktree:** task/016-privacy-security / `.worktrees/task-016-privacy-security`
- **Governance branch:** governance/task-016-g1
- **Authority:** ADR-003; CHG-022 / EVID-027; direct owner feedback and explicit invocation of modern-web-guidance.
- **Disposition:** CHANGES REQUIRED. Prior C1/C2 protections remain verified in the focused suite. F04 localization is incomplete, and the owner reports further G4 exceptions/new requirements. G4 FAIL; no task acceptance or merge readiness.

## Independent review and evidence limits

Both cited commits exist; task worktree is clean. The correction touches twelve files, including scoped settings UI/CSS, i18n, tests, plan and delivery. The evidence-only delta binds the implementation SHA; it has no runtime changes. No dependency declarations/lockfile, database or backend changes were observed.

Guardian inspected the implementation delta and directly reused code-input/backup-code surfaces, complete Security route, relevant account route and scoped CSS. Existing source-read permission covers these task files/direct utilities. The owner-supplied three images were reviewed visually; no image, recovery code, QR or other authentication material is copied into project records. Screenshot observations establish visible defects, not an independently replayed live session.

Independently executed against this exact revision:

- `pnpm typecheck`: exit 0.
- `pnpm test:settings`: exit 0, host output grouped as one file subtest; twelve declarations were previously inspected.
- Biome on thirteen changed JS/TS files: exit 0, no fixes applied.
- `git diff --check main..HEAD`: exit 0.
- `UI_BASE_URL=http://127.0.0.1:5187 node tests/security-summary-browser.mjs`: exit 0, fifteen PASS lines, including C1/C2, assurance, count-header, disable confirmation, 375 px non-overlap, partial localization and account footer cases.

These passing cases do not establish the complete requested localization or visual alignment: current assertions omit the internal code-input legend/download/copy labels and check separation rather than the owner's desired alignment. Source confirms literal `Authenticator code` and `Digit ...` in `src/components/ui/code-input.tsx`, and literal `Download .txt` / `Copy all` in `src/components/ui/backup-codes-surface.tsx`. The summary renders only email/device links; the first two rows remain noninteractive. The mobile CSS places values in a second row while the leading icon remains in the first, explaining the alignment shown. The trash icon is in the danger heading, not the Delete account button. The existing confirmation is disable-only, with a three-second timer but no depletion ring; initial setup's Done only clears codes and sets notice text.

The full settings suite was not repeated because its unrelated Chats blocker was already contrasted in AUD-031 and is unaffected here. No build/live DB/remote verification occurred. The Vite server used disposable `VITE_*` values and mocked HTTP boundaries, and was stopped after verification. Guardian changed no application/test files.

## Owner-approved corrective instructions

The owner reports substantial improvement but explicitly requests the remaining changes below. They are authorized corrective scope; no repeat scope approval is needed. Update the plan/delivery to include them and obtain fresh evidence for affected behavior. Existing theme/responsive/transition/translation conditions from AUD-032 still apply.

### R01 — Entire summary rows interactive; device badge and action (Image 1)

- Make all four summary containers genuinely clickable, including the 2FA and backup-code rows. The entire row must activate its relevant existing management destination/action, with `cursor: pointer`, appropriate hover and visible keyboard focus. Do not merely set a cursor on an inert container.
- Use native links for navigation or native buttons for actions, with one coherent interaction per row and no nested link/button controls. Clicking the label, value, icon or background must have the same documented effect. 2FA/backup rows should lead to the appropriate existing management controls; clicking a summary row must not silently enable/disable security or regenerate codes.
- Replace the empty neutral status circle on Active devices with the actual available count in that badge position (e.g. the owner's observed count). On the right show localized `Manage` / `Gestionar`, and preserve navigation to `/settings/devices`. Preserve exact totals and the internal unavailable/error semantics for a missing count; never invent zero.

### R02 — Deliberate centered mobile alignment (Image 1)

- Rework the narrow-screen composition so the icon/count badge and the label/value block align coherently around a shared vertical center. Keep title/status grouped and balanced within the row; eliminate the current top-left icon and detached low status.
- Check actual rendered screenshots at the existing phone breakpoints, including the narrow screenshot size, longer Spanish strings, wrapped text and zoom. Bounding-box non-overlap alone is insufficient. Preserve desktop/tablet alignment and avoid arbitrary offsets that only fix one viewport.

### R03 — Complete localization inside reused components (Images 2 and 3)

- Localize the CodeInput legend `Authenticator code` and its accessible digit labels through the existing translation path (e.g. `Código de autenticación` / localized digit names).
- Localize backup-code Download .txt and Copy all controls and any associated accessible/success text (e.g. `Descargar .txt`, `Copiar todo`). Preserve the .txt format and actual copy/download handlers.
- Verify all affected visible and accessible labels when switching supported languages, including while dialogs remain mounted. Fix the reusable component boundary rather than only translating the surrounding Security route. Preserve OTP input/paste/focus behavior and the backup acknowledgement/navigation lock; do not regress other callers.

### R04 — One shared success modal for completed enrollment and disable

- Add the requested successful **initial enrollment/setup completion** confirmation after 2FA has actually been configured and the user finishes saving/acknowledging the initial backup codes (the existing Done step). Do not show it just for opening setup, verifying a code before the workflow is complete, or returning to an already-configured account.
- Distinguish the enrollment flow from `replace_backups`: regenerating, copying or downloading backup codes must not replay the initial-setup success modal. No new lifetime account flag or schema is required by this instruction.
- Replace the current disable-only confirmation with the same shared visual component, selecting localized success copy for the completed action. Show it only after real success; preserve no-confirmation-on-failure behavior. Suggested enrollment copy: `2FA setup completed successfully` / `Configuración de 2FA completada correctamente`; disabled variant should clearly confirm 2FA was disabled.
- Use the existing official check icon and a primary neon/accent token matching the current theme. Show a circular depletion/progress ring around it (or an equivalent SilverChat-consistent nonnumeric visual chosen by Engineer). No visible numeric countdown.
- Synchronize visible time depletion and automatic dismissal over three seconds, starting when the modal is visible. Reuse this behavior for both actions. Clear timers/animation work on close/unmount/navigation; retain proper modal semantics, accessible localized naming/status and sensible focus after closing. Respect reduced-motion preferences without losing the confirmation or dismissal behavior.

"First-time setup" is treated as completion of the enrollment workflow, distinct from backup regeneration. Do not introduce unrequested persistent flags or modify backend security behavior.

### R05 — Trash inside the destructive button and title capitalization

- Move the existing trash icon into the actual Delete account button, with the established button-icon gap/alignment, rather than leaving it only next to the section heading.
- Use the explicit display capitalization `Eliminar Cuenta` and `Zona Peligrosa` in Spanish (`Delete Account`, `Danger Zone` in English). This interprets the owner's capitalization request as the initial capital of both words, not changing the second character of a word. Keep the copy dynamically translated; avoid a global CSS text-transform that changes unrelated/localized text.
- Preserve the DELETE guard, account-deletion scheduling/cancellation and all current destructive-action confirmation semantics.

## Mandatory modern-web-guidance workflow

The owner explicitly invoked `/home/mystic/Documents/software-dev/web/silverchat/.agents/skills/modern-web-guidance/SKILL.md`. Engineer must read it and execute its search/retrieve workflow **before** the next UI/CSS/client-side implementation; reading the file alone is not the requested workflow. Guardian already ran it for this audit/handoff, with telemetry disabled, network escalation approved and npm cache in `/tmp`, without changing project dependencies.

Actual searches: `confirmation modal dialog`, `animate circular progress`, `responsive card layout`, each with the skill-version argument from the supplied skill. Retrieved and read in full: `dialog`, `html`, `accessibility`, `progress-ring`, `card`. Transient retrieval artifacts: `/tmp/mwg-guide-100753-1795904592268.md` and `/tmp/mwg-guide-101025-1795904615021.md`. CLI reported a newer skill revision; no repository skill/dependency update was performed or implied.

Applicable guardrails conveyed to Engineer:

- `card` / `html`: choose link versus action-button semantics and make a single whole-row interaction without nesting independent controls. Keep meaningful source order and visible keyboard focus.
- `dialog` / `accessibility`: reuse the native dialog behavior already supported by the project, preserve accessible names/focus, and avoid redundant traps/ARIA. Do not rewrite unrelated modal infrastructure merely to follow a generic example.
- `progress-ring`: use a semantic progress foundation where appropriate, themed CSS properties, reduced-motion behavior and localized accessible labeling. The ring is time remaining for dismissal, not unfinished 2FA work. If adopting typed CSS attr() or background-clip:border-area from the guide, implement the documented Safari/Firefox fallbacks (custom-property synchronization / mask) or select an existing supported equivalent. Do not add runtime dependencies without separate approval.
- Test real behavior and rendered alignment rather than treating a guide or a green assertion count as proof of usability. All new text still uses the established i18n architecture.

## Required verification / next delivery

Add focused checks that activate all four rows from their backgrounds and keyboard, assert valid destinations/actions, verify count-badge placement and localized Manage text, and review mobile centering visually. Assert the actual CodeInput/backup-surface labels in both locales and while mounted. Test successful enrollment through backup acknowledgement/Done (one confirmation), regeneration (no enrollment confirmation), successful disable (same new modal), failure (no success modal), three-second ring/dismissal synchronization and timer cleanup. Test the trash icon inside the Delete Account button and the exact localized title casing. Preserve C1/C2 and assurance/count regressions.

The prior fifteen-case suite passes but must be expanded to cover these specific omissions. Run scoped Biome/typecheck/settings/browser checks; report exact revision-bound results, guide IDs consulted and any skips. Return targeted G4 steps for these exceptions. No task acceptance, new dependencies, backend change, push/PR/merge or deployment is authorized.

| Gate | Current result | Basis |
| --- | --- | --- |
| G0 | PASS | Clean task branch at cited evidence commit |
| G1 | PASS for original plan; R01–R05 USER_APPROVED | Direct owner instructions authorize corrective scope |
| G2 | FAIL for complete G4 corrective scope | Previously required dynamic localization remains incomplete; C1/C2 protections remain verified |
| G3 | FAIL for complete G4 corrective scope | Fifteen executed cases pass but required reused-component text/visual behavior is not established; new action/progress cases remain to implement/test |
| G4 | FAIL | Current owner-reported and screenshot-supported exceptions |
| G5 | BLOCKED | Corrections and acceptance outstanding |
| G6 | N/A | Deployment excluded |

Reconcile AUD-033 and the owner-approved addendum in CHG-022/EVID-027 and ADR-003. TASK-016/FR-015 remain IN_PROGRESS / CHANGES REQUIRED. Before any owner merge, verify canonical .pif reconciliation and arrange authorized cleanup of merged local worktrees/branches. Guardian provides the copy-paste handoff; there is no automatic message channel to the independent Engineer chat.

```text
[HANDOFF → PIF ENGINEER | AUD-033 — CHANGES REQUIRED]
Task: TASK-016 (privacy-security) | Branch: task/016-privacy-security | Audited: 7b31d444512dd59e220803c5a8b2616fafe3400b; evidence 7d095b0f8f1427dbf85a637d39ffdbd83953b266
Audit report: .worktrees/governance-task-016-g1/.pif/handoffs/TASK-016-guardian-audit-7b31d44.md
Gates: G0/G1 PASS | G2/G3 FAIL for complete correction scope (C1/C2 preserved) | G4 FAIL | G5 BLOCKED | G6 N/A
Action required: Read and execute modern-web-guidance before UI work. Implement R01-R05: whole-row clickable summary cards with pointer/keyboard semantics; device count in the badge and localized Manage/Gestionar on the right; centered mobile icon/label/status alignment; localized Authenticator code/digit labels/Download .txt/Copy all; one shared themed success-check modal with a nonnumeric depletion ring and 3-second auto-dismiss after completed initial enrollment (not backup regeneration) and successful disable; trash inside Delete Account button plus Eliminar Cuenta/Zona Peligrosa casing. Update plan/delivery, preserve prior guards, verify all cases and return targeted G4 reconfirmation. No additional scope approval is needed for these explicit owner requests.
```
