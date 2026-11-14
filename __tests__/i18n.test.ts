import { describe, expect, it } from "bun:test";
import { effect, nextTick } from "sinwan/reactivity";

import { createI18n, detectLocale, syncDocument, type DotPaths } from "../src/index.ts";

const en = { nav: { sales: "Sales" }, stock: { low: "{count, plural, one {# product is low} other {# products are low}}" }, onlyEn: "English only" } as const;
const catalogs: Record<"en" | "fr" | "ar", unknown> = {
  en,
  fr: { nav: { sales: "Ventes" }, stock: { low: "{count, plural, one {# produit en rupture} other {# produits en rupture}}" } },
  ar: { nav: { sales: "المبيعات" }, stock: { low: "{count, plural, zero {لا منتجات} one {منتج واحد} two {منتجان} few {# منتجات} many {# منتجًا} other {# منتج}}" } },
};

function setup(overrides: { onMissing?: (key: string, locale: string) => void; load?: (locale: "en" | "fr" | "ar") => Promise<unknown> } = {}) {
  const loads: string[] = [];
  const i18n = createI18n({
    locales: ["en", "fr", "ar"],
    fallback: "fr",
    rtl: ["ar"],
    intl: { en: "en-MA", fr: "fr-MA", ar: "ar-MA-u-nu-latn" },
    reference: en,
    load:
      overrides.load ??
      (async (locale) => {
        loads.push(locale);
        return catalogs[locale];
      }),
    onMissing: overrides.onMissing,
  });
  return { i18n, loads };
}

/** Intl uses no-break and narrow no-break spaces; compare them as plain spaces. */
const plain = (text: string) => text.replace(/\s/g, " ");

describe("createI18n", () => {
  it("starts on the fallback with the reference catalog, before any load", () => {
    const { i18n, loads } = setup();
    expect(i18n.locale.value).toBe("fr");
    expect(i18n.dir.value).toBe("ltr");
    expect(i18n.t("nav.sales")).toBe("Sales");
    expect(i18n.t("missing.key" as DotPaths<typeof en>)).toBe("missing.key");
    // @ts-expect-error a typo is not a key of the reference catalog
    expect(i18n.t("nav.salez")).toBe("nav.salez");
    expect(loads).toEqual([]);
  });

  it("loads only the asked locale and the fallback, then switches", async () => {
    const { i18n, loads } = setup();
    await i18n.setLocale("ar");
    expect(loads.sort()).toEqual(["ar", "fr"]);
    expect(i18n.locale.value).toBe("ar");
    expect(i18n.dir.value).toBe("rtl");
    expect(i18n.intlLocale.value).toBe("ar-MA-u-nu-latn");
    expect(i18n.t("nav.sales")).toBe("المبيعات");
    expect(i18n.t("stock.low", { count: 11 })).toBe("11 منتجًا");
    await i18n.setLocale("fr");
    expect(loads).toHaveLength(2);
    expect(i18n.t("stock.low", { count: 0 })).toBe("0 produit en rupture");
  });

  it("falls back to the fallback locale, then the reference, and reports each miss once", async () => {
    const misses: string[] = [];
    const { i18n } = setup({ onMissing: (key, locale) => misses.push(`${locale}:${key}`) });
    await i18n.setLocale("ar");
    expect(i18n.t("onlyEn")).toBe("English only");
    expect(i18n.t("onlyEn")).toBe("English only");
    expect(misses).toEqual(["ar:onlyEn"]);
  });

  it("re-runs readers when the locale changes", async () => {
    const { i18n } = setup();
    await i18n.setLocale("en");
    const seen: string[] = [];
    const stop = effect(() => {
      seen.push(`${i18n.t("nav.sales")} ${i18n.n(1234.5)}`);
    });
    await i18n.setLocale("fr");
    await nextTick();
    stop();
    expect(seen).toEqual(["Sales 1,234.5", "Ventes 1.234,5"]);
  });

  it("lets the latest setLocale win", async () => {
    let release: () => void = () => {};
    const slow = new Promise<void>((resolve) => (release = resolve));
    const { i18n } = setup({
      load: async (locale) => {
        if (locale === "ar") await slow;
        return catalogs[locale];
      },
    });
    const first = i18n.setLocale("ar");
    expect(i18n.loading.value).toBe(true);
    await i18n.setLocale("en");
    release();
    await first;
    expect(i18n.locale.value).toBe("en");
    expect(i18n.loading.value).toBe(false);
  });

  it("keeps the locale when a catalog fails to load, and retries later", async () => {
    let fail = true;
    const { i18n } = setup({
      load: async (locale) => {
        if (fail && locale === "ar") throw new Error("offline");
        return catalogs[locale];
      },
    });
    await expect(i18n.setLocale("ar")).rejects.toThrow("offline");
    expect(i18n.locale.value).toBe("fr");
    expect(i18n.loading.value).toBe(false);
    fail = false;
    await i18n.setLocale("ar");
    expect(i18n.locale.value).toBe("ar");
  });

  it("rejects locales it does not support", async () => {
    const { i18n } = setup();
    expect(i18n.isLocale("ar")).toBe(true);
    expect(i18n.isLocale("de")).toBe(false);
    expect(i18n.isLocale(3)).toBe(false);
    // @ts-expect-error "de" is not a supported locale
    await expect(i18n.setLocale("de")).rejects.toThrow(RangeError);
    // @ts-expect-error the fallback must be a supported locale
    expect(() => createI18n({ locales: ["en"], fallback: "fr", load: async () => ({}) })).toThrow(RangeError);
    // @ts-expect-error the initial locale must be a supported locale
    expect(() => createI18n({ locales: ["en"], fallback: "en", initial: "fr", load: async () => ({}) })).toThrow(RangeError);
  });

  it("accepts any string key without a reference, and reports formatting errors", async () => {
    const errors: Error[] = [];
    const i18n = createI18n({ locales: ["en"], fallback: "en", initial: "en", load: async () => ({ hi: "Hi {name}" }), onError: (error) => errors.push(error) });
    await i18n.setLocale("en");
    expect(i18n.t("hi", { name: "Sara" })).toBe("Hi Sara");
    expect(i18n.t("hi")).toBe("Hi {name}");
    expect(errors).toHaveLength(1);
    expect(i18n.t("anything")).toBe("anything");
  });

  it("formats values in the current locale", async () => {
    const { i18n } = setup();
    await i18n.setLocale("fr");
    const now = Date.parse("2026-11-14T12:00:00Z");
    expect(plain(i18n.money(123450, "MAD"))).toBe("1.234,50 MAD");
    expect(i18n.date("2026-11-14T10:00:00Z", { dateStyle: "medium", timeZone: "UTC" })).toBe("14 nov. 2026");
    expect(i18n.time("2026-11-14T10:05:00Z", { timeStyle: "short", timeZone: "UTC" })).toBe("10:05");
    expect(i18n.dateTime("2026-11-14T10:05:00Z", { dateStyle: "short", timeStyle: "short", timeZone: "UTC" })).toBe("14/11/2026 10:05");
    expect(i18n.relative(now - 26 * 3600 * 1000, now)).toBe("hier");
    expect(i18n.list(["a", "b"])).toBe("a et b");
  });
});

describe("detectLocale", () => {
  const app = { locales: ["en", "fr", "ar"] as const, fallback: "fr" as const };

  it("takes the first supported candidate, by tag then by language", () => {
    expect(detectLocale(app, [null, undefined, "", "de-DE", "ar_MA", "en"])).toBe("ar");
    expect(detectLocale(app, ["EN-gb"])).toBe("en");
    expect(detectLocale(app, ["fr"])).toBe("fr");
  });

  it("falls back when nothing matches", () => {
    expect(detectLocale(app, ["de", "es-ES"])).toBe("fr");
    expect(detectLocale(app, [])).toBe("fr");
  });
});

describe("syncDocument", () => {
  it("keeps lang and dir on the current locale until stopped", async () => {
    const { i18n } = setup();
    const target = { lang: "", dir: "" };
    const stop = syncDocument(i18n, target);
    expect(target).toEqual({ lang: "fr", dir: "ltr" });
    await i18n.setLocale("ar");
    await nextTick();
    expect(target).toEqual({ lang: "ar", dir: "rtl" });
    stop();
    await i18n.setLocale("en");
    await nextTick();
    expect(target.lang).toBe("ar");
  });

  it("uses <html> by default", () => {
    const html = { lang: "", dir: "" };
    // Restore the exact original property afterwards (or remove it): a redefined
    // `document` defaults to read-only and would break DOM setup in later test files.
    const original = Object.getOwnPropertyDescriptor(globalThis, "document");
    Object.defineProperty(globalThis, "document", { value: { documentElement: html }, configurable: true, writable: true });
    try {
      const { i18n } = setup();
      syncDocument(i18n)();
      expect(html).toEqual({ lang: "fr", dir: "ltr" });
    } finally {
      if (original) Object.defineProperty(globalThis, "document", original);
      else Reflect.deleteProperty(globalThis, "document");
    }
  });
});
