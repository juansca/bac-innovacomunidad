"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useAppState } from "@/state/provider";
import { donorName, productName, productStock, productUnit, todayPending } from "@/state/queries";
import { lotStock, daysToExpiry, isExpired, sortFEFO } from "@/domain/rules";
import { STORAGE, expiryTone, formatByUnit, formatDate, formatQty } from "@/domain/labels";
import { can, canView } from "@/domain/permissions";
import { Button, Field, LinkButton, Notice, PageHeader, Select, Stat, Table, Tabs, Tag, downloadCSV } from "@/components/ui";

const VIEWS = [
  { id: "articulos", title: "Por artículo" },
  { id: "lotes", title: "Por lote y ubicación" },
  { id: "por-vencer", title: "Por vencer" },
  { id: "recepciones", title: "Recepciones pendientes" },
];

export default function WarehousePage() {
  const { state: s } = useAppState();
  const router = useRouter();
  const params = useSearchParams();
  const view = VIEWS.some((v) => v.id === params.get("vista")) ? params.get("vista")! : "articulos";
  const [category, setCategory] = useState("todas");
  const [locationId, setLocationId] = useState("todas");
  const pending = todayPending(s);

  const products = s.products
    .filter((p) => category === "todas" || p.category === category)
    .map((p) => ({ ...p, stock: productStock(p.id, s.lots, s.reservations, s.today) }))
    .filter((p) => p.stock.lots.length > 0);
  const categories = [...new Set(s.products.map((p) => p.category))];

  const lots = sortFEFO(s.lots.filter((l) => l.kind === "stock" && l.status !== "discarded" && (locationId === "todas" || l.locationId === locationId)))
    .map((l) => ({ ...l, ...lotStock(l, s.reservations), days: daysToExpiry(l, s.today), expired: isExpired(l, s.today) }))
    .filter((l) => l.onHand > 0 || l.reserved > 0);
  const expiring = lots.filter((l) => l.days !== null && l.days <= 7);

  const byUnit = (f: (p: (typeof products)[number]) => number) => formatByUnit(products, (p) => p.unit, f);

  const exportLots = () =>
    downloadCSV(
      `existencias-${s.today}.csv`,
      ["Lote", "Artículo", "Ubicación", "Física", "Reservada", "Disponible", "Vencimiento", "Oferente", "Oferta"],
      lots.map((l) => [l.id, productName(s, l.productId), s.locations.find((u) => u.id === l.locationId)?.name, l.onHand, l.reserved, l.available, l.expiry ?? "", donorName(s, l.donorId), l.offerId]),
    );

  return (
    <>
      <PageHeader
        title="Depósito"
        subtitle="Existencias por artículo, lote y ubicación: disponible, reservado y por vencer. Los lotes en tránsito del paso breve no forman parte del stock."
        actions={
          <>
            <LinkButton href="/deposito/devoluciones">Devoluciones {pending.returnsUnderReview.length ? `(${pending.returnsUnderReview.length})` : ""}</LinkButton>
            {canView(s.role, "export") && (
              <Button variant="secondary" onClick={exportLots}>
                Exportar lotes (CSV)
              </Button>
            )}
          </>
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat title="Física" value={byUnit((p) => p.stock.onHand)} detail="en el depósito" />
        <Stat title="Reservada" value={byUnit((p) => p.stock.reserved)} detail="apartada para pedidos" />
        <Stat title="Disponible" value={byUnit((p) => p.stock.available)} detail="física menos reservada" />
        <Stat title="Lotes por vencer" value={expiring.length} detail="en 7 días o menos" tone={expiring.length ? "warning" : undefined} href="/deposito?vista=por-vencer" />
      </div>

      <Tabs tabs={VIEWS.map((v) => (v.id === "recepciones" ? { ...v, count: pending.pendingReceipts.length } : v.id === "por-vencer" ? { ...v, count: expiring.length } : v))} active={view} onChange={(v) => router.replace(`/deposito?vista=${v}`, { scroll: false })} />

      {view === "articulos" && (
        <>
          <div className="mb-3 max-w-xs">
            <Field label="Categoría">
              {(id) => (
                <Select id={id} value={category} onChange={(ev) => setCategory(ev.target.value)}>
                  <option value="todas">Todas</option>
                  {categories.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </Select>
              )}
            </Field>
          </div>
          <Table
            rows={products}
            rowKey={(p) => p.id}
            empty="No hay existencias en esta categoría"
            columns={[
              { key: "name", title: "Artículo", isTitle: true, render: (p) => <span className="font-semibold">{p.name}</span> },
              { key: "category", title: "Categoría", render: (p) => `${p.category} · ${STORAGE[p.storage]}` },
              { key: "onHand", title: "Física", numeric: true, render: (p) => formatQty(p.stock.onHand, p.unit) },
              { key: "reserved", title: "Reservada", numeric: true, render: (p) => formatQty(p.stock.reserved, p.unit) },
              { key: "available", title: "Disponible", numeric: true, render: (p) => <strong>{formatQty(p.stock.available, p.unit)}</strong> },
              { key: "expiring", title: "Por vencer (7 d)", numeric: true, render: (p) => (p.stock.expiringSoon ? <span className="text-ambar-700">{formatQty(p.stock.expiringSoon, p.unit)}</span> : "—") },
              {
                key: "lots",
                title: "Lotes",
                render: (p) =>
                  p.stock.lots
                    .filter((l) => l.onHand > 0)
                    .map((l) => (
                      <Link key={l.id} href={`/deposito/lotes/${l.id}`} className="mr-2 text-verde-900 underline">
                        {l.id}
                      </Link>
                    )),
              },
            ]}
          />
        </>
      )}

      {view === "lotes" && (
        <>
          <div className="mb-3 max-w-xs">
            <Field label="Ubicación">
              {(id) => (
                <Select id={id} value={locationId} onChange={(ev) => setLocationId(ev.target.value)}>
                  <option value="todas">Todas</option>
                  {s.locations
                    .filter((u) => u.type !== "transit")
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                </Select>
              )}
            </Field>
          </div>
          <LotsTable lots={lots} />
        </>
      )}

      {view === "por-vencer" && (
        <>
          <Notice tone="warning" title="Sugerencia del sistema">
            Estos lotes vencen en una semana o menos. El sistema los propone primero al reservar (FEFO); la decisión de a qué organización asignarlos es del Banco.
            {can(s.role, "createOrder") ? " Desde cada lote podés iniciar una asignación del Banco con ese artículo." : " Las asignaciones las inicia Coordinación o Atención a organizaciones."}
          </Notice>
          <div className="mt-3">
            <LotsTable lots={expiring} empty="No hay lotes por vencer en los próximos 7 días" withAssign />
          </div>
        </>
      )}

      {view === "recepciones" && (
        <Table
          rows={pending.pendingReceipts}
          rowKey={(p) => p.id}
          empty="No hay retiros pendientes de recepción"
          columns={[
            {
              key: "pickup",
              title: "Retiro",
              isTitle: true,
              render: (p) => {
                const offer = s.offers.find((o) => o.id === p.offerId)!;
                return (
                  <Link href={`/deposito/recepcion/${p.id}`} className="font-semibold text-verde-900 hover:underline">
                    {p.id} · {formatQty(p.pickedQty, offer.unit)} de {productName(s, offer.productId)}
                  </Link>
                );
              },
            },
            { key: "donor", title: "Oferente", render: (p) => donorName(s, s.offers.find((o) => o.id === p.offerId)!.donorId) },
            { key: "date", title: "Retirado", render: (p) => `${formatDate(p.date)} · ${p.responsible}` },
            { key: "flow", title: "Recorrido", render: (p) => (s.offers.find((o) => o.id === p.offerId)!.flow === "cross_dock" ? "Paso breve (tránsito)" : "Con almacenamiento") },
            { key: "action", title: "", render: (p) => <LinkButton small variant="primary" href={`/deposito/recepcion/${p.id}`}>Registrar recepción</LinkButton> },
          ]}
        />
      )}
    </>
  );
}

type LotRow = ReturnType<typeof lotStock> & { id: string; productId: string; locationId: string; expiry?: string; donorId: string; offerId: string; days: number | null; expired: boolean };

function LotsTable({ lots, empty, withAssign }: { lots: LotRow[]; empty?: string; withAssign?: boolean }) {
  const { state: s } = useAppState();
  const assignColumn = withAssign && can(s.role, "createOrder") ? [{ key: "assign", title: "", render: (l: LotRow) => (l.available > 0 ? <LinkButton small href={`/pedidos/nuevo?origen=banco&articulo=${l.productId}`}>Asignar desde el Banco</LinkButton> : null) }] : [];
  return (
    <Table
      rows={lots}
      rowKey={(l) => l.id}
      empty={empty ?? "No hay lotes en esta ubicación"}
      highlight={(l) => l.days !== null && l.days <= 7}
      columns={[
        ...assignColumn,
        {
          key: "id",
          title: "Lote",
          isTitle: true,
          render: (l) => (
            <Link href={`/deposito/lotes/${l.id}`} className="font-semibold text-verde-900 hover:underline">
              {l.id} · {productName(s, l.productId)}
            </Link>
          ),
        },
        { key: "location", title: "Ubicación", render: (l) => s.locations.find((u) => u.id === l.locationId)?.name },
        { key: "onHand", title: "Física", numeric: true, render: (l) => formatQty(l.onHand, productUnit(s, l.productId)) },
        { key: "reserved", title: "Reservada", numeric: true, render: (l) => formatQty(l.reserved, productUnit(s, l.productId)) },
        { key: "available", title: "Disponible", numeric: true, render: (l) => <strong>{formatQty(l.available, productUnit(s, l.productId))}</strong> },
        {
          key: "expiry",
          title: "Vencimiento",
          render: (l) => (
            <span>
              {l.expiry ? formatDate(l.expiry, true) : "—"} <Tag tone={expiryTone(l.days).tone}>{expiryTone(l.days).text}</Tag>
            </span>
          ),
        },
        { key: "origin", title: "Origen", render: (l) => `${donorName(s, l.donorId)} · ${l.offerId}` },
      ]}
    />
  );
}
