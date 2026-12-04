/**
 * Issues found while writing the agent docs (sinwan-i18n 1.1.0), one block
 * each. See sinwan-agent/sinwan-i18n/i18n-doc-findings.md.
 */

import { describe, expect, it } from "bun:test";
import { createFormatters, createI18n, detectLocale, syncDocument } from "../src/index.ts";

const NOW = Date.UTC(2026, 0, 31, 12);
const ago = (seconds: number) => NOW - seconds * 1000;

describe("1–2. detectLocale", () => {
  const app = { locales: ["zh-Hant-TW", "pt-BR", "en-GB", "fr"] as const, fallback: "fr" as const };

  it("reads every _ as -", () => {
    expect(detectLocale(app, ["zh_Hant_TW"])).toBe("zh-Hant-TW");
  });

  it("matches a language to a regional locale", () => {
    expect(detectLocale(app, ["pt"])).toBe("pt-BR");
    expect(detectLocale(app, ["en-US"])).toBe("en-GB");
    expect(detectLocale(app, ["fr-CA"])).toBe("fr");
    expect(detectLocale(app, ["de", "pt-PT"])).toBe("pt-BR");
    expect(detectLocale(app, ["de"])).toBe("fr");
  });
});

describe("3. relative moves up a unit when the rounded value makes one", () => {
  const en = createFormatters("en");
  it.each([
    [59.6 * 60, "1 hour ago"],
    [23.7 * 3600, "yesterday"],
    [6.6 * 86400, "last week"],
    [32 * 86400, "last month"],
    [360 * 86400, "last year"],
    [-359 * 86400, "next year"],
    [44 * 60, "44 minutes ago"],
    [10 * 86400, "last week"],
    [3 * 3600, "3 hours ago"],
  ])("%d seconds", (seconds, expected) => {
    expect(en.relative(ago(seconds), NOW)).toBe(expected);
  });
});

describe("4. invalid dates format as an empty string and are reported", () => {
  it("in the pure formatters", () => {
    const en = createFormatters("en");
    expect(en.date("not a date")).toBe("");
    expect(en.time(Number.NaN)).toBe("");
    expect(en.dateTime(new Date("x"))).toBe("");
    expect(en.relative("x", NOW)).toBe("");
    expect(en.date(NOW, { dateStyle: "medium", timeZone: "UTC" })).toBe("Jan 31, 2026");
  });

  it("through the instance's onError", () => {
    const errors: string[] = [];
    const i18n = createI18n({ locales: ["en"], fallback: "en", load: async () => ({}), onError: (e) => errors.push(e.message) });
    expect(i18n.date("nope")).toBe("");
    expect(i18n.relative("nope")).toBe("");
    expect(i18n.time(NOW)).not.toBe("");
    expect(errors).toEqual(["Invalid date: nope", "Invalid date: nope"]);
  });
});

describe("5. syncDocument without a DOM", () => {
  it("does nothing when there is no document and no target", () => {
    const i18n = createI18n({ locales: ["en"], fallback: "en", load: async () => ({}) });
    const saved = Object.getOwnPropertyDescriptor(globalThis, "document");
    Reflect.deleteProperty(globalThis, "document");
    try {
      const stop = syncDocument(i18n);
      expect(typeof stop).toBe("function");
      stop();
    } finally {
      if (saved) Object.defineProperty(globalThis, "document", saved);
    }
  });

  it("still writes a given target", () => {
    const i18n = createI18n({ locales: ["en", "ar"], fallback: "en", rtl: ["ar"], initial: "ar", load: async () => ({}) });
    const target = { lang: "", dir: "" };
    const stop = syncDocument(i18n, target);
    expect(target).toEqual({ lang: "ar", dir: "rtl" });
    stop();
  });
});
