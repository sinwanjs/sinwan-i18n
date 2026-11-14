import { createI18n } from "sinwan-i18n";

const en = {
  nav: { sales: "Sales" },
  stock: { low: "{count, plural, one {# product is low} other {# products are low}}" },
};

const catalogs: Record<"en" | "ar", unknown> = {
  en,
  ar: {
    nav: { sales: "المبيعات" },
    stock: { low: "{count, plural, zero {لا منتجات} one {منتج واحد} two {منتجان} few {# منتجات} many {# منتجًا} other {# منتج}}" },
  },
};

export const i18n = createI18n({
  locales: ["en", "ar"],
  fallback: "en",
  rtl: ["ar"],
  intl: { en: "en-MA", ar: "ar-MA-u-nu-latn" },
  reference: en,
  load: async (locale) => catalogs[locale],
});

export const { t } = i18n;
