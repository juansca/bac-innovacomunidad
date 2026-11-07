// Read-only queries over the state: the cross-references the UI needs and spreadsheets force people to do by hand.
import { daysToExpiry, orderSummary, productStock, quantityChain, type OrderStatus } from "@/domain/rules";
import type { Dispatch, Offer, Order, State } from "@/domain/types";

export const orgById = (s: State, id: string) => s.organizations.find((o) => o.id === id);
export const productById = (s: State, id: string) => s.products.find((p) => p.id === id);
export const donorById = (s: State, id: string) => s.donors.find((d) => d.id === id);
export const lotById = (s: State, id: string | undefined) => (id ? s.lots.find((l) => l.id === id) : undefined);
export const orgName = (s: State, id: string) => orgById(s, id)?.name ?? id;
export const productName = (s: State, id: string) => productById(s, id)?.name ?? id;
export const productUnit = (s: State, id: string) => productById(s, id)?.unit ?? "";
export const donorName = (s: State, id: string) => donorById(s, id)?.name ?? id;
export const pickupPointById = (s: State, donorId: string, pointId: string) => donorById(s, donorId)?.pickupPoints.find((p) => p.id === pointId);
export const deliveryByDispatch = (s: State, dispatchId: string) => s.deliveries.find((d) => d.dispatchId === dispatchId);

/** History of one or more entities, newest first. */
export function historyFor(s: State, ids: string[]) {
  const set = new Set(ids);
  return s.history.filter((h) => set.has(h.entityId)).sort((a, b) => (a.date < b.date ? 1 : -1));
}

/** Identifiers linked to an offer (pickups, receipts, lots, dispatches, deliveries) for its history. */
export function offerRelatedIds(s: State, offer: Offer): string[] {
  const lots = s.lots.filter((l) => l.offerId === offer.id).map((l) => l.id);
  const dispatches = s.dispatches.filter((d) => d.offerId === offer.id || d.lines.some((l) => l.lotId && lots.includes(l.lotId))).map((d) => d.id);
  const deliveries = s.deliveries.filter((d) => dispatches.includes(d.dispatchId)).map((d) => d.id);
  return [offer.id, ...s.pickups.filter((p) => p.offerId === offer.id).map((p) => p.id), ...s.receipts.filter((r) => r.offerId === offer.id).map((r) => r.id), ...lots, ...dispatches, ...deliveries];
}

export function orderRelatedIds(s: State, order: Order): string[] {
  const dispatches = s.dispatches.filter((d) => d.orderId === order.id).map((d) => d.id);
  const deliveries = s.deliveries.filter((d) => dispatches.includes(d.dispatchId)).map((d) => d.id);
  const returns = s.returns.filter((r) => deliveries.includes(r.deliveryId)).map((r) => r.id);
  return [order.id, ...s.reservations.filter((r) => r.orderId === order.id).map((r) => r.id), ...dispatches, ...deliveries, ...returns];
}

export type OfferStage = { text: string; next?: string };

/** Where an offer is in its flow and what the Bank should do next. */
export function offerStage(s: State, offer: Offer): OfferStage {
  if (offer.status === "registered") return { text: "Registrada, a la espera de la decisión del Banco", next: "Aceptar o rechazar" };
  if (offer.status === "rejected") return { text: "Rechazada" };
  const pickup = s.pickups.find((p) => p.offerId === offer.id);
  if (!pickup) return { text: "Aceptada, retiro pendiente", next: "Registrar el retiro" };
  const dispatches = s.dispatches.filter((d) => d.offerId === offer.id);
  if (offer.flow === "direct") {
    const pending = dispatches.filter((d) => d.status !== "delivered").length;
    return pending ? { text: `Retirada; ${pending} entrega(s) por confirmar en destino`, next: "Confirmar en destino" } : { text: "Entregada y confirmada en destino" };
  }
  const receipt = s.receipts.find((r) => r.pickupId === pickup.id);
  if (!receipt) return { text: "Retirada, recepción pendiente en el galpón", next: "Registrar la recepción" };
  if (offer.flow === "cross_dock") {
    const pending = dispatches.filter((d) => d.status !== "delivered").length;
    return pending ? { text: `En tránsito; ${pending} salida(s) por entregar`, next: "Marcar en camino y confirmar" } : { text: "Paso breve completado: ingreso y salida vinculados" };
  }
  const lot = s.lots.find((l) => l.receiptId === receipt.id);
  return { text: lot ? `Recibida; lote ${lot.id} en depósito (${lot.currentQty} en existencia)` : "Recibida" };
}

export interface Movement {
  key: string;
  date: string;
  origin: { kind: "order" | "allocation" | "offer" | "redirect"; id: string; text: string; href: string };
  productId: string;
  requested?: number;
  assigned: number;
  lots: string[];
  flow: Dispatch["flow"] | undefined;
  confirmed?: number;
  note?: string;
  dispatchStatus?: Dispatch["status"];
  orderStatus?: OrderStatus;
  balance?: number;
}

/** What it requested, what was assigned, which lot it came from and how much it confirmed: the central question of the record. */
export function organizationMovements(s: State, organizationId: string): Movement[] {
  const rows: Movement[] = [];
  for (const o of s.orders.filter((x) => x.organizationId === organizationId)) {
    const summary = orderSummary(o, s);
    for (const line of summary.lines) {
      const dispatchLines = summary.dispatches.flatMap((d) => d.lines.filter((l) => l.orderLineId === line.id).map((l) => ({ ...l, dispatch: d })));
      rows.push({
        key: `${o.id}-${line.id}`,
        date: o.date,
        origin: { kind: o.origin === "bank" ? "allocation" : "order", id: o.id, text: o.origin === "bank" ? `Asignación ${o.id}` : `Pedido ${o.id}`, href: `/pedidos/${o.id}` },
        productId: line.productId,
        requested: line.qty,
        assigned: line.dispatched,
        lots: [...new Set(dispatchLines.map((l) => l.lotId).filter((x): x is string => !!x))],
        flow: "warehouse",
        confirmed: summary.deliveries.length ? line.confirmed : undefined,
        note: summary.deliveries.flatMap((d) => d.lines).filter((l) => l.orderLineId === line.id && l.note).map((l) => l.note).join("; ") || undefined,
        dispatchStatus: dispatchLines.at(-1)?.dispatch.status,
        orderStatus: summary.status,
        balance: line.balance,
      });
    }
  }
  for (const d of s.dispatches.filter((x) => x.organizationId === organizationId)) {
    const delivery = deliveryByDispatch(s, d.id);
    if (d.offerId) {
      const offer = s.offers.find((o) => o.id === d.offerId)!;
      for (const l of d.lines) {
        rows.push({
          key: `${d.id}-${l.productId}`,
          date: d.date,
          origin: { kind: "offer", id: offer.id, text: `Oferta ${offer.id} · ${d.flow === "direct" ? "directo" : "paso breve"}`, href: `/ofertas/${offer.id}` },
          productId: l.productId,
          assigned: l.qty,
          lots: l.lotId ? [l.lotId] : [],
          flow: d.flow,
          confirmed: delivery?.lines.find((x) => x.productId === l.productId)?.confirmedQty,
          note: delivery?.lines.find((x) => x.productId === l.productId)?.note,
          dispatchStatus: d.status,
        });
      }
    } else if (d.orderId) {
      const o = s.orders.find((x) => x.id === d.orderId);
      if (o && o.organizationId !== organizationId) {
        for (const l of d.lines) {
          rows.push({
            key: `${d.id}-${l.productId}`,
            date: d.date,
            origin: { kind: "redirect", id: d.id, text: `Cambio de destino desde ${orgName(s, o.organizationId)}`, href: `/pedidos/${o.id}` },
            productId: l.productId,
            assigned: l.qty,
            lots: l.lotId ? [l.lotId] : [],
            flow: d.flow,
            confirmed: delivery?.lines.find((x) => x.productId === l.productId)?.confirmedQty,
            dispatchStatus: d.status,
          });
        }
      }
    }
  }
  return rows.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

/** Total confirmed by an organization in the last `days` days, per unit. */
export function confirmedByOrganization(s: State, organizationId: string, days = 30) {
  const from = new Date(`${s.today}T12:00:00`);
  from.setDate(from.getDate() - days);
  const limit = from.toISOString().slice(0, 10);
  const perUnit: Record<string, number> = {};
  for (const d of s.deliveries.filter((x) => x.organizationId === organizationId && x.date >= limit)) {
    for (const l of d.lines) {
      const u = productUnit(s, l.productId);
      perUnit[u] = (perUnit[u] ?? 0) + l.confirmedQty;
    }
  }
  return perUnit;
}

export function todayPending(s: State) {
  const pickupsToday = s.offers.filter((o) => o.status === "accepted" && o.pickup.date === s.today && !s.pickups.some((p) => p.offerId === o.id));
  const pendingReceipts = s.pickups.filter((p) => {
    const offer = s.offers.find((o) => o.id === p.offerId);
    return offer?.flow !== "direct" && !s.receipts.some((r) => r.pickupId === p.id);
  });
  const expiringLots = s.products.map((p) => productStock(p.id, s.lots, s.reservations, s.today)).reduce((acc, x) => acc + x.lots.filter((l) => !l.expired && l.daysToExpiry !== null && l.daysToExpiry <= 7 && l.onHand > 0).length, 0);
  return {
    undecidedOffers: s.offers.filter((o) => o.status === "registered"),
    pickupsToday,
    pendingReceipts,
    openDispatches: s.dispatches.filter((d) => d.status !== "delivered"),
    openOrders: s.orders.filter((o) => ["pending", "reserved"].includes(orderSummary(o, s).status)),
    returnsUnderReview: s.returns.filter((r) => r.status === "pending_review"),
    expiringLots,
    todayRoute: s.routes.find((r) => r.date === s.today),
  };
}

export function lotDaysToExpiry(s: State, lotId: string | undefined) {
  const l = lotById(s, lotId);
  return l ? daysToExpiry(l, s.today) : null;
}

export { orderSummary, productStock, quantityChain };
