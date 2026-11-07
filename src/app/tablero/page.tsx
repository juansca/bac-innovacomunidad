"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useAppState } from "@/state/provider";
import { donorName, orderSummary, orgName, productName, productUnit } from "@/state/queries";
import { daysToExpiry, isExpired, lotStock, sortFEFO } from "@/domain/rules";
import { ORDER_ORIGIN, ORDER_STATUS, expiryTone, formatByUnit, formatDate, formatQty } from "@/domain/labels";
import { canView } from "@/domain/permissions";
import { relativeDate } from "@/data/seed";
import { Button, Field, PageHeader, Select, Stat, Table, Tabs, Tag, downloadCSV } from "@/components/ui";

const VIEWS = [
  { id: "pedidos", title: "Pedidos" },
  { id: "entregas", title: "Entregas" },
  { id: "diferencias", title: "Diferencias" },
  { id: "existencias", title: "Lotes y existencias" },
  { id: "reservas", title: "Reservas" },
  { id: "vencimientos", title: "Vencimientos" },
];

export default function DashboardPage() {
  const { state: s } = useAppState();
  const router = useRouter();
  const params = useSearchParams();
  const view = VIEWS.some((v) => v.id === params.get("vista")) ? params.get("vista")! : "pedidos";
  const [period, setPeriod] = useState("30");
  const [organizationId, setOrganizationId] = useState("todas");
  const [productId, setProductId] = useState("todos");
  const canExport = canView(s.role, "export");

  const since = period === "todo" ? "0000-00-00" : relativeDate(s.today, -Number(period));
  const inPeriod = (date: string) => date >= since;
  const orgOk = (id: string) => organizationId === "todas" || id === organizationId;
  const productOk = (id: string) => productId === "todos" || id === productId;

  const orders = s.orders
    .filter((o) => inPeriod(o.date) && orgOk(o.organizationId) && (productId === "todos" || o.lines.some((l) => l.productId === productId)))
    .map((o) => ({ ...o, summary: orderSummary(o, s) }))
    .sort((a, b) => (a.date < b.date ? 1 : -1));

  const deliveryLines = s.deliveries
    .filter((d) => inPeriod(d.date) && orgOk(d.organizationId))
    .flatMap((d) => d.lines.filter((l) => productOk(l.productId)).map((l) => ({ delivery: d, line: l, dispatch: s.dispatches.find((x) => x.id === d.dispatchId)! })))
    .sort((a, b) => (a.delivery.date < b.delivery.date ? 1 : -1));

  type Difference = { key: string; date: string; stage: string; ref: string; href: string; subject: string; expected: number; actual: number; unit: string; reason: string };
  const differences: Difference[] = [];
  for (const p of s.pickups.filter((p) => inPeriod(p.date))) {
    const offer = s.offers.find((o) => o.id === p.offerId)!;
    if (productOk(offer.productId) && organizationId === "todas" && p.pickedQty !== offer.offeredQty) {
      differences.push({ key: p.id, date: p.date, stage: "Ofrecido vs. retirado", ref: offer.id, href: `/ofertas/${offer.id}`, subject: `${donorName(s, offer.donorId)} · ${productName(s, offer.productId)}`, expected: offer.offeredQty, actual: p.pickedQty, unit: offer.unit, reason: p.note ?? "Quedó en origen; no es merma" });
    }
  }
  for (const r of s.receipts.filter((r) => inPeriod(r.date))) {
    const offer = s.offers.find((o) => o.id === r.offerId)!;
    if (productOk(offer.productId) && organizationId === "todas" && r.rejectedQty > 0) {
      differences.push({ key: r.id, date: r.date, stage: "Recibido vs. aceptado (merma)", ref: r.lotId, href: `/deposito/lotes/${r.lotId}`, subject: `${donorName(s, offer.donorId)} · ${productName(s, offer.productId)}`, expected: r.receivedQty, actual: r.acceptedQty, unit: offer.unit, reason: r.rejectionReason ?? "" });
    }
  }
  for (const x of deliveryLines) {
    if (x.line.confirmedQty !== x.line.dispatchedQty) {
      differences.push({ key: `${x.delivery.id}-${x.line.productId}`, date: x.delivery.date, stage: "Despachado vs. confirmado", ref: x.dispatch.id, href: x.dispatch.orderId ? `/pedidos/${x.dispatch.orderId}` : `/ofertas/${x.dispatch.offerId}`, subject: `${orgName(s, x.delivery.organizationId)} · ${productName(s, x.line.productId)}`, expected: x.line.dispatchedQty, actual: x.line.confirmedQty, unit: productUnit(s, x.line.productId), reason: x.line.note ?? "" });
    }
  }
  for (const r of s.returns.filter((r) => r.review && inPeriod(r.review.date) && orgOk(r.organizationId) && productOk(r.productId) && r.review.discardedQty > 0)) {
    differences.push({ key: r.id, date: r.review!.date.slice(0, 10), stage: "Devuelto vs. reincorporado (merma)", ref: r.id, href: "/deposito/devoluciones", subject: `${orgName(s, r.organizationId)} · ${productName(s, r.productId)}`, expected: r.qty, actual: r.review!.fitQty, unit: productUnit(s, r.productId), reason: r.review!.note || r.reason });
  }
  differences.sort((a, b) => (a.date < b.date ? 1 : -1));

  const lots = sortFEFO(s.lots.filter((l) => l.kind === "stock" && l.status !== "discarded" && productOk(l.productId)))
    .map((l) => ({ ...l, ...lotStock(l, s.reservations), days: daysToExpiry(l, s.today), expired: isExpired(l, s.today) }))
    .filter((l) => l.onHand > 0 || l.reserved > 0);
  const reservations = s.reservations
    .filter((r) => r.status === "active")
    .map((r) => ({ ...r, order: s.orders.find((o) => o.id === r.orderId)!, lot: s.lots.find((l) => l.id === r.lotId)! }))
    .filter((r) => orgOk(r.order.organizationId) && productOk(r.lot.productId));
  const expiries = lots.filter((l) => l.days !== null).sort((a, b) => a.days! - b.days!);

  const confirmedByUnit = formatByUnit(deliveryLines, (x) => productUnit(s, x.line.productId), (x) => x.line.confirmedQty);
  const deliveryGaps = differences.filter((d) => d.stage.startsWith("Despachado"));
  const missingByUnit = formatByUnit(deliveryGaps, (d) => d.unit, (d) => d.expected - d.actual);

  const exportCurrent = () => {
    if (view === "pedidos") downloadCSV(`pedidos-${s.today}.csv`, ["Pedido", "Organización", "Fecha", "Origen", "Estado", "Artículo", "Pedido", "Reservado", "Despachado", "Confirmado", "Saldo"], orders.flatMap((o) => o.summary.lines.map((l) => [o.id, orgName(s, o.organizationId), o.date, ORDER_ORIGIN[o.origin], ORDER_STATUS[o.summary.status].text, productName(s, l.productId), l.qty, l.reserved, l.dispatched, l.confirmed, l.balance])));
    if (view === "entregas") downloadCSV(`entregas-${s.today}.csv`, ["Fecha", "Organización", "Despacho", "Recorrido", "Artículo", "Lote", "Despachado", "Confirmado", "Diferencia", "Confirmó", "Observación"], deliveryLines.map((x) => [x.delivery.date, orgName(s, x.delivery.organizationId), x.dispatch.id, x.dispatch.flow, productName(s, x.line.productId), x.line.lotId ?? "", x.line.dispatchedQty, x.line.confirmedQty, x.line.dispatchedQty - x.line.confirmedQty, x.delivery.confirmedBy, x.line.note ?? ""]));
    if (view === "diferencias") downloadCSV(`diferencias-${s.today}.csv`, ["Fecha", "Etapa", "Referencia", "Sujeto", "Esperado", "Real", "Diferencia", "Unidad", "Motivo"], differences.map((d) => [d.date, d.stage, d.ref, d.subject, d.expected, d.actual, d.expected - d.actual, d.unit, d.reason]));
    if (view === "existencias" || view === "vencimientos") downloadCSV(`existencias-${s.today}.csv`, ["Lote", "Artículo", "Ubicación", "Física", "Reservada", "Disponible", "Vencimiento", "Días", "Oferente"], lots.map((l) => [l.id, productName(s, l.productId), s.locations.find((u) => u.id === l.locationId)?.name, l.onHand, l.reserved, l.available, l.expiry ?? "", l.days ?? "", donorName(s, l.donorId)]));
    if (view === "reservas") downloadCSV(`reservas-${s.today}.csv`, ["Reserva", "Pedido", "Organización", "Artículo", "Lote", "Cantidad", "Creada", "Por"], reservations.map((r) => [r.id, r.orderId, orgName(s, r.order.organizationId), productName(s, r.lot.productId), r.lotId, r.qty, r.createdAt, r.createdBy]));
  };

  return (
    <>
      <PageHeader
        title="Tablero de gestión"
        subtitle="Pedidos, entregas, diferencias, lotes, existencias, reservas y vencimientos. Los informes salen de los mismos movimientos que registra el equipo."
        actions={
          canExport ? (
            <Button variant="secondary" onClick={exportCurrent}>
              Exportar vista (CSV)
            </Button>
          ) : undefined
        }
      />
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Field label="Período">
          {(id) => (
            <Select id={id} value={period} onChange={(ev) => setPeriod(ev.target.value)}>
              <option value="7">Últimos 7 días</option>
              <option value="30">Últimos 30 días</option>
              <option value="todo">Todo el histórico</option>
            </Select>
          )}
        </Field>
        <Field label="Organización">
          {(id) => (
            <Select id={id} value={organizationId} onChange={(ev) => setOrganizationId(ev.target.value)}>
              <option value="todas">Todas</option>
              {s.organizations.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Artículo">
          {(id) => (
            <Select id={id} value={productId} onChange={(ev) => setProductId(ev.target.value)}>
              <option value="todos">Todos</option>
              {s.products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat title="Pedidos en el período" value={orders.length} detail={`${orders.filter((o) => ["pending", "reserved", "dispatched", "partial"].includes(o.summary.status)).length} abiertos`} />
        <Stat title="Líneas entregadas" value={deliveryLines.length} detail={`confirmados: ${confirmedByUnit}`} />
        <Stat title="Diferencias registradas" value={differences.length} detail={deliveryGaps.length ? `faltan ${missingByUnit} entre despacho y confirmación` : "sin faltantes en entregas"} tone={differences.length ? "warning" : undefined} />
        <Stat title="Lotes por vencer" value={expiries.filter((l) => l.days! <= 7).length} detail={`${lots.length} lotes con existencia`} tone={expiries.some((l) => l.days! <= 7) ? "warning" : undefined} />
      </div>

      <Tabs tabs={VIEWS} active={view} onChange={(v) => router.replace(`/tablero?vista=${v}`, { scroll: false })} />

      {view === "pedidos" && (
        <Table
          rows={orders}
          rowKey={(o) => o.id}
          empty="No hay pedidos en el período"
          columns={[
            { key: "id", title: "Pedido", isTitle: true, render: (o) => <Link href={`/pedidos/${o.id}`} className="font-semibold text-verde-900 hover:underline">{o.id} · {orgName(s, o.organizationId)}</Link> },
            { key: "date", title: "Fecha", render: (o) => formatDate(o.date) },
            { key: "origin", title: "Origen", render: (o) => ORDER_ORIGIN[o.origin] },
            { key: "status", title: "Estado", render: (o) => <Tag tone={ORDER_STATUS[o.summary.status].tone}>{ORDER_STATUS[o.summary.status].text}</Tag> },
            { key: "lines", title: "Pedido / confirmado / saldo", render: (o) => o.summary.lines.map((l) => `${productName(s, l.productId)}: ${formatQty(l.qty)} / ${formatQty(l.confirmed)} / ${formatQty(l.balance)}`).join(" · ") },
          ]}
        />
      )}
      {view === "entregas" && (
        <Table
          rows={deliveryLines}
          rowKey={(x) => `${x.delivery.id}-${x.line.productId}-${x.line.lotId ?? ""}`}
          empty="No hay entregas en el período"
          highlight={(x) => x.line.confirmedQty !== x.line.dispatchedQty}
          columns={[
            { key: "date", title: "Fecha", render: (x) => formatDate(x.delivery.date) },
            { key: "org", title: "Organización", isTitle: true, render: (x) => <Link href={`/organizaciones/${x.delivery.organizationId}`} className="font-semibold text-verde-900 hover:underline">{orgName(s, x.delivery.organizationId)}</Link> },
            { key: "dispatch", title: "Despacho", render: (x) => <Link href={x.dispatch.orderId ? `/pedidos/${x.dispatch.orderId}` : `/ofertas/${x.dispatch.offerId}`} className="text-verde-900 underline">{x.dispatch.id}</Link> },
            { key: "product", title: "Artículo", render: (x) => `${productName(s, x.line.productId)}${x.line.lotId ? ` · ${x.line.lotId}` : " · directo"}` },
            { key: "dispatched", title: "Despachado", numeric: true, render: (x) => formatQty(x.line.dispatchedQty, productUnit(s, x.line.productId)) },
            { key: "confirmed", title: "Confirmado", numeric: true, render: (x) => formatQty(x.line.confirmedQty, productUnit(s, x.line.productId)) },
            { key: "by", title: "Confirmó", render: (x) => x.delivery.confirmedBy },
          ]}
        />
      )}
      {view === "diferencias" && (
        <Table
          rows={differences}
          rowKey={(d) => d.key}
          empty="No hay diferencias registradas en el período"
          columns={[
            { key: "date", title: "Fecha", render: (d) => formatDate(d.date) },
            { key: "stage", title: "Etapa", isTitle: true, render: (d) => <span className="font-semibold">{d.stage}</span> },
            { key: "subject", title: "Quién / qué", render: (d) => d.subject },
            { key: "ref", title: "Referencia", render: (d) => <Link href={d.href} className="text-verde-900 underline">{d.ref}</Link> },
            { key: "expected", title: "Esperado", numeric: true, render: (d) => formatQty(d.expected, d.unit) },
            { key: "actual", title: "Real", numeric: true, render: (d) => formatQty(d.actual, d.unit) },
            { key: "diff", title: "Diferencia", numeric: true, render: (d) => <strong className="text-ambar-700">{formatQty(d.expected - d.actual, d.unit)}</strong> },
            { key: "reason", title: "Motivo", render: (d) => d.reason || "—" },
          ]}
        />
      )}
      {(view === "existencias" || view === "vencimientos") && (
        <Table
          rows={view === "existencias" ? lots : expiries}
          rowKey={(l) => l.id}
          empty="No hay lotes con existencia"
          highlight={(l) => l.days !== null && l.days <= 7}
          columns={[
            { key: "id", title: "Lote", isTitle: true, render: (l) => <Link href={`/deposito/lotes/${l.id}`} className="font-semibold text-verde-900 hover:underline">{l.id} · {productName(s, l.productId)}</Link> },
            { key: "location", title: "Ubicación", render: (l) => s.locations.find((u) => u.id === l.locationId)?.name },
            { key: "onHand", title: "Física", numeric: true, render: (l) => formatQty(l.onHand, productUnit(s, l.productId)) },
            { key: "reserved", title: "Reservada", numeric: true, render: (l) => formatQty(l.reserved, productUnit(s, l.productId)) },
            { key: "available", title: "Disponible", numeric: true, render: (l) => <strong>{formatQty(l.available, productUnit(s, l.productId))}</strong> },
            { key: "expiry", title: "Vencimiento", render: (l) => <span>{l.expiry ? formatDate(l.expiry, true) : "—"} <Tag tone={expiryTone(l.days).tone}>{expiryTone(l.days).text}</Tag></span> },
            { key: "donor", title: "Oferente", render: (l) => donorName(s, l.donorId) },
          ]}
        />
      )}
      {view === "reservas" && (
        <Table
          rows={reservations}
          rowKey={(r) => r.id}
          empty="No hay reservas activas"
          columns={[
            { key: "id", title: "Reserva", isTitle: true, render: (r) => <span className="font-semibold">{r.id}</span> },
            { key: "order", title: "Pedido", render: (r) => <Link href={`/pedidos/${r.orderId}`} className="text-verde-900 underline">{r.orderId} · {orgName(s, r.order.organizationId)}</Link> },
            { key: "product", title: "Artículo y lote", render: (r) => <span>{productName(s, r.lot.productId)} · <Link href={`/deposito/lotes/${r.lotId}`} className="text-verde-900 underline">{r.lotId}</Link></span> },
            { key: "qty", title: "Reservado", numeric: true, render: (r) => formatQty(r.qty, productUnit(s, r.lot.productId)) },
            { key: "expiry", title: "Vence el lote", render: (r) => <Tag tone={expiryTone(daysToExpiry(r.lot, s.today)).tone}>{expiryTone(daysToExpiry(r.lot, s.today)).text}</Tag> },
            { key: "by", title: "Creada", render: (r) => `${formatDate(r.createdAt)} · ${r.createdBy}` },
          ]}
        />
      )}
    </>
  );
}
