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
  /** `""` for an invalid date (also `time`, `dateTime`, `relative`). */
  date(value: DateInput, options?: Intl.DateTimeFormatOptions): string;
  time(value: DateInput, options?: Intl.DateTimeFormatOptions): string;
  dateTime(value: DateInput, options?: Intl.DateTimeFormatOptions): string;
  /**
   * "5 minutes ago", "in 2 days", "yesterday"; under 45 seconds, the locale's
   * "now". A value that rounds to the next unit uses it ("1 hour ago", not
   * "60 minutes ago").
   */
  relative(value: DateInput, now?: number): string;
  list(items: readonly string[], options?: Intl.ListFormatOptions): string;
}

/**
 * Units from the largest: their size in seconds, and how many of them make
 * the next larger unit (a rounded value that reaches it moves up a unit).
 */
const RELATIVE_UNITS: readonly (readonly [Intl.RelativeTimeFormatUnit, number, number])[] = [
  ["year", 365 * 24 * 60 * 60, Number.POSITIVE_INFINITY],
  ["month", 30 * 24 * 60 * 60, 12],
  ["week", 7 * 24 * 60 * 60, 30 / 7],
  ["day", 24 * 60 * 60, 7],
  ["hour", 60 * 60, 24],
  ["minute", 60, 60],
];

const DATE: Intl.DateTimeFormatOptions = { dateStyle: "medium" };
const TIME: Intl.DateTimeFormatOptions = { timeStyle: "short" };
const DATE_TIME: Intl.DateTimeFormatOptions = { dateStyle: "medium", timeStyle: "short" };

/** The `Date` of a value, or `null` when it is not a valid date. */
export function toValidDate(value: DateInput): Date | null {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function relative(locale: string, date: Date, now: number): string {
  const seconds = Math.round((date.getTime() - now) / 1000);
  const format = getRelativeFormat(locale, { numeric: "auto" });
  if (Math.abs(seconds) < 45) return format.format(0, "second");
  // The largest unit the distance reaches (a minute at least) …
  let index = RELATIVE_UNITS.findIndex(([, size]) => Math.abs(seconds) >= size);
  if (index === -1) index = RELATIVE_UNITS.length - 1;
  let [unit, size, carry] = RELATIVE_UNITS[index]!;
  let amount = Math.round(seconds / size);
  // … moved up while the rounded amount makes a whole larger unit.
  while (index > 0 && Math.abs(amount) >= carry) {
    index--;
    [unit, size, carry] = RELATIVE_UNITS[index]!;
    amount = Math.round(seconds / size) || Math.sign(seconds);
  }
  return format.format(amount, unit);
}

/** Formats a valid date, or returns `""` for an invalid one (`Intl` would throw). */
function withDate(value: DateInput, format: (date: Date) => string): string {
  const date = toValidDate(value);
  return date === null ? "" : format(date);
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
    date: (value, options = DATE) => withDate(value, (date) => getDateFormat(locale, options).format(date)),
    time: (value, options = TIME) => withDate(value, (date) => getDateFormat(locale, options).format(date)),
    dateTime: (value, options = DATE_TIME) => withDate(value, (date) => getDateFormat(locale, options).format(date)),
    relative: (value, now = Date.now()) => withDate(value, (date) => relative(locale, date, now)),
    list: (items, options) => getListFormat(locale, options).format(items),
  };
  formatters.set(locale, made);
  return made;
}
