"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useAppState } from "@/state/provider";
import { donorName, offerStage, productName } from "@/state/queries";
import { FLOW, OFFER_STATUS, formatDate, formatQty } from "@/domain/labels";
import { can } from "@/domain/permissions";
import type { Offer } from "@/domain/types";
import { Field, LinkButton, PageHeader, Select, Table, Tag } from "@/components/ui";

const FILTERS: Record<string, { label: string; match: (o: Offer) => boolean }> = {
  todas: { label: "Todas", match: () => true },
  "por-decidir": { label: "Por decidir", match: (o) => o.status === "registered" },
  aceptadas: { label: "Aceptadas, en curso", match: (o) => o.status === "accepted" },
  cerradas: { label: "Cerradas", match: (o) => o.status === "closed" },
  rechazadas: { label: "Rechazadas", match: (o) => o.status === "rejected" },
};

export default function OffersPage() {
  const { state: s } = useAppState();
  const params = useSearchParams();
  const [filter, setFilter] = useState(params.get("filtro") && FILTERS[params.get("filtro")!] ? params.get("filtro")! : "todas");
  const [donorId, setDonorId] = useState("todos");

  const rows = [...s.offers]
    .filter((o) => FILTERS[filter].match(o) && (donorId === "todos" || o.donorId === donorId))
    .sort((a, b) => (a.registeredAt < b.registeredAt ? 1 : -1));

  return (
    <>
      <PageHeader
        title="Ofertas de alimentos"
        subtitle="Cada oferta llega por un canal, el Banco decide si la acepta y por qué recorrido, y las cantidades se registran en cada paso."
        actions={
          <>
            <LinkButton href="/oferentes">Oferentes</LinkButton>
            {can(s.role, "registerOffer") && (
              <LinkButton variant="primary" href="/ofertas/nueva">
                Registrar oferta
              </LinkButton>
            )}
          </>
        }
      />
      <div className="mb-4 grid gap-3 sm:grid-cols-2">
        <Field label="Estado">
          {(id) => (
            <Select id={id} value={filter} onChange={(ev) => setFilter(ev.target.value)}>
              {Object.entries(FILTERS).map(([k, f]) => (
                <option key={k} value={k}>
                  {f.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Oferente">
          {(id) => (
            <Select id={id} value={donorId} onChange={(ev) => setDonorId(ev.target.value)}>
              <option value="todos">Todos</option>
              {s.donors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      <Table
        rows={rows}
        rowKey={(o) => o.id}
        empty="No hay ofertas con ese filtro"
        columns={[
          {
            key: "id",
            title: "Oferta",
            isTitle: true,
            render: (o) => (
              <Link href={`/ofertas/${o.id}`} className="font-semibold text-verde-900 hover:underline">
                {o.id} · {formatQty(o.offeredQty, o.unit)} de {productName(s, o.productId)}
              </Link>
            ),
          },
          { key: "donor", title: "Oferente", render: (o) => donorName(s, o.donorId) },
          { key: "pickup", title: "Retiro", render: (o) => `${o.pickup.date === s.today ? "Hoy" : formatDate(o.pickup.date)} ${o.pickup.from}–${o.pickup.to} h` },
          { key: "kind", title: "Tipo", render: (o) => (o.kind === "recurring" ? `Habitual · ${o.recurrence}` : "Puntual") },
          { key: "flow", title: "Recorrido", render: (o) => (o.flow ? FLOW[o.flow].short : <span className="text-tinta-500">Sin decidir</span>) },
          { key: "status", title: "Estado", render: (o) => <Tag tone={OFFER_STATUS[o.status].tone}>{OFFER_STATUS[o.status].text}</Tag> },
          { key: "stage", title: "Situación", render: (o) => <span className="text-sm text-tinta-700">{offerStage(s, o).text}</span> },
        ]}
      />
    </>
  );
}
