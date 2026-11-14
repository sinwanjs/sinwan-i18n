import { cc } from "sinwan/component";
import { Show } from "sinwan/control-flow";
import { signal } from "sinwan/reactivity";

import { i18n, t } from "./i18n";

const Badge = cc((props: { label: string }) => <span class="badge">{props.label}</span>);

const Counter = cc(() => {
  const count = signal(0);
  return (
    <button type="button" class="counter" onclick={() => count.value++}>
      {count.value}
    </button>
  );
});

/** Every place an app puts a translation: a child, an attribute, a component prop, a formatter, control flow. */
export const Page = cc(() => (
  <section title={i18n.t("nav.sales")}>
    <h1>{i18n.t("nav.sales")}</h1>
    <Badge label={t("stock.low", { count: 3 })} />
    <p class="money">{i18n.money(123450, "MAD")}</p>
    <Show when={i18n.dir.value === "ltr" || i18n.dir.value === "rtl"}>
      <Counter />
    </Show>
  </section>
));
