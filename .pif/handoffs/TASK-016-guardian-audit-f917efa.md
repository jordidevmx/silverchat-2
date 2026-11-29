# TASK-016 — Device Independence and Success Confirmation Follow-up (AUD-034)

- **Project / task / requirement:** SilverChat / TASK-016 (privacy-security) / FR-015
- **Date / auditor:** 2026-11-28 / PIF Guardian
- **Implementation:** f917efaea5a9b8f08730f0cddb0eed3c19b726d7
- **Evidence / task HEAD:** 76cad4cfe57d69ead879da956d35c9f051eb88dc
- **Branch / worktree:** task/016-privacy-security / `.worktrees/task-016-privacy-security`
- **Governance branch:** governance/task-016-g1
- **Authority:** ADR-003; CHG-023 / EVID-028; direct owner G4 feedback accompanying five images.
- **Disposition:** CHANGES REQUIRED. Nineteen focused browser cases pass, preserving prior C1/C2 protections, but independent probes reproduce device-count coupling and defective native progress rendering. The owner requests the precise composition below. G2/G3 FAIL for the complete correction scope; G4 FAIL; task not accepted.

## Independent evidence and limits

Both cited commits exist; task worktree is clean at the evidence commit. The R01–R05 implementation delta from `7b31d44` touches twelve files (435 insertions / 110 deletions), including scoped UI, translations, tests and delivery. The evidence-only commit updates the SHA binding without runtime changes. No dependency manifest/lockfile, database or backend delta was observed in the task diff.

Guardian used the existing owner-authorized access to changed application/tests and directly reused components. Source confirms the CodeInput legend/digit labels and backup download/copy controls now use i18n, all four summary rows are native links, and the trash icon is inside the localized Delete Account button. A shared enrollment/disable success dialog and its timer now exist. These improvements do not clear the defects below or constitute overall visual acceptance. The five owner images were inspected as G4 evidence; no screenshots or authentication material are copied into governance records.

Independently executed at this revision:

| Procedure | Observed result |
| --- | --- |
| `pnpm typecheck` | Exit 0 |
| `pnpm test:settings` | Exit 0; host groups output as one file subtest |
| Biome on sixteen changed JS/TS files | Exit 0; no fixes applied |
| `git diff --check main..HEAD` | Exit 0 |
| `UI_BASE_URL=http://127.0.0.1:5187 node tests/security-summary-browser.mjs` | Exit 0; nineteen PASS lines, including earlier count/error/assurance safeguards and new interaction/localization/confirmation checks |
| `UI_BASE_URL=http://127.0.0.1:5187 node /tmp/task016-guardian-f917efa-probe.mjs` | Exit 0; reproduces omitted-factor device suppression, duplicate visible success copy and discarded native-progress hiding rules |

The probe is a transient read-only browser script derived from the existing mock fixture, with no application/test edits. Its SHA-256 is `c53e6631bcd184940772b39014dced9858b287965b1c195e7ebcb3f680a70ca5`. The observations/procedure below are the durable record; availability of `/tmp` artifacts is not assumed for future audits.

```text
NO_2FA_WITH_FACTOR_LIST "24Active devices24Manage"
NO_2FA_WITH_OMITTED_FACTOR_LIST {"row":"Active devicesNot set upManage","countRequests":0}
REPRODUCED: absent MFA factor list suppresses a separately available device count
RING_CSS_AND_COPY {"successCopyOccurrences":2,"nativeAppearance":"auto","activeNativeHidingRules":[],"combinedSelectorRules":0,"separateSelectorRules":1}
REPRODUCED: Chromium drops the mixed-engine selector list intended to hide native progress UI; message is duplicated
```

The isolated Vite server used disposable `VITE_*` values and mocked Supabase/auth boundaries, then was stopped. No live account, remote DB, full build or release check ran. The full settings browser suite was not repeated: its unrelated `/^Chats$/` timeout was already contrasted in AUD-031. No Firefox/WebKit execution is claimed. The nineteen existing passes miss these specific data-shape and actual-rendering conditions.

## Findings and owner-approved corrective instructions

### D01 — Active devices must not depend on configuring 2FA (Images 1 and 2)

**Verified cause:** `src/features/settings/hooks/useSecuritySummary.ts` exits before querying devices when `factorStateOf(user.factors)` is `unavailable`. The reducer in `hooks/securitySummary.ts` also makes devices unavailable when factor metadata is unavailable. The shared `countsTrusted` decision further applies MFA assurance to both count domains. Device evidence is therefore coupled to factor metadata instead of being evaluated independently under the device query's actual access rules.

In the mock reproduction, an authenticated no-2FA session with `user.factors = []` displays the exact available 24-device count. Omitting that field from the same fixture displays Not set up and sends **zero** device count requests despite the unchanged available response. Thus the verified failure is conditional on the metadata shape; it is not evidence that every disabled-2FA account fails, nor a live-server authorization result. This explains a path consistent with the owner's before/after screenshots without claiming the live session's precise payload was captured.

**Required correction:** independently obtain/derive device data and its presentation. Enabling/disabling 2FA or omitting its factor list must not itself turn an otherwise authorized device count into Sin configurar / a setup-warning icon. Keep backup-code assurance rules separate. Preserve real authentication, ownership/RLS and any applicable AAL2 restriction; never bypass access controls, introduce a client service-role key, weaken policies or fabricate an authoritative zero. If genuine access/query failure prevents a count, represent that failure honestly through the existing error/retry behavior, without suggesting devices require 2FA setup. Investigate the actual contract before changing authorization decisions.

Use the exact total from the authorized count response; 24 is the owner's current observation, not a constant. Preserve ADR-003's approved last-30-days activity definition and historical device-row retention; this feedback does not redefine live sessions or authorize schema/backend changes. Preserve C1 stale-data hiding and C2 missing-count protections.

### D02 — Device badge and Manage placement (Images 1 and 2)

This instruction supersedes AUD-033 R01's previous **right-side Manage** placement:

- Show the actual available device count in the existing icon/status badge position. Do not replace it with a warning based on 2FA state or leave an empty placeholder.
- Directly below the localized Active devices / Dispositivos activos label, show localized Manage / Gestionar in **bold normal foreground text**, using current theme tokens rather than the neon/green action color.
- Do not repeat the same count below the label. Currently the available count appears both in the badge and as `security-summary-value`; render it once in the badge.
- Preserve the entire row as one clickable, pointer-enabled, keyboard-accessible native link to `/settings/devices`. Keep the chevron at the trailing edge; do not create a nested interactive Manage control.
- Verify aligned icon/badge and label/action composition on phones, tablets and desktop, with light/dark modes, current accent themes, longer translations and wrapping. All previously required responsive/i18n/easing conditions continue to apply.

### D03 — One success message between the check and Done (Images 3–5)

`SecuritySuccessDialog.tsx` supplies `message` both as the visible SettingsDialog title and as its body paragraph; the probe counts two visible copies. Use **one visible message only**, positioned below the check/ring and above Done / Listo, for both enrollment and disable variants. Remove the duplicate top heading from this composition while preserving a valid accessible dialog name, preferably associated with the single visible message. Reuse/adapt the existing dialog boundary within this scope; do not refactor unrelated dialogs or hide the only name from assistive technology.

Keep the existing localized action-specific wording, success-only behavior, shared component and three-second automatic dismissal. Enrollment confirmation still follows successful initial enrollment plus backup acknowledgement/Done; opening setup, returning to an enabled account or regenerating backup codes must not replay it. Keep the optional Done action and sensible close/focus behavior.

### D04 — Only the outer ring progresses; the check stays static (Images 3–5)

**Verified cause:** `src/styles/settings.css` combines `::-webkit-progress-bar`, `::-webkit-progress-value` and `::-moz-progress-bar` in one selector list. In the tested Chromium, the unsupported Mozilla pseudo-element invalidates the whole rule: CSSOM contains none of its intended hiding rules and computed native appearance is auto. A minimal CSSStyleSheet probe yields zero rules for that combined list versus one supported rule when the engine-specific selectors are separated. A local rendered screenshot of the mocked success dialog confirms a native rectangular progress fill inside the outer ring, interfering with the check.

This is consistent with the invalid-selector-list handling specified by [W3C Selectors Level 4, section 3.9](https://www.w3.org/TR/selectors-4/#invalid). The browser probe, rather than the specification alone, establishes the observed defect here.

**Required correction:** the outer circular ring must be the only visible indication of time remaining, prominent and unobscured around the centered check. Keep the official check icon static, fully visible and without progressive clipping, filling, shrinking or a square/rectangular background. Correct native progress suppression using independently valid engine rules or an equivalent supported solution; selecting Engineer's exact CSS implementation is not required by this audit. Merely changing z-index or adding a second visual indicator does not satisfy this request.

Preserve the primary theme/neon color, three-second depletion/dismissal synchronization, nonnumeric presentation, timer/animation cleanup and reduced-motion/forced-color behavior. Retain compatibility fallbacks for the chosen clipping/mask strategy. Recheck the actual rendered composition throughout the duration; DOM element counts alone cannot establish correct painting. No new dependencies/polyfills or unrequested animation infrastructure are authorized.

## Guidance and required verification

Continue the explicitly requested modern-web-guidance workflow from AUD-033. Engineer must read the supplied skill and run focused search/retrieve before the next UI correction, applying its relevant `progress-ring`, `dialog`, `html`, `accessibility` and `card` guidance to the existing project. In particular, do not combine incompatible vendor pseudo-elements into one invalidating selector list. Report actual guide IDs consulted and supported fallbacks; a green check count or the existence of a progress element is not visual verification.

The next delivery must bind code/tests/evidence to exact revisions and include:

1. Device count independence with 2FA absent/disabled, enabled, and after successful disable. Cover both an empty factor list and omitted metadata while the device request is authorized; assert the request is actually made, the exact available count remains in its badge, and no MFA setup warning replaces it. Separately preserve genuine insufficient-assurance/error/null-count behavior and C1/C2 regressions. Do not demand a count through a genuinely denied server policy.
2. Localized Manage directly below Active devices, bold foreground styling, count shown once, whole-row pointer/keyboard navigation and visual alignment at existing phone/tablet/desktop breakpoints. Review light/dark and accent variants rather than hardcoding the green screenshot color.
3. Exactly one **visible** success phrase, positioned between the static check and Done, with valid accessible naming. Test both enrollment completion and disable, failed actions, backup regeneration exclusion and mounted language changes.
4. Rendered ring/check captures or inspection near the start, midpoint and end of the three-second interval: only the circular ring depletes, the centered check remains unchanged, and no native rectangular bar appears. Exercise actual target browsers/engines where available and disclose unavailable ones. Check auto-close/manual close/unmount cleanup and reduced motion. Keep screenshot/test fixtures synthetic; never commit real setup seeds, QR data or recovery codes.

Update the existing task plan/delivery and scoped regressions. These direct owner requests are already approved corrective scope; do not ask again for routine implementation permission. Previously corrected localization, account controls and unaffected G4 checks must be preserved; earlier confirmations do not accept these current exceptions.

| Gate | Current result | Basis |
| --- | --- | --- |
| G0 | PASS | Isolated clean task branch at cited evidence commit |
| G1 | PASS; D01–D04 USER_APPROVED | Approved plan and direct current owner instructions |
| G2 | FAIL for complete corrective scope | Reproduced device-count coupling and malformed progress rendering; duplicate visible copy |
| G3 | FAIL for complete corrective scope | Nineteen existing browser cases pass, but independent probes expose uncovered defects |
| G4 | FAIL | Owner's current exceptions and five reference images |
| G5 | BLOCKED | Corrections, reconfirmation and task acceptance outstanding |
| G6 | N/A | Deployment excluded |

Canonical TASK-016 records are reconciled under CHG-023 / EVID-028 and ADR-003; historical project-wide snapshots remain explicitly bounded. TASK-016/FR-015 remain IN_PROGRESS / CHANGES REQUIRED. Guardian changed no application/tests and provides this copy-paste handoff for the independent Engineer chat. Before any owner merge, verify canonical .pif reconciliation and arrange authorized cleanup of merged local worktrees/branches.

```text
[HANDOFF → PIF ENGINEER | AUD-034 — CHANGES REQUIRED]
Task: TASK-016 (privacy-security) | Branch: task/016-privacy-security | Worktree: .worktrees/task-016-privacy-security | Audited: f917efaea5a9b8f08730f0cddb0eed3c19b726d7; evidence 76cad4cfe57d69ead879da956d35c9f051eb88dc
Audit report: .worktrees/governance-task-016-g1/.pif/handoffs/TASK-016-guardian-audit-f917efa.md
Gates: G0/G1 PASS | G2/G3 FAIL for complete corrective scope (C1/C2 preserved) | G4 FAIL | G5 BLOCKED | G6 N/A
Action required: Implement D01-D04. Decouple authorized active-device counts from 2FA setup/factor metadata without weakening actual access controls. Show the count only in its badge and place bold normal-foreground Manage/Gestionar below Active devices/Dispositivos activos. Render one visible success message between a static centered check and Done/Listo. Make only the outer circular ring deplete; fix native progress suppression and remove rectangular/progressive check artifacts. Preserve shared enrollment-completion/disable behavior, 3-second auto-dismiss, themes/responsiveness/i18n and prior guards. Execute modern-web-guidance before UI changes; update plan/delivery and verify the specific data shapes and actual rendered progress in supported browsers. Return corrected G2/G3 and targeted G4 steps. These owner requests need no repeat scope approval.
```
