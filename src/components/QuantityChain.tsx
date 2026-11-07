"use client";
// Quantity chain of an offer: every link separately, with differences spelled out in words.
import type { quantityChain } from "@/domain/rules";
import { formatQty } from "@/domain/labels";
import type { Unit } from "@/domain/types";
import { cx } from "./ui";

type Chain = ReturnType<typeof quantityChain>;

export function QuantityChain({ chain, unit }: { chain: Chain; unit: Unit }) {
  const f = (n: number) => formatQty(n, unit);
  const steps: { title: string; value: string; note?: string; empty?: boolean }[] = [{ title: "Ofrecida", value: f(chain.offered) }];
  steps.push({
    title: "Retirada",
    value: chain.picked ? f(chain.picked) : "—",
    note: chain.picked && chain.notPicked ? `${f(chain.notPicked)} quedaron en origen: no es merma ni entrega` : undefined,
    empty: !chain.picked,
  });
  if (chain.flow !== "direct") {
    steps.push({ title: "Recibida", value: chain.received ? f(chain.received) : "—", note: chain.received && chain.picked !== chain.received ? `Diferencia con lo retirado: ${f(Math.abs(chain.picked - chain.received))}` : undefined, empty: !chain.received });
    steps.push({ title: "Aceptada", value: chain.received ? f(chain.accepted) : "—", note: chain.rejected ? `${f(chain.rejected)} rechazados en inspección (merma)` : undefined, empty: !chain.received });
  }
  steps.push({ title: "Despachada", value: chain.dispatched ? f(chain.dispatched) : "—", note: chain.flow === "warehouse" && chain.inWarehouse ? `${f(chain.inWarehouse)} siguen en depósito` : undefined, empty: !chain.dispatched });
  steps.push({
    title: "Confirmada",
    value: chain.confirmedDeliveries ? f(chain.confirmed) : "—",
    note: chain.confirmedDeliveries ? (chain.deliveryDifference ? `Faltan ${f(chain.deliveryDifference)} entre despacho y confirmación` : `${chain.confirmedDeliveries} recepción(es) en destino sin diferencia`) : undefined,
    empty: !chain.confirmedDeliveries,
  });
  return (
    <ol className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6" aria-label="Cadena de cantidades">
      {steps.map((st, i) => (
        <li key={st.title} className={cx("rounded-md border p-3", st.empty ? "border-dashed border-tinta-300 bg-crema-50 text-tinta-500" : "border-verde-200 bg-verde-50")}>
          <p className="text-xs font-semibold uppercase tracking-wide text-tinta-500">
            {i + 1}. {st.title}
          </p>
          <p className={cx("text-2xl font-bold tabular-nums", !st.empty && "text-verde-950")}>{st.value}</p>
          {st.note && <p className="mt-1 text-sm leading-snug text-tinta-700">{st.note}</p>}
        </li>
      ))}
    </ol>
  );
}
