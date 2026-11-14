/**
 * Locale-aware value formatting on cached `Intl` objects: numbers, money in
 * minor units, dates, relative times and lists.
 */

import { getDateFormat, getListFormat, getNumberFormat, getRelativeFormat } from "./intl.ts";

export type DateInput = Date | string | number;

export interface Formatters {
  /** The BCP 47 tag these formatters use. */
  readonly locale: string;
  number(value: number, options?: Intl.NumberFormatOptions): string;
  /**
   * An amount kept in minor units (cents, centimes) as money: `123450, "MAD"`
   * is 1,234.50 MAD. The currency's own decimal places decide the scale.
   */
  money(minor: number, currency: string, options?: Intl.NumberFormatOptions): string;
  date(value: DateInput, options?: Intl.DateTimeFormatOptions): string;
  time(value: DateInput, options?: Intl.DateTimeFormatOptions): string;
  dateTime(value: DateInput, options?: Intl.DateTimeFormatOptions): string;
  /** "5 minutes ago", "in 2 days", "yesterday"; under 45 seconds, the locale's "now". */
  relative(value: DateInput, now?: number): string;
  list(items: readonly string[], options?: Intl.ListFormatOptions): string;
}

const RELATIVE_UNITS: readonly (readonly [Intl.RelativeTimeFormatUnit, number])[] = [
  ["year", 365 * 24 * 60 * 60],
  ["month", 30 * 24 * 60 * 60],
  ["week", 7 * 24 * 60 * 60],
  ["day", 24 * 60 * 60],
  ["hour", 60 * 60],
  ["minute", 60],
];

const DATE: Intl.DateTimeFormatOptions = { dateStyle: "medium" };
const TIME: Intl.DateTimeFormatOptions = { timeStyle: "short" };
const DATE_TIME: Intl.DateTimeFormatOptions = { dateStyle: "medium", timeStyle: "short" };

function toDate(value: DateInput): Date {
  return value instanceof Date ? value : new Date(value);
}

function relative(locale: string, value: DateInput, now: number): string {
  const seconds = Math.round((toDate(value).getTime() - now) / 1000);
  const format = getRelativeFormat(locale, { numeric: "auto" });
  if (Math.abs(seconds) < 45) return format.format(0, "second");
  for (const [unit, size] of RELATIVE_UNITS) {
    if (Math.abs(seconds) >= size) return format.format(Math.round(seconds / size), unit);
  }
  return format.format(Math.round(seconds / 60), "minute");
}

const formatters = new Map<string, Formatters>();

/** The formatters for `locale`, created once per locale. */
export function createFormatters(locale: string): Formatters {
  const hit = formatters.get(locale);
  if (hit) return hit;
  const made: Formatters = {
    locale,
    number: (value, options) => getNumberFormat(locale, options).format(value),
    money(minor, currency, options) {
      const format = getNumberFormat(locale, { style: "currency", currency, ...options });
      const digits = getNumberFormat(locale, { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
      return format.format(minor / 10 ** digits);
    },
    date: (value, options = DATE) => getDateFormat(locale, options).format(toDate(value)),
    time: (value, options = TIME) => getDateFormat(locale, options).format(toDate(value)),
    dateTime: (value, options = DATE_TIME) => getDateFormat(locale, options).format(toDate(value)),
    relative: (value, now = Date.now()) => relative(locale, value, now),
    list: (items, options) => getListFormat(locale, options).format(items),
  };
  formatters.set(locale, made);
  return made;
}
