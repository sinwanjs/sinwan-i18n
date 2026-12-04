# Changelog

All notable changes to **sinwan-i18n** are documented in this file. The format follows [Keep a Changelog](https://keepachangelog.com/) and sinwan-i18n adheres to [Semantic Versioning](https://semver.org/).

## [1.1.0] — Locale Detection, Relative Times, Invalid Dates, Agent Docs

### Added

- **Agent docs** (`agents/`, shipped in the package): one `agents/llms.<name>.txt` per source file (`agents/format/…` for `sinwan-i18n/format`): purpose, every export, how it works, runnable examples, pitfalls; and a root `agents/llms.txt` with the rules for translation code. Every `dist/**/*.d.ts` starts with a pointer to its doc.
- **`check:agents`** script (in CI and `prepublishOnly`): fails when a source file has no doc, a doc misses an export of its file, or the root index misses a doc.
- **`onError` reports invalid dates** given to the instance's `date`, `time`, `dateTime` and `relative` (`RangeError: Invalid date: …`).

### Fixed

- **`detectLocale` read only the first `_`**: `zh_Hant_TW` now matches `zh-Hant-TW`.
- **`detectLocale` never matched a bare language to a regional locale**: `pt` (or `pt-PT`) now matches `pt-BR`, `en-US` matches `en-GB`, after exact and language matches.
- **`relative` named the next unit's size**: "60 minutes ago", "24 hours ago", "12 months ago" are now "1 hour ago", "yesterday", "last year" (a rounded amount that makes a whole larger unit moves up).
- **Date formatters threw on an invalid date** (`RangeError` from `Intl`), breaking the render: `date`, `time`, `dateTime` and `relative` return `""`.
- **`syncDocument` threw without a DOM** (`document is not defined`) in shared code rendered on a server: without a target and a `document` it does nothing.

## [1.0.0] — Reactive Translations for Sinwan

The first release. Pair with **sinwan 2.0.0** or later. The reactive layer reads `signal`, `computed`, `effect` and `batch` from `sinwan/reactivity` and does not ship a second runtime.

### Added

- **`createI18n`**: locales, a fallback, right-to-left locales and an `Intl` tag per locale. JSON catalogs load lazily, one locale at a time; `setLocale` lets the latest call win and keeps the current locale when a load fails.
- **`t(key, params)`**: reactive lookup in the current locale, then the fallback, then the bundled reference catalog, then the key. The reference catalog's dotted paths type the keys, so a typo fails typecheck. `onMissing` reports each miss once.
- **Formatters on the instance**: `n`, `money` (minor units on the currency's own scale), `date`, `time`, `dateTime`, `relative` and `list`, all in the current locale.
- **`detectLocale`** (stored choice, account, browser languages, by exact tag then by language) and **`syncDocument`** (`<html lang dir>`).
- **Live in JSX with `sinwan-compiler` 1.2.0+**: the compiler treats a `createI18n` instance, and functions taken from it (`export const { t } = i18n`), as reactive imports. Children, attributes, component props and formatters update in place on `setLocale`. A compiled-JSX test checks this against the real renderer.
- **`sinwan-i18n/format`**: the pure layer, free of Sinwan and the DOM, for servers. It provides `formatMessage` (ICU `{name}`, `plural` with `=N`, `#` and every `Intl.PluralRules` category, `select`, and ICU quoting that keeps French apostrophes), `createFormatters` and `flattenMessages`. Parsed messages and `Intl` objects are cached.
