/**
 * A small ICU MessageFormat subset, enough for app catalogs:
 *
 * - `{name}`: a value. Numbers use the locale's digits and separators.
 * - `{count, plural, =0 {…} one {…} few {…} other {…}}`: `Intl.PluralRules`
 *   categories (`zero`, `one`, `two`, `few`, `many`, `other`) and exact `=N`
 *   matches; `#` is the count, formatted. Arabic's six forms work as-is.
 * - `{kind, select, owner {…} other {…}}`: a branch per value.
 * - Quoting as in ICU: `''` is one apostrophe, and `'{'` / `'}'` (and `'#'`
 *   inside a plural) are literal. A lone apostrophe, as in French `l'article`,
 *   stays an apostrophe.
 *
 * Parsed messages are cached by their source text.
 */

import { getNumberFormat, getPluralRules } from "./intl.ts";

export type MessageValue = string | number;

export type MessageParams = Readonly<Record<string, MessageValue>>;

export interface FormatMessageOptions {
  /** Called for a malformed message or a missing or unusable value. The text is still returned. */
  onError?: (error: Error) => void;
}

export class MessageSyntaxError extends Error {
  constructor(
    reason: string,
    readonly source: string,
    readonly index: number,
  ) {
    super(`${reason} at ${index} in "${source}"`);
    this.name = "MessageSyntaxError";
  }
}

export class MessageValueError extends Error {
  constructor(
    reason: string,
    readonly argument: string,
    readonly source: string,
  ) {
    super(`${reason} "${argument}" in "${source}"`);
    this.name = "MessageValueError";
  }
}

type Part =
  | { kind: "text"; text: string }
  | { kind: "arg"; name: string }
  | { kind: "pound" }
  | { kind: "plural" | "select"; name: string; options: ReadonlyMap<string, Part[]> };

const NAME = /[A-Za-z0-9_]/;
const SPACE = /\s/;
/** Text without these needs no parsing. */
const SPECIAL = /[{}']/;

class Parser {
  index = 0;

  constructor(readonly source: string) {}

  error(reason: string): MessageSyntaxError {
    return new MessageSyntaxError(reason, this.source, this.index);
  }

  /** Text and arguments until the end, or until the `}` closing a branch (`nested`). */
  parts(inPlural: boolean, nested: boolean): Part[] {
    const parts: Part[] = [];
    let text = "";
    const flush = () => {
      if (text !== "") parts.push({ kind: "text", text });
      text = "";
    };
    while (this.index < this.source.length) {
      const char = this.source[this.index];
      if (char === "'") {
        text += this.quoted(inPlural);
      } else if (char === "{") {
        flush();
        parts.push(this.argument(inPlural));
      } else if (char === "}") {
        if (!nested) throw this.error("Unexpected }");
        break;
      } else if (char === "#" && inPlural) {
        flush();
        parts.push({ kind: "pound" });
        this.index++;
      } else {
        text += char;
        this.index++;
      }
    }
    if (nested && this.index >= this.source.length) throw this.error("Missing }");
    flush();
    return parts;
  }

  /** At an apostrophe: the literal text it stands for. */
  private quoted(inPlural: boolean): string {
    const next = this.source[this.index + 1];
    if (next === "'") {
      this.index += 2;
      return "'";
    }
    if (next !== "{" && next !== "}" && !(next === "#" && inPlural)) {
      this.index++;
      return "'";
    }
    // A quoted run, up to the next lone apostrophe (or the end, as ICU does).
    this.index++;
    let text = "";
    while (this.index < this.source.length) {
      const char = this.source[this.index];
      if (char === "'") {
        if (this.source[this.index + 1] === "'") {
          text += "'";
          this.index += 2;
          continue;
        }
        this.index++;
        return text;
      }
      text += char;
      this.index++;
    }
    return text;
  }

  private spaces(): void {
    while (this.index < this.source.length && SPACE.test(this.source[this.index])) this.index++;
  }

  private word(): string {
    const start = this.index;
    while (this.index < this.source.length && NAME.test(this.source[this.index])) this.index++;
    return this.source.slice(start, this.index);
  }

  private expect(char: string): void {
    if (this.source[this.index] !== char) throw this.error(`Expected ${char}`);
    this.index++;
  }

  private argument(inPlural: boolean): Part {
    this.index++; // {
    this.spaces();
    const name = this.word();
    if (name === "") throw this.error("Expected an argument name");
    this.spaces();
    if (this.source[this.index] === "}") {
      this.index++;
      return { kind: "arg", name };
    }
    this.expect(",");
    this.spaces();
    const type = this.word();
    if (type !== "plural" && type !== "select") throw this.error(`Unsupported argument type "${type}"`);
    this.spaces();
    this.expect(",");
    const options = new Map<string, Part[]>();
    for (;;) {
      this.spaces();
      if (this.source[this.index] === "}") break;
      let selector = "";
      if (type === "plural" && this.source[this.index] === "=") {
        this.index++;
        selector = `=${this.word()}`;
      } else {
        selector = this.word();
      }
      if (selector === "" || selector === "=") throw this.error("Expected a selector");
      this.spaces();
      this.expect("{");
      options.set(selector, this.parts(inPlural || type === "plural", true));
      this.expect("}");
    }
    this.index++; // }
    if (!options.has("other")) throw this.error(`The ${type} of "${name}" needs an "other" branch`);
    return { kind: type, name, options };
  }
}

const cache = new Map<string, Part[] | MessageSyntaxError>();

function parse(source: string): Part[] | MessageSyntaxError {
  const hit = cache.get(source);
  if (hit !== undefined) return hit;
  let parsed: Part[] | MessageSyntaxError;
  try {
    const parser = new Parser(source);
    parsed = parser.parts(false, false);
  } catch (error) {
    if (!(error instanceof MessageSyntaxError)) throw error;
    parsed = error;
  }
  cache.set(source, parsed);
  return parsed;
}

function render(
  parts: readonly Part[],
  params: MessageParams,
  locale: string,
  pound: string,
  source: string,
  options: FormatMessageOptions,
): string {
  let out = "";
  for (const part of parts) {
    if (part.kind === "text") {
      out += part.text;
    } else if (part.kind === "pound") {
      out += pound;
    } else if (part.kind === "arg") {
      const value = params[part.name];
      if (value === undefined) {
        options.onError?.(new MessageValueError("Missing value for", part.name, source));
        out += `{${part.name}}`;
      } else {
        out += typeof value === "number" ? getNumberFormat(locale).format(value) : value;
      }
    } else {
      const value = params[part.name];
      if (value === undefined) options.onError?.(new MessageValueError("Missing value for", part.name, source));
      let branch = part.options.get("other") ?? [];
      let branchPound = pound;
      if (part.kind === "plural") {
        const count = typeof value === "number" ? value : Number(value);
        if (Number.isNaN(count)) {
          if (value !== undefined) options.onError?.(new MessageValueError("Not a number for", part.name, source));
        } else {
          branch = part.options.get(`=${count}`) ?? part.options.get(getPluralRules(locale).select(count)) ?? branch;
          branchPound = getNumberFormat(locale).format(count);
        }
      } else if (value !== undefined) {
        branch = part.options.get(String(value)) ?? branch;
      }
      out += render(branch, params, locale, branchPound, source, options);
    }
  }
  return out;
}

/**
 * The message with its values filled in, for `locale` (a BCP 47 tag such as
 * `ar-MA-u-nu-latn`). A malformed message comes back as written, and a missing
 * value stays as `{name}`; both are reported through `options.onError`.
 */
export function formatMessage(
  source: string,
  params: MessageParams = {},
  locale = "en",
  options: FormatMessageOptions = {},
): string {
  if (!SPECIAL.test(source)) return source;
  const parsed = parse(source);
  if (parsed instanceof MessageSyntaxError) {
    options.onError?.(parsed);
    return source;
  }
  return render(parsed, params, locale, "#", source, options);
}
