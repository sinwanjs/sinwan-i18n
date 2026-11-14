/** A catalog as written in JSON: messages, grouped by area in nested objects. */
export type Messages = { readonly [key: string]: string | Messages };

/**
 * The catalog's messages by dotted key (`{ sales: { title } }` → `sales.title`).
 * Values that are neither text nor groups (numbers, arrays, `null`) are skipped.
 */
export function flattenMessages(messages: unknown): Map<string, string> {
  const flat = new Map<string, string>();
  const walk = (value: unknown, prefix: string) => {
    if (typeof value === "string") {
      flat.set(prefix, value);
      return;
    }
    if (value === null || typeof value !== "object" || Array.isArray(value)) return;
    for (const [key, child] of Object.entries(value)) walk(child, prefix === "" ? key : `${prefix}.${key}`);
  };
  walk(messages, "");
  flat.delete("");
  return flat;
}
