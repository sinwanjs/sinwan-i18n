/**
 * The reactive layer: the current locale and its catalogs live in Sinwan
 * signals, so `t()` and the formatters re-run wherever they are read (JSX,
 * `computed`, `effect`) when the locale changes.
 */

import { batch, computed, effect, signal, type CleanupFn, type Computed } from "sinwan/reactivity";

import { flattenMessages, type Messages } from "./format/catalog.ts";
import { createFormatters, toValidDate, type DateInput } from "./format/formatters.ts";
import { formatMessage, type MessageParams } from "./format/message.ts";

export type Direction = "ltr" | "rtl";

/** Every dotted key of a catalog: `{ sales: { title: "" } }` gives `"sales.title"`. */
export type DotPaths<T> = {
  [K in keyof T & string]: T[K] extends string ? K : T[K] extends object ? `${K}.${DotPaths<T[K]>}` : never;
}[keyof T & string];

/** The keys `t()` accepts: the reference catalog's keys, or any string without one. */
export type KeysOf<M> = [keyof M] extends [never] ? string : DotPaths<M>;

export interface I18nOptions<L extends string, M extends object> {
  /** Every supported locale, as the app names them (`"en"`, `"fr"`, `"ar"`). */
  locales: readonly L[];
  /** Used for keys the current locale lacks, and by `detectLocale` when nothing matches. */
  fallback: NoInfer<L>;
  /** The locale before the first `setLocale` (default: `fallback`). Its catalog is not loaded until then. */
  initial?: NoInfer<L>;
  /** Locales written right to left. */
  rtl?: readonly NoInfer<L>[];
  /** The `Intl` tag per locale (default: the locale itself), e.g. `{ ar: "ar-MA-u-nu-latn" }`. */
  intl?: Partial<Record<L, string>>;
  /** Loads a locale's catalog, e.g. `async (locale) => (await import(`./locales/${locale}.json`)).default`. */
  load: (locale: L) => Promise<unknown>;
  /**
   * A catalog bundled with the app (usually English). It types the keys of
   * `t()` and is the last resort for keys no loaded catalog has.
   */
  reference?: M;
  /** A key not found in the current locale's catalog (`t` then uses the fallback, the reference, or the key). */
  onMissing?: (key: string, locale: L) => void;
  /** A malformed message or a missing value (see `formatMessage`), or an invalid date given to a date formatter. */
  onError?: (error: Error) => void;
}

export interface I18n<L extends string, K extends string = string> {
  readonly locales: readonly L[];
  readonly fallback: L;
  /** The current locale. Change it with `setLocale`. */
  readonly locale: Computed<L>;
  readonly dir: Computed<Direction>;
  /** The `Intl` tag of the current locale. */
  readonly intlLocale: Computed<string>;
  /** A catalog is loading. */
  readonly loading: Computed<boolean>;
  /** Loads the locale's catalog (and the fallback's), then switches in one batch. The latest call wins. */
  setLocale(locale: L): Promise<void>;
  isLocale(value: unknown): value is L;
  /** The message for `key` in the current locale, with `params` filled in. */
  t(key: K, params?: MessageParams): string;
  n(value: number, options?: Intl.NumberFormatOptions): string;
  money(minor: number, currency: string, options?: Intl.NumberFormatOptions): string;
  date(value: DateInput, options?: Intl.DateTimeFormatOptions): string;
  time(value: DateInput, options?: Intl.DateTimeFormatOptions): string;
  dateTime(value: DateInput, options?: Intl.DateTimeFormatOptions): string;
  relative(value: DateInput, now?: number): string;
  list(items: readonly string[], options?: Intl.ListFormatOptions): string;
}

export function createI18n<const L extends string, const M extends object = Record<never, never>>(
  options: I18nOptions<L, M>,
): I18n<L, KeysOf<M>> {
  const { locales, fallback } = options;
  const isLocale = (value: unknown): value is L => typeof value === "string" && (locales as readonly string[]).includes(value);
  if (!isLocale(fallback)) throw new RangeError(`The fallback "${fallback}" is not one of the locales`);
  const initial = options.initial ?? fallback;
  if (!isLocale(initial)) throw new RangeError(`The initial locale "${initial}" is not one of the locales`);

  const reference = flattenMessages(options.reference ?? {});
  const current = signal<L>(initial);
  const catalogs = signal<Partial<Record<L, Map<string, string>>>>({});
  const pending = signal(0);
  const inflight = new Map<L, Promise<Map<string, string>>>();
  const reported = new Set<string>();
  let latest = 0;

  const locale = computed(() => current.value);
  const dir = computed<Direction>(() => (options.rtl?.includes(current.value) ? "rtl" : "ltr"));
  const intlLocale = computed(() => options.intl?.[current.value] ?? current.value);
  const loading = computed(() => pending.value > 0);
  const format = () => createFormatters(intlLocale.value);
  /** An invalid date formats as `""`; report it like a bad message value. */
  const checkDate = (value: DateInput): void => {
    if (toValidDate(value) === null) options.onError?.(new RangeError(`Invalid date: ${String(value)}`));
  };

  const loadCatalog = (target: L): Promise<Map<string, string>> => {
    let request = inflight.get(target);
    if (!request) {
      request = options.load(target).then(flattenMessages);
      inflight.set(target, request);
      request.catch(() => inflight.delete(target));
    }
    return request;
  };

  const setLocale = async (next: L): Promise<void> => {
    if (!isLocale(next)) throw new RangeError(`"${String(next)}" is not one of the locales`);
    const request = ++latest;
    pending.value++;
    try {
      const wanted = next === fallback ? [next] : [next, fallback];
      const loaded = await Promise.all(wanted.map(async (target) => [target, await loadCatalog(target)] as const));
      batch(() => {
        catalogs.value = { ...catalogs.peek(), ...Object.fromEntries(loaded) };
        if (request === latest) current.value = next;
      });
    } finally {
      pending.value--;
    }
  };

  const missing = (key: string, at: L) => {
    const id = `${at}\u0000${key}`;
    if (reported.has(id)) return;
    reported.add(id);
    options.onMissing?.(key, at);
  };

  const t = (key: string, params?: MessageParams): string => {
    const at = current.value;
    const tables = catalogs.value;
    let message = tables[at]?.get(key);
    if (message === undefined) {
      // Only once the locale's catalog is in: before that, every key would count as missing.
      if (tables[at]) missing(key, at);
      message = tables[fallback]?.get(key) ?? reference.get(key);
    }
    if (message === undefined) return key;
    return formatMessage(message, params, intlLocale.value, { onError: options.onError });
  };

  return {
    locales,
    fallback,
    locale,
    dir,
    intlLocale,
    loading,
    setLocale,
    isLocale,
    t,
    n: (value, numberOptions) => format().number(value, numberOptions),
    money: (minor, currency, numberOptions) => format().money(minor, currency, numberOptions),
    date: (value, dateOptions) => (checkDate(value), format().date(value, dateOptions)),
    time: (value, dateOptions) => (checkDate(value), format().time(value, dateOptions)),
    dateTime: (value, dateOptions) => (checkDate(value), format().dateTime(value, dateOptions)),
    relative: (value, now) => (checkDate(value), format().relative(value, now)),
    list: (items, listOptions) => format().list(items, listOptions),
  };
}

/**
 * The first candidate the app supports, else the fallback. Each candidate
 * (case-insensitive, `_` read as `-`) matches by exact tag, then by its
 * language (`fr-FR` → `fr`), then by a regional locale of that language
 * (`pt` or `pt-PT` → `pt-BR`). Pass candidates in priority order: the stored
 * choice, the account's language, then `navigator.languages`.
 */
export function detectLocale<L extends string>(
  i18n: Pick<I18n<L, string>, "locales" | "fallback">,
  candidates: Iterable<string | null | undefined>,
): L {
  const byLower = new Map(i18n.locales.map((locale) => [locale.toLowerCase(), locale]));
  const languageOf = (tag: string) => tag.toLowerCase().split("-")[0];
  for (const candidate of candidates) {
    if (!candidate) continue;
    const lower = candidate.toLowerCase().replaceAll("_", "-");
    const language = languageOf(lower);
    const match =
      byLower.get(lower) ??
      byLower.get(language) ??
      i18n.locales.find((locale) => languageOf(locale) === language);
    if (match) return match;
  }
  return i18n.fallback;
}

/**
 * Keeps `lang` and `dir` of `target` (default `<html>`) on the current locale.
 * Returns the stop function. Without a target and without a `document` (a
 * server render of shared code) it does nothing.
 */
export function syncDocument(
  i18n: Pick<I18n<string, string>, "locale" | "dir">,
  target?: { lang: string; dir: string },
): CleanupFn {
  const element = target ?? (typeof document === "undefined" ? null : document.documentElement);
  if (!element) return () => {};
  return effect(() => {
    element.lang = i18n.locale.value;
    element.dir = i18n.dir.value;
  });
}
