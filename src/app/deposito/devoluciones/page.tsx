"use client";
import Link from "next/link";
import { useState } from "react";
import { useAppState } from "@/state/provider";
import { orgName, productName, productUnit } from "@/state/queries";
import { RETURN_STATUS, formatDate, formatDateTime, formatQty } from "@/domain/labels";
import { can } from "@/domain/permissions";
import type { Return } from "@/domain/types";
import { Button, Card, Empty, Field, Input, Notice, PageHeader, Tag } from "@/components/ui";

export default function ReturnsPage() {
  const { state: s } = useAppState();
  const pending = s.returns.filter((r) => r.status === "pending_review");
  const reviewed = s.returns.filter((r) => r.status === "reviewed").sort((a, b) => (a.review!.date < b.review!.date ? 1 : -1));
  return (
    <>
      <PageHeader back={{ href: "/deposito", text: "Depósito" }} title="Devoluciones" subtitle="Una devolución requiere revisión en el depósito antes de volver a estar disponible. Lo descartado se registra como merma." />
      <Card title={`Pendientes de revisión (${pending.length})`}>
        {pending.length ? (
          <div className="flex flex-col gap-3">
            {pending.map((r) => (
              <ReturnCard key={r.id} ret={r} />
            ))}
          </div>
        ) : (
          <Empty>No hay devoluciones pendientes</Empty>
        )}
      </Card>
      <div className="mt-4">
        <Card title="Revisadas">
          {reviewed.length ? (
            <ul className="flex flex-col gap-2">
              {reviewed.map((r) => (
                <li key={r.id} className="rounded-md border border-crema-200 px-3 py-2 text-[15px]">
                  <p className="font-semibold">
                    {r.id} · {formatQty(r.qty, productUnit(s, r.productId))} de {productName(s, r.productId)} desde {orgName(s, r.organizationId)}
                  </p>
                  <p className="text-sm text-tinta-700">
                    {formatQty(r.review!.fitQty, productUnit(s, r.productId))} reincorporados al lote {r.lotId}; {formatQty(r.review!.discardedQty, productUnit(s, r.productId))} descartados · {r.review!.user}, {formatDateTime(r.review!.date)}
                    {r.review!.note ? ` · ${r.review!.note}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>Todavía no hay devoluciones revisadas</Empty>
          )}
        </Card>
      </div>
    </>
  );
}

function ReturnCard({ ret }: { ret: Return }) {
  const { state: s, dispatch } = useAppState();
  const unit = productUnit(s, ret.productId);
  const [fit, setFit] = useState(String(ret.qty));
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const discarded = ret.qty - Number(fit);
  return (
    <article className="rounded-md border border-ambar-700/40 bg-ambar-100/30 p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold">
            {ret.id} · {formatQty(ret.qty, unit)} de {productName(s, ret.productId)}
          </p>
          <p className="text-sm text-tinta-700">
            Desde{" "}
            <Link href={`/organizaciones/${ret.organizationId}`} className="text-verde-900 underline">
              {orgName(s, ret.organizationId)}
            </Link>{" "}
            · entrega {ret.deliveryId} · lote{" "}
            {ret.lotId ? (
              <Link href={`/deposito/lotes/${ret.lotId}`} className="text-verde-900 underline">
                {ret.lotId}
              </Link>
            ) : (
              "sin lote (directo)"
            )}{" "}
            · registrada el {formatDate(ret.date)} por {ret.recordedBy}
          </p>
          <p className="mt-1 text-[15px]">Motivo: {ret.reason}</p>
        </div>
        <Tag tone={RETURN_STATUS[ret.status].tone}>{RETURN_STATUS[ret.status].text}</Tag>
      </div>
      {can(s.role, "reviewReturn") ? (
        <div className="mt-3 grid gap-3 sm:grid-cols-[10rem_1fr_auto] sm:items-end">
          <Field label={`Apto para reincorporar (${unit === "units" ? "u." : unit === "liters" ? "l" : "kg"})`} hint={discarded > 0 ? `${formatQty(discarded, unit)} se descartan` : "Todo vuelve al lote"}>
            {(id) => <Input id={id} type="number" inputMode="decimal" min={0} max={ret.qty} step="any" value={fit} onChange={(ev) => setFit(ev.target.value)} />}
          </Field>
          <Field label="Observación de la revisión">{(id) => <Input id={id} value={note} onChange={(ev) => setNote(ev.target.value)} placeholder="Ej.: Envases íntegros, cadena de frío verificada" />}</Field>
          <Button onClick={() => setError(dispatch({ type: "reviewReturn", returnId: ret.id, fitQty: Number(fit), note }))}>Registrar revisión</Button>
        </div>
      ) : (
        <p className="mt-2 text-sm text-tinta-500">La revisión la hace Depósito.</p>
      )}
      {error && (
        <div className="mt-2">
          <Notice tone="error">{error}</Notice>
        </div>
      )}
    </article>
  );
}
