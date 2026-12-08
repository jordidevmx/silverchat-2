# Multilanguage i18n Foundation — Design

**Date:** 2026-12-07
**Status:** Approved by the owner (`Implementa` after the approach conversation)

## Intent

Remove hardcoded English across the application and make every user-facing string
resolvable through a catalog that supports adding languages beyond `en`/`es`
without rewriting components.

## Decisions

- **English source strings are the keys.** The app already uses English-keyed
  dictionaries (`t`, `useChatText`, `useCallText`, `useAuthText`), so this avoids
  a 1,000-key semantic rewrite while keeping a single translation surface.
- **No new dependency.** `i18next` was considered and rejected: it contradicts
  the existing zero-dependency i18n decision and would require migrating every
  call site. The hand-rolled core is small and typed.
- **`say(en, es)` remains the compatibility API.** It now resolves through
  `localize`, so a future language can override any source string from its
  catalog while Spanish keeps its existing inline copy.
- **One language registry.** `src/lib/language-registry.ts` owns supported codes,
  labels, direction, validation, and tag matching. UI pickers, auth validation,
  email locale validation, and the settings type derive from it.
- **Database accepts open language codes.** A forward migration converts
  `language_preference` from an `en`/`es` enum to `text` with a BCP 47 shape
  check, so adding a language is not a schema change.
- **Infrastructure only for new languages.** No third language is added in this
  change; the owner asked for readiness.
- **Generated key inventory.** `pnpm i18n:extract` writes
  `src/i18n/locales/source-keys.json` for translators.

## Scope

In: translation core, registry, provider/feature helper delegation, hardcoded UI
copy across `src/`, non-React error and notification copy, dynamic templates with
parameters, database migration, auth/email locale derivation, language pickers,
tests, documentation.

Out: adding a real third language, RTL layout styling, lazy-loading catalogs,
database apply to Staging/Production (requires separate authorization).

## Verification

- `pnpm typecheck`
- `pnpm test` (all suites, including new `tests/i18n.test.ts`)
- `pnpm exec biome check` on changed files
- Manual review of the residual hardcoded-English audit
