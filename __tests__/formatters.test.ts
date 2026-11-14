import { describe, expect, it } from "bun:test";

import { createFormatters, flattenMessages } from "../src/format/index.ts";

const AR = "ar-MA-u-nu-latn";
const NOW = Date.parse("2026-11-14T12:00:00.000Z");
const ago = (seconds: number) => new Date(NOW - seconds * 1000).toISOString();

/** Intl uses no-break and narrow no-break spaces; compare them as plain spaces. */
const plain = (text: string) => text.replace(/\s/g, " ");

describe("createFormatters", () => {
  it("is created once per locale", () => {
    expect(createFormatters("fr-MA")).toBe(createFormatters("fr-MA"));
    expect(createFormatters("fr-MA").locale).toBe("fr-MA");
  });

  it("formats numbers per locale, with Western digits in Moroccan Arabic", () => {
    expect(createFormatters("en-MA").number(1234.5)).toBe("1,234.5");
    expect(createFormatters("fr-MA").number(1234.5)).toBe("1.234,5");
    expect(createFormatters(AR).number(1234.5)).toBe("1.234,5");
    expect(createFormatters("en").number(0.256, { style: "percent" })).toBe("26%");
  });

  it("formats money from minor units on the currency's own scale", () => {
    expect(plain(createFormatters("fr-MA").money(123450, "MAD"))).toBe("1.234,50 MAD");
    expect(plain(createFormatters("en-MA").money(123450, "MAD"))).toBe("MAD 1,234.50");
    expect(createFormatters("en").money(500, "JPY")).toBe("¥500");
    expect(createFormatters(AR).money(123450, "MAD")).toContain("1.234,50");
    expect(createFormatters("en").money(123456, "USD", { maximumFractionDigits: 0 })).toBe("$1,235");
  });

  it("formats dates and times from a Date, an ISO string or a timestamp", () => {
    const f = createFormatters("fr-MA");
    const utc = { timeZone: "UTC" } as const;
    expect(f.date("2026-11-14T10:00:00Z", { dateStyle: "medium", ...utc })).toBe("14 nov. 2026");
    expect(f.time(new Date("2026-11-14T10:05:00Z"), { timeStyle: "short", ...utc })).toBe("10:05");
    expect(f.dateTime(Date.parse("2026-11-14T10:05:00Z"), { dateStyle: "short", timeStyle: "short", ...utc })).toBe("14/11/2026 10:05");
    expect(f.date(NOW)).toBeString();
    expect(f.time(NOW)).toBeString();
    expect(f.dateTime(NOW)).toBeString();
  });

  it("reads relative times naturally", () => {
    const en = createFormatters("en");
    expect(en.relative(ago(10), NOW)).toBe("now");
    expect(en.relative(ago(50), NOW)).toBe("1 minute ago");
    expect(en.relative(ago(3 * 3600), NOW)).toBe("3 hours ago");
    expect(en.relative(ago(26 * 3600), NOW)).toBe("yesterday");
    expect(en.relative(ago(-2 * 86400), NOW)).toBe("in 2 days");
    expect(en.relative(ago(400 * 86400), NOW)).toBe("last year");
    expect(createFormatters("fr").relative(ago(26 * 3600), NOW)).toBe("hier");
    expect(createFormatters(AR).relative(ago(10), NOW)).toBe("الآن");
    expect(en.relative(Date.now())).toBe("now");
  });

  it("formats lists", () => {
    expect(createFormatters("en").list(["a", "b", "c"])).toBe("a, b, and c");
    expect(createFormatters("fr").list(["a", "b"], { type: "disjunction" })).toBe("a ou b");
  });
});

describe("flattenMessages", () => {
  it("keys nested messages by dotted path and skips other values", () => {
    const flat = flattenMessages({ sales: { title: "Sales", empty: { title: "None" } }, count: 3, list: ["x"], none: null, top: "Top" });
    expect([...flat.entries()]).toEqual([
      ["sales.title", "Sales"],
      ["sales.empty.title", "None"],
      ["top", "Top"],
    ]);
  });

  it("gives nothing for a value that is not a catalog", () => {
    expect(flattenMessages("text").size).toBe(0);
    expect(flattenMessages(undefined).size).toBe(0);
  });
});
