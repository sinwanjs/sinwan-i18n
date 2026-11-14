import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { mount } from "sinwan/renderer";
import { nextTick } from "sinwan/reactivity";

import { Page } from "./fixtures/Page.tsx";
import { i18n } from "./fixtures/i18n";

let win: Window;

beforeEach(() => {
  win = new Window({ url: "https://example.test/" });
  Object.assign(globalThis, {
    window: win,
    document: win.document,
    HTMLElement: win.HTMLElement,
    Element: win.Element,
    Node: win.Node,
    Text: win.Text,
    Comment: win.Comment,
    DocumentFragment: win.DocumentFragment,
    Event: win.Event,
    MouseEvent: win.MouseEvent,
  });
});

afterEach(() => {
  document.body.innerHTML = "";
  win.happyDOM.close();
});

const text = (selector: string) => document.querySelector(selector)?.textContent?.replace(/\s/g, " ").trim();

describe("compiled JSX", () => {
  it("updates children, attributes, component props and formatters in place when the locale changes", async () => {
    await i18n.setLocale("en");
    const root = document.createElement("div");
    document.body.appendChild(root);
    const app = mount(Page, root);

    const heading = document.querySelector("h1");
    expect(text("h1")).toBe("Sales");
    expect(document.querySelector("section")?.getAttribute("title")).toBe("Sales");
    expect(text(".badge")).toBe("3 products are low");
    expect(text(".money")).toBe("MAD 1,234.50");

    document.querySelector<HTMLButtonElement>(".counter")?.click();
    await nextTick();
    expect(text(".counter")).toBe("1");

    await i18n.setLocale("ar");
    await nextTick();

    expect(text("h1")).toBe("المبيعات");
    expect(document.querySelector("section")?.getAttribute("title")).toBe("المبيعات");
    expect(text(".badge")).toBe("3 منتجات");
    expect(text(".money")).toContain("1.234,50");
    // Updated in place: the same nodes, and component state survives.
    expect(document.querySelector("h1")).toBe(heading);
    expect(text(".counter")).toBe("1");

    app.unmount();
  });
});
