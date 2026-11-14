/**
 * sinwan-i18n — Public API
 *
 * Reactive translations for Sinwan: JSON catalogs loaded per locale, an ICU
 * subset (plural, select) on `Intl.PluralRules`, `Intl` value formatting, and
 * the text direction of each locale. The pure layer is also published alone
 * as `sinwan-i18n/format`.
 */

export * from "./format/index.ts";
export {
  createI18n,
  detectLocale,
  syncDocument,
  type Direction,
  type DotPaths,
  type I18n,
  type I18nOptions,
  type KeysOf,
} from "./i18n.ts";
