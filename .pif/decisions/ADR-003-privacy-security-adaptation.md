# ADR-003 — Privacy & Security Wiring Scope Adaptation

- **Status:** APPROVED (strategic scope only)
- **Date / authority:** 2026-11-28 / Product Owner
- **Task / requirement:** TASK-016 / FR-015
- **Approval / evidence:** CHG-017 / EVID-022; direct reply in this Guardian session to the two enumerated requests: "Si, te autorizo implementar ambos puntos".
- **Source context:** Corrected G1 plan and delivery in `.worktrees/task-016-privacy-security`, base 39cf614855cee5d36a8a3132ba80aace3fdadbcb; AUD-028 / AUD-029.

## Problem and alternatives

Prompt 15 prescribes new screen/hook paths, i18n dependencies and a Netlify logout-all function for a greenfield structure. Engineer reports that the brownfield application already implements most flows using different paths and an existing BFF. The final checklist also requires device-row removal after sign-out, whereas its section 7 defers row synchronization. Literal duplication or new backend cleanup would expand the necessary work. CON-004 preserves historical implementations; ADR-002 establishes the existing custom i18n architecture.

## Approved decision

1. Complete only real Prompt 15 gaps; do not rewrite already-working screens.
2. Adapt the specification to existing routes/hooks and custom i18n architecture. Do not introduce the literal alternate route tree, react-i18next/sonner dependencies or duplicate structures.
3. Reuse the existing BFF instead of creating a new Netlify auth-logout-all function. Guardian verified the client call `signOutOtherDevices()` -> `authApi("logout-all", { scope: "others" })`; server implementation/runtime behavior was not part of the authorized source list and is not independently certified by this decision.
4. Retain historical device rows after revoking other sessions. Supersede the original checklist expectation that only the current device remains visible. This is a scope/acceptance adaptation, not authorization to delete rows or a claim of observed session revocation. `devices.last_active_at` within 30 days denotes recent device activity, not an authoritative live-session count. Existing access JWTs can remain usable until expiry even after refresh-token revocation, as documented in `docs/profile-settings.md:62`.

## Boundaries and consequences

The four indicators, S1 navigation order and read-only summary remain required. No new migrations, RPCs, dependencies or device-row cleanup is authorized. No remote DB operation, deployment, push, PR creation or merge is authorized by this decision. The separate source-read permission applies only to the enumerated files in AUD-029 and permits no edits.

Scope confirmation does not prove existing wiring works, accept TASK-016, pass G4, or approve the corrected G1 plan. AUD-029 requires further planning corrections for auth-factor hydration timing, assurance-aware counts and integration verification. Engineer retains implementation ownership; Guardian retains canonical record ownership. Keep historical/runtime claims distinct from inspected source facts and human approvals.

## Planning follow-up — 2026-11-28 (AUD-030 / CHG-018)

The subsequent corrected plan resolves AUD-029 R1-R3 at the planning level (EVID-023). Technical G1 is READY for explicit PO approval; the formal G1 gate remains BLOCKED solely pending that approval. This follow-up preserves the approved scope above and does not certify implementation, runtime behavior or task acceptance.

## Plan approval — 2026-11-28 (CHG-019 / EVID-024)

After AUD-030, the Product Owner replied "Aprobado" to the explicit corrected-plan approval question. The unchanged plan hash is recorded in AUD-030/EVID-024. G1 is PASS; Engineer may implement and verify that plan within the scope above. This subsequent plan approval does not change the historical strategic-scope approval or certify implementation, G4, task acceptance or remote operations.

## Owner-approved G4 corrective scope — 2026-11-28 (CHG-021 / EVID-026)

During G4 the Product Owner directly requested the corrections specified in AUD-032 F01–F06: coherent responsive summary layout; project-consistent themed icons; display wording Not set up / Sin configurar instead of Unavailable; authenticator/backup-code dialog spacing and Cancel-left/Verify-right footer; complete dynamic localization of Security/2FA/dialog content; a successful-disable confirmation modal auto-dismissed after three seconds; and a Danger zone / Zona peligrosa heading with trash icon plus account-deletion-dialog spacing.

This explicitly expands the earlier wiring-only visual boundary to these affected surfaces, including account danger/deletion UI and the transient confirmation modal. All corrections must follow the current light/dark/accent tokens, existing breakpoints, smooth easing/transition conventions and dynamic translation system. The copy change supersedes the previous unavailable-display wording only: internal unknown/assurance/error states, exact-count semantics and C1/C2 protections remain intact. Investigate missing data rather than inferring false/zero from absent evidence.

Engineer is authorized to implement these requested corrections, update the task plan/delivery and produce focused verification and targeted G4 reconfirmation. Routine implementation choices within this scope do not require repeating this approval. No backend/schema/RPC/dependency change, new language catalog, remote operation or task acceptance is authorized. The Product Owner confirmed unaffected G4 checks; overall G4 remains FAIL until the identified exceptions are corrected and reconfirmed. Enrollment images/QR/setup secrets must not be stored in governance artifacts.

## Owner-approved G4 refinements — 2026-11-28 (CHG-022 / EVID-027)

The owner requested AUD-033 R01–R05: every summary container must be clickable with pointer and proper keyboard semantics; replace the empty device-status circle with the available count and show localized Manage/Gestionar on the right; center icon/label/status composition on phones; localize CodeInput and download/copy controls; place the trash icon inside the Delete Account button; and display Eliminar Cuenta/Zona Peligrosa (Delete Account/Danger Zone) casing.

The existing disable-only success modal must be replaced with one shared, themed success-check component used for completed initial enrollment (after backup acknowledgement/Done, not backup regeneration) and successful disable. It must show a nonnumeric depletion/progress ring and dismiss after three seconds, with localized success copy, cleanup, focus and reduced-motion support. No persistent lifetime-account flag or backend change is required. This adds the explicitly requested initial-setup feedback while preserving the previous success-only and timer requirements.

The owner explicitly invoked modern-web-guidance. Engineer must read the supplied skill and execute focused search/retrieve before further UI work, then verify its applicable rules without unrelated modal/dependency migrations. Guardian used the skill for the handoff (dialog/html/accessibility/progress-ring/card guides). Routine corrective implementation within R01–R05 is already authorized; update plan/delivery and verify it, without asking for the same approval again. All prior responsive/theme/transition/i18n and C1/C2 protections remain in force. G4 and task acceptance remain unresolved.

## Owner-approved device/confirmation corrections — 2026-11-28 (CHG-023 / EVID-028)

The owner requests AUD-034 D01–D04 after inspecting f917efa: Active devices must remain independent of 2FA setup/disable state. Obtain and derive its count under the actual device access contract, without suppressing an otherwise authorized query solely because factor metadata is omitted. Preserve real ownership/RLS/AAL2 controls, exact totals, missing-count/error integrity and the approved last-30-days activity definition. This is no authorization to weaken security or introduce migrations/backend changes.

The available count belongs only in the icon/status badge. Localized Manage/Gestionar must sit directly below Active devices/Dispositivos activos, bold and using normal foreground theme color. This supersedes the previous right-side Manage instruction in CHG-022, without changing the whole-row link/keyboard interaction. Never hardcode the observed 24 or repeat it below the label.

The shared enrollment/disable confirmation must display its localized success message once, between a centered static check and Done/Listo. Preserve accessible modal naming without a duplicate visible heading. Only the outer circular ring may indicate remaining time; remove native rectangular fill and any progressive check/square effect. Preserve three-second auto-dismissal, success-only/enrollment-completion semantics, regeneration exclusion, timer cleanup, reduced motion, themes/responsiveness/transitions and i18n. Engineer must continue the explicitly requested modern-web-guidance workflow and visually inspect actual rendering, including the native progress suppression and necessary browser fallbacks.

These direct requests authorize routine scoped corrections, plan/delivery updates and focused verification without another approval question. G2/G3 and G4 remain FAIL for the complete correction scope under AUD-034; nineteen existing passing cases do not cover the newly reproduced defects. No task acceptance, new dependency, backend change or remote operation is authorized.

## Technical clarification and owner G4 confirmation — 2026-11-28 (CHG-024 / EVID-029)

AUD-035 verifies D02–D04 and the authorized no-2FA data-shape part of D01 at d504c4f (evidence 2fca688). Device independence does not mean ownership is the only effective policy: 0004 also installs restrictive mfa_assurance_required on devices, requiring AAL2 or no verified server-side factor. Implementation comments/plan/delivery and tests incorrectly omit that gate, so a filtered zero can appear authoritative (C3). This clarifies the already-approved instruction to preserve actual access rules; no strategic scope change or backend/policy weakening is authorized. Engineer must correct count trust and evidence while retaining authorized no-2FA behavior and the approved presentation.

During this audit the owner directly confirmed: “Y ahora si funciona todo perfect como yo esperaba. Podemos proceder a lo siguiente”. Record G4 PASS / USER_APPROVED for the inspected UI/flows, superseding previous human FAIL. Keep that confirmation through a scoped C3 correction unless behavior it covers materially changes. Mandatory G2/G3 remain FAIL until C3 is corrected and independently verified; task closure/next-milestone clearance and final acceptance are not asserted. No repeat scope approval is needed for this technical correction, and no blanket visual recheck is requested.

## C3 verification follow-up — 2026-11-28 (CHG-025 / EVID-030)

AUD-036 closes C3 at 53254c5 (evidence a57e432): device fetching remains independent, while authoritative totals require AAL2 or loaded evidence of no verified factor under the existing effective policy. Filtered verified/unknown-factor AAL1 zeros remain unavailable; real authorized zeros and counts are preserved. Corrected comments, plan/delivery and tests now reflect this contract, with no policy/backend/schema/dependency or presentation changes.

Routine checks, 23 focused browser cases and six independent assurance/zero observations pass. G0–G3 PASS for the reviewed scope; the owner's G4 PASS from AUD-035 remains valid. TASK-016/FR-015 move to AWAITING_ACCEPTANCE; this technical verification is not human formal acceptance. G5 NOT_RUN and G6 N/A; remote delivery and owner merge remain separately gated. No further corrective scope approval or blanket visual recheck is requested.

## Formal task acceptance — 2026-11-28 (CHG-026 / EVID-031)

After AUD-036 VERIFIED and G0–G4 PASS, the Product Owner explicitly accepts TASK-016. Guardian's technical recommendation is positive and unchanged; no additional human approval is pending for feature acceptance. TASK-016/FR-015 are ACCEPTED within this ADR's adapted scope through implementation 53254c5f07e28e968ef77b60ab5c317d24892e60 and evidence a57e432498aa105ac0a5ccaf4c9829d7403c9c6a on task/016-privacy-security. This supersedes the preceding AWAITING_ACCEPTANCE status, without rewriting its history or implying main integration. G5 remains NOT_RUN and G6 N/A; push, PR, deployment and owner merge retain their separate authorization boundaries.

## Post-merge follow-up — 2026-11-28 (CHG-027 / EVID-032)

Accepted implementation is integrated through PR #91 at main ad9b95281fdd7ded11aa1bc0215a5397737e77fa; successful CI run 46205122891 supports implementation G5 PASS. Approval boundaries and scope remain unchanged. The merged implementation worktree and an independently verified merged pnpm-permissions worktree/local branch were removed at the owner's request. Governance records remain on their separate unmerged branch/worktree pending authorized integration; do not delete those unique records. G6 remains N/A, without deployment claims.

## Final integration follow-up — 2026-11-28/29 (CHG-028 / EVID-033)

Governance records were rebased from the audited `5a46a35` onto the merged implementation main and delivered as PR #92 with head `69b4f6ba3a4671dcf9eca9d8c7e5645fb10b2c34`; the PR merged at `702d6d38b9f0a9043e6ebcc68cae5f34a97a4336` with CI `46206195158` pass. The canonical `.pif/` records are now integrated, both implementation and governance deliveries have G5 PASS, and the merged governance worktree/local branch were removed with non-force Git commands after ancestry and record verification. Only the primary checkout remains; remote merged branches were intentionally left untouched by owner decision. This closes the documentary integration of ADR-003 without changing accepted scope, approval boundaries, G6 N/A, or any runtime/live-DB claim.
