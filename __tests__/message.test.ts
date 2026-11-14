import { describe, expect, it } from "bun:test";

import { formatMessage, MessageSyntaxError, MessageValueError } from "../src/format/index.ts";

const AR = "ar-MA-u-nu-latn";

function errorsOf(run: (onError: (error: Error) => void) => string): { text: string; errors: Error[] } {
  const errors: Error[] = [];
  const text = run((error) => errors.push(error));
  return { text, errors };
}

describe("formatMessage", () => {
  it("returns plain text as is", () => {
    expect(formatMessage("Sales")).toBe("Sales");
  });

  it("fills values, formatting numbers for the locale", () => {
    expect(formatMessage("Hello {name}, {count} new", { name: "Sara", count: 1234 }, "en")).toBe("Hello Sara, 1,234 new");
    expect(formatMessage("{ count } ventes", { count: 1234.5 }, "fr-MA")).toBe("1.234,5 ventes");
  });

  it("keeps a missing value as {name} and reports it", () => {
    const { text, errors } = errorsOf((onError) => formatMessage("Hi {name}", {}, "en", { onError }));
    expect(text).toBe("Hi {name}");
    expect(errors[0]).toBeInstanceOf(MessageValueError);
    expect(errors[0]?.message).toContain('"name"');
  });

  it("picks every Arabic plural form, with Western digits", () => {
    const message = "{count, plural, =0 {لا منتجات} one {منتج واحد} two {منتجان} few {# منتجات} many {# منتجًا} other {# منتج}}";
    expect([0, 1, 2, 3, 11, 100].map((count) => formatMessage(message, { count }, AR))).toEqual([
      "لا منتجات",
      "منتج واحد",
      "منتجان",
      "3 منتجات",
      "11 منتجًا",
      "100 منتج",
    ]);
  });

  it("treats 0 and 1 as French one, and prefers an exact match", () => {
    const message = "{count, plural, =2 {deux} one {# article} other {# articles}}";
    expect(formatMessage(message, { count: 0 }, "fr")).toBe("0 article");
    expect(formatMessage(message, { count: 1 }, "fr")).toBe("1 article");
    expect(formatMessage(message, { count: 2 }, "fr")).toBe("deux");
    expect(formatMessage(message, { count: 1500 }, "fr-MA")).toBe("1.500 articles");
  });

  it("accepts a numeric string as a count", () => {
    expect(formatMessage("{n, plural, one {# item} other {# items}}", { n: "3" }, "en")).toBe("3 items");
  });

  it("uses other for a count that is missing or not a number, and reports it", () => {
    const message = "{n, plural, one {one} other {many #}}";
    const missing = errorsOf((onError) => formatMessage(message, {}, "en", { onError }));
    expect(missing.text).toBe("many #");
    expect(missing.errors[0]?.message).toContain("Missing value");
    const wrong = errorsOf((onError) => formatMessage(message, { n: "lots" }, "en", { onError }));
    expect(wrong.text).toBe("many #");
    expect(wrong.errors[0]?.message).toContain("Not a number");
  });

  it("selects a branch by value, else other", () => {
    const message = "{role, select, owner {Owner} manager {Manager} other {Staff}}";
    expect(formatMessage(message, { role: "owner" })).toBe("Owner");
    expect(formatMessage(message, { role: "cashier" })).toBe("Staff");
    const missing = errorsOf((onError) => formatMessage(message, {}, "en", { onError }));
    expect(missing.text).toBe("Staff");
    expect(missing.errors).toHaveLength(1);
  });

  it("keeps # as the plural count inside a nested select", () => {
    const message = "{n, plural, one {{kind, select, sale {# sale} other {# item}}} other {{kind, select, sale {# sales} other {# items}}}}";
    expect(formatMessage(message, { n: 1, kind: "sale" }, "en")).toBe("1 sale");
    expect(formatMessage(message, { n: 4, kind: "x" }, "en")).toBe("4 items");
  });

  it("follows ICU quoting and keeps French apostrophes", () => {
    expect(formatMessage("l'article {name}", { name: "A" }, "fr")).toBe("l'article A");
    expect(formatMessage("Use '{name}' literally, it''s fine")).toBe("Use {name} literally, it's fine");
    expect(formatMessage("'{a''b}'")).toBe("{a'b}");
    expect(formatMessage("{n, plural, other {'#' is #}}", { n: 5 })).toBe("# is 5");
    expect(formatMessage("100# done")).toBe("100# done");
    expect(formatMessage("open '{ to the end")).toBe("open { to the end");
  });

  it("returns a malformed message as written and reports a syntax error", () => {
    const cases = [
      "a } b",
      "{",
      "{ }",
      "{n, number}",
      "{n plural}",
      "{n, plural other {x}}",
      "{n, plural, one {x}}",
      "{n, plural, = {x} other {y}}",
      "{n, plural, one x}",
      "{n, select, a {x} other {y}",
      "{n, select, a {x",
    ];
    for (const source of cases) {
      const { text, errors } = errorsOf((onError) => formatMessage(source, { n: 1 }, "en", { onError }));
      expect(text).toBe(source);
      expect(errors[0]).toBeInstanceOf(MessageSyntaxError);
    }
  });

  it("parses each message once (the cached error is reported again)", () => {
    const source = "{broken";
    const first = errorsOf((onError) => formatMessage(source, {}, "en", { onError }));
    const second = errorsOf((onError) => formatMessage(source, {}, "en", { onError }));
    expect(second.errors[0]).toBe(first.errors[0]);
  });

  it("works without options", () => {
    expect(formatMessage("{a}")).toBe("{a}");
    expect(formatMessage("{a")).toBe("{a");
  });
});
