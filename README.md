# sinwan-i18n

Reactive translations for [Sinwan](https://sinwanjs.com): JSON catalogs loaded per locale, ICU `plural` and `select` on `Intl.PluralRules` (Arabic's six forms included), `Intl` number, money, date and list formatting, and right-to-left locales.

```sh
bun add sinwan-i18n
```

## Catalogs are JSON

One file per locale, grouped by area. English (or whichever you write first) is the reference.

```json
// src/locales/en.json
{
  "nav": { "sales": "Sales" },
  "stock": { "low": "{count, plural, one {# product is low} other {# products are low}}" }
}
```

```json
// src/locales/ar.json
{
  "nav": { "sales": "المبيعات" },
  "stock": { "low": "{count, plural, zero {لا منتجات} one {منتج واحد} two {منتجان} few {# منتجات} many {# منتجًا} other {# منتج}}" }
}
```

## Set up

```ts
import { createI18n, detectLocale, syncDocument } from "sinwan-i18n";
import en from "./locales/en.json";

export const i18n = createI18n({
  locales: ["en", "fr", "ar"],
  fallback: "fr",
  rtl: ["ar"],
  intl: { en: "en-MA", fr: "fr-MA", ar: "ar-MA-u-nu-latn" }, // Western digits in Arabic
  reference: en, // types the keys of t() and backs up missing ones
  load: async (locale) => (await import(`./locales/${locale}.json`)).default,
  onMissing: (key, locale) => console.warn(`[i18n] ${locale} is missing "${key}"`),
});

await i18n.setLocale(detectLocale(i18n, [localStorage.getItem("locale"), ...navigator.languages]));
syncDocument(i18n); // keeps <html lang dir> on the current locale
```

## Use

```tsx
<h1>{i18n.t("nav.sales")}</h1>
<p>{i18n.t("stock.low", { count: 3 })}</p>
<p>{i18n.money(123450, "MAD")}</p>   {/* 1.234,50 MAD in fr-MA */}
<time>{i18n.relative(sale.createdAt)}</time>
```

`t()` and the formatters read the locale signal, so JSX, `computed` and `effect` update when `setLocale` switches. A key outside the reference catalog is a type error.

| API | What it does |
| --- | --- |
| `setLocale(locale)` | Loads that catalog and the fallback's, then switches in one batch. The latest call wins; a failed load keeps the current locale. |
| `locale`, `dir`, `intlLocale`, `loading` | Read-only signals. |
| `t(key, params?)` | The message in the current locale, then the fallback, then the reference, then the key itself. |
| `n`, `money`, `date`, `time`, `dateTime`, `relative`, `list` | `Intl` formatting in the current locale. `money` takes minor units. |
| `detectLocale(i18n, candidates)` | The first supported candidate, by exact tag then by language, else the fallback. |
| `syncDocument(i18n, target?)` | Keeps `lang` and `dir` of `<html>` (or `target`) current. Returns a stop function. |

## With the Sinwan compiler

`sinwan-compiler` 1.2.0 or later knows that an object made by `createI18n` is reactive, including when it is imported from another module (`@/lib/i18n`). So translations in JSX update in place when the locale changes, with no wrapping by hand:

```tsx
import { i18n, t } from "@/lib/i18n"; // export const { t } = i18n;

<section title={i18n.t("nav.sales")}>          {/* attribute */}
  <h1>{i18n.t("nav.sales")}</h1>               {/* child */}
  <Badge label={t("stock.low", { count })} />  {/* component prop */}
  <p>{i18n.money(total, "MAD")}</p>            {/* formatter */}
</section>
```

The DOM nodes stay the same, and component state survives a switch.

Some code runs once by design: module-level code, event handlers, and a component-body `const`.
- Store keys in constants, not translated text.
- Use `computed(() => i18n.t(...))` for a value you keep.
- Write table headers and other render callbacks as JSX: `header: () => <>{i18n.t("sales.total")}</>`.

The compiler's `dev` mode warns about a `const` that snapshots a translation used in JSX.

## Message syntax

A subset of ICU MessageFormat:

- `{name}`: a value; numbers use the locale's digits.
- `{count, plural, =0 {…} one {…} few {…} other {…}}`: exact `=N` first, then the `Intl.PluralRules` category; `#` is the formatted count.
- `{role, select, owner {…} other {…}}`.
- `''` is an apostrophe, and `'{…}'` is literal. A lone apostrophe, as in French `l'article`, stays as written.

A malformed message is shown as written, and a missing value stays `{name}`. Both are reported to `onError`.

## On a server

`sinwan-i18n/format` is the same formatting without Sinwan or the DOM:

```ts
import { createFormatters, flattenMessages, formatMessage } from "sinwan-i18n/format";

const ar = flattenMessages(await Bun.file("src/i18n/ar.json").json());
formatMessage(ar.get("stock.low")!, { count: 11 }, "ar-MA-u-nu-latn"); // "11 منتجًا"
createFormatters("fr-MA").money(123450, "MAD");                       // "1.234,50 MAD"
```

## License

MIT
