/**
 * Cached `Intl` objects. Building one is costly, and every message and value
 * formatted in a locale reuses the same few, keyed by locale and options.
 */

const pluralRules = new Map<string, Intl.PluralRules>();
const numberFormats = new Map<string, Intl.NumberFormat>();
const dateFormats = new Map<string, Intl.DateTimeFormat>();
const relativeFormats = new Map<string, Intl.RelativeTimeFormat>();
const listFormats = new Map<string, Intl.ListFormat>();

function cached<T>(cache: Map<string, T>, key: string, create: () => T): T {
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  const made = create();
  cache.set(key, made);
  return made;
}

function keyOf(locale: string, options: object | undefined): string {
  return options === undefined ? locale : `${locale}|${JSON.stringify(options)}`;
}

export function getPluralRules(locale: string): Intl.PluralRules {
  return cached(pluralRules, locale, () => new Intl.PluralRules(locale));
}

export function getNumberFormat(locale: string, options?: Intl.NumberFormatOptions): Intl.NumberFormat {
  return cached(numberFormats, keyOf(locale, options), () => new Intl.NumberFormat(locale, options));
}

export function getDateFormat(locale: string, options?: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  return cached(dateFormats, keyOf(locale, options), () => new Intl.DateTimeFormat(locale, options));
}

export function getRelativeFormat(locale: string, options?: Intl.RelativeTimeFormatOptions): Intl.RelativeTimeFormat {
  return cached(relativeFormats, keyOf(locale, options), () => new Intl.RelativeTimeFormat(locale, options));
}

export function getListFormat(locale: string, options?: Intl.ListFormatOptions): Intl.ListFormat {
  return cached(listFormats, keyOf(locale, options), () => new Intl.ListFormat(locale, options));
}
