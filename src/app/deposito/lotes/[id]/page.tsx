"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useAppState } from "@/state/provider";
import { deliveryByDispatch, donorName, historyFor, orgName, productName, productUnit } from "@/state/queries";
import { daysToExpiry, lotStock } from "@/domain/rules";
import { STORAGE, expiryTone, formatDate, formatQty } from "@/domain/labels";
import { Card, Empty, PageHeader, Stat, SummaryList, Table, Tag } from "@/components/ui";
import { Timeline } from "@/components/Timeline";

export default function LotPage() {
  const { id } = useParams<{ id: string }>();
  const { state: s } = useAppState();
  const lot = s.lots.find((l) => l.id === id);
  if (!lot) {
    return (
      <>
        <PageHeader title="Lote no encontrado" back={{ href: "/deposito", text: "Depósito" }} />
        <Empty>No existe un lote con identificador {id}.</Empty>
      </>
    );
  }
  const unit = productUnit(s, lot.productId);
  const stock = lotStock(lot, s.reservations);
  const days = daysToExpiry(lot, s.today);
  const receipt = s.receipts.find((r) => r.id === lot.receiptId);
  const offer = s.offers.find((o) => o.id === lot.offerId);
  const pickup = receipt ? s.pickups.find((p) => p.id === receipt.pickupId) : undefined;
  const exits = s.dispatches.flatMap((d) => d.lines.filter((l) => l.lotId === lot.id).map((l) => ({ dispatch: d, line: l, delivery: deliveryByDispatch(s, d.id) })));
  const reservations = s.reservations.filter((r) => r.lotId === lot.id && r.status === "active");
  const returns = s.returns.filter((r) => r.lotId === lot.id);
  const history = historyFor(s, [lot.id, receipt?.id ?? "", ...exits.map((x) => x.dispatch.id), ...reservations.map((r) => r.id), ...returns.map((r) => r.id)]);

  return (
    <>
      <PageHeader
        back={{ href: "/deposito?vista=lotes", text: "Depósito" }}
        title={`Lote ${lot.id} · ${productName(s, lot.productId)}`}
        tag={lot.kind === "transit" ? <Tag tone="neutral">Tránsito (paso breve)</Tag> : <Tag tone={expiryTone(days).tone}>{expiryTone(days).text}</Tag>}
        subtitle={`${s.locations.find((u) => u.id === lot.locationId)?.name} · ${STORAGE[lot.storage]} · ingresó el ${formatDate(lot.receivedAt, true)}`}
      />
      {lot.kind === "transit" && (
        <p className="mb-4 rounded-md bg-crema-100 px-4 py-3 text-tinta-700">Este lote identifica un paso breve por el galpón: entró y salió el mismo día. No forma parte de las existencias y no se puede reservar.</p>
      )}
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat title="Ingresó (aceptado)" value={formatQty(lot.initialQty, unit)} />
        <Stat title="Física" value={formatQty(stock.onHand, unit)} />
        <Stat title="Reservada" value={formatQty(stock.reserved, unit)} />
        <Stat title="Disponible" value={formatQty(stock.available, unit)} tone={stock.available === 0 && lot.kind === "stock" ? "warning" : undefined} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="De dónde vino">
          <SummaryList
            items={[
              { term: "Oferente", value: <Link href={`/oferentes/${lot.donorId}`} className="text-verde-900 underline">{donorName(s, lot.donorId)}</Link> },
              { term: "Oferta", value: offer ? <Link href={`/ofertas/${offer.id}`} className="text-verde-900 underline">{offer.id} · {formatQty(offer.offeredQty, offer.unit)} declarados</Link> : "—" },
              { term: "Retiro", value: pickup ? `${pickup.id} · ${formatQty(pickup.pickedQty, unit)} el ${formatDate(pickup.date)} (${pickup.responsible})` : "—" },
              {
                term: "Recepción e inspección",
                value: receipt ? `${receipt.id} · recibidos ${formatQty(receipt.receivedQty, unit)}, aceptados ${formatQty(receipt.acceptedQty, unit)}${receipt.rejectedQty ? `, rechazados ${formatQty(receipt.rejectedQty, unit)} (${receipt.rejectionReason})` : ""} · ${receipt.inspectedBy}` : "—",
              },
              { term: "Vencimiento", value: lot.expiry ? formatDate(lot.expiry, true) : "Sin vencimiento" },
            ]}
          />
        </Card>
        <Card title="Reservas activas">
          <Table
            rows={reservations}
            rowKey={(r) => r.id}
            empty="Sin reservas activas sobre este lote"
            columns={[
              { key: "order", title: "Pedido", isTitle: true, render: (r) => <Link href={`/pedidos/${r.orderId}`} className="font-semibold text-verde-900 hover:underline">{r.orderId} · {orgName(s, s.orders.find((o) => o.id === r.orderId)!.organizationId)}</Link> },
              { key: "qty", title: "Reservado", numeric: true, render: (r) => formatQty(r.qty, unit) },
              { key: "by", title: "Por", render: (r) => `${r.createdBy} · ${formatDate(r.createdAt)}` },
            ]}
          />
        </Card>
      </div>
      <div className="mt-4">
        <Card title="A dónde fue: salidas y confirmaciones">
          <Table
            rows={exits}
            rowKey={(x) => `${x.dispatch.id}-${x.line.productId}`}
            empty="Todavía no salió nada de este lote"
            columns={[
              { key: "dispatch", title: "Despacho", isTitle: true, render: (x) => <Link href={x.dispatch.orderId ? `/pedidos/${x.dispatch.orderId}` : `/ofertas/${x.dispatch.offerId}`} className="font-semibold text-verde-900 hover:underline">{x.dispatch.id} · {formatDate(x.dispatch.date)}</Link> },
              { key: "org", title: "Organización", render: (x) => <Link href={`/organizaciones/${x.dispatch.organizationId}`} className="text-verde-900 underline">{orgName(s, x.dispatch.organizationId)}</Link> },
              { key: "qty", title: "Despachado", numeric: true, render: (x) => formatQty(x.line.qty, unit) },
              {
                key: "confirmed",
                title: "Confirmado",
                numeric: true,
                render: (x) => {
                  const c = x.delivery?.lines.find((l) => l.lotId === lot.id && l.productId === x.line.productId);
                  return c ? `${formatQty(c.confirmedQty, unit)}${c.confirmedQty !== x.line.qty ? ` (faltan ${formatQty(x.line.qty - c.confirmedQty, unit)})` : ""}` : <span className="text-tinta-500">Pendiente</span>;
                },
              },
            ]}
          />
          {returns.length > 0 && (
            <p className="mt-3 text-sm text-tinta-700">
              Devoluciones: {returns.map((r) => `${r.id} (${formatQty(r.qty, unit)} desde ${orgName(s, r.organizationId)}, ${r.status === "reviewed" ? `${formatQty(r.review!.fitQty, unit)} reincorporados` : "pendiente de revisión"})`).join("; ")}.
            </p>
          )}
        </Card>
      </div>
      <div className="mt-4">
        <Card title="Historial del lote">
          <Timeline entries={history} />
        </Card>
      </div>
    </>
  );
}
