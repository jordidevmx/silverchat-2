import assert from "node:assert/strict";
import test from "node:test";
import { interpolate, localize, translate } from "../src/i18n/index.ts";
import { isSupportedLanguage } from "../src/lib/language-registry.ts";

test("english resolves to the source string", () => {
  assert.equal(localize("en", "Owner", "Propietario"), "Owner");
  assert.equal(translate("en", "Owner"), "Owner");
});

test("spanish prefers the catalog and falls back to the inline translation", () => {
  assert.equal(localize("es", "Owner", "Propietario"), "Propietario");
  assert.equal(translate("es", "Owner"), "Propietario");
  // A source missing from the catalog still uses the inline Spanish copy.
  assert.equal(
    localize("es", "Untranslated sample", "Muestra sin traducir"),
    "Muestra sin traducir",
  );
  // Without any Spanish copy, the source is the last resort.
  assert.equal(translate("es", "Untranslated sample"), "Untranslated sample");
});

test("interpolation replaces named placeholders and keeps unknown ones", () => {
  assert.equal(interpolate("Hello {name}", { name: "Ana" }), "Hello Ana");
  assert.equal(interpolate("Hello {name}", {}), "Hello {name}");
  assert.equal(
    interpolate("{count} members", { count: 3 }),
    "3 members",
    "numeric parameters are stringified",
  );
});

test("params are applied to the resolved template", () => {
  assert.equal(localize("es", "Hello {name}", "Hola {name}", { name: "Ana" }), "Hola Ana");
});

test("supported languages are validated from the single registry", () => {
  assert.equal(isSupportedLanguage("en"), true);
  assert.equal(isSupportedLanguage("es"), true);
  assert.equal(isSupportedLanguage("fr"), false);
  assert.equal(isSupportedLanguage(""), false);
  assert.equal(isSupportedLanguage(null), false);
  assert.equal(isSupportedLanguage(undefined), false);
});
