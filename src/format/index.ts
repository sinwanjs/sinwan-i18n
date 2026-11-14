/**
 * sinwan-i18n/format — the pure layer: ICU message formatting and Intl value
 * formatting, with no dependency on Sinwan or the DOM (usable on a server).
 */

export {
  formatMessage,
  MessageSyntaxError,
  MessageValueError,
  type FormatMessageOptions,
  type MessageParams,
  type MessageValue,
} from "./message.ts";
export { createFormatters, type DateInput, type Formatters } from "./formatters.ts";
export { flattenMessages, type Messages } from "./catalog.ts";
