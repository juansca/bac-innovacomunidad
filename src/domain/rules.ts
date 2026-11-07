// Domain rules: pure functions over the entities. They read as the specification.
import type { Delivery, Dispatch, Lot, Offer, Order, Reservation, State } from "./types";

const MS_PER_DAY = 86_400_000;

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / MS_PER_DAY);
}

export function isExpired(lot: Lot, today: string): boolean {
  return lot.expiry !== undefined && lot.expiry < today;
}

/** Days until expiry (negative if already expired); null when the lot has no expiry. */
export function daysToExpiry(lot: Lot, today: string): number | null {
  return lot.expiry ? daysBetween(today, lot.expiry) : null;
}

export function lotStock(lot: Lot, reservations: Reservation[]) {
  const reserved = reservations.filter((r) => r.lotId === lot.id && r.status === "active").reduce((s, r) => s + r.qty, 0);
  return { onHand: lot.currentQty, reserved, available: lot.currentQty - reserved };
}

/** Why a lot cannot be reserved, or null when it is fit. Messages are user-facing (Spanish). */
export function unfitReason(lot: Lot, today: string): string | null {
  if (lot.kind === "transit") return `El lote ${lot.id} está en tránsito (paso breve) y no forma parte del stock`;
  if (lot.status !== "available") return `El lote ${lot.id} no está disponible`;
  if (isExpired(lot, today)) return `El lote ${lot.id} está vencido (${lot.expiry})`;
  return null;
}

export function validateReservation(lot: Lot, qty: number, reservations: Reservation[], today: string): string | null {
  if (!(qty > 0)) return "La cantidad a reservar debe ser mayor a cero";
  const reason = unfitReason(lot, today);
  if (reason) return reason;
  const { available } = lotStock(lot, reservations);
  if (qty > available) return `El lote ${lot.id} tiene ${available} disponible; no se puede reservar ${qty}`;
  return null;
}

export function validateDispatch(lot: Lot, qty: number): string | null {
  if (!(qty > 0)) return "La cantidad a despachar debe ser mayor a cero";
  if (qty > lot.currentQty) return `El lote ${lot.id} quedaría con saldo negativo (${lot.currentQty} − ${qty})`;
  return null;
}

/** FEFO order: earliest expiry first; lots without expiry last; ties by oldest receipt. */
export function sortFEFO(lots: Lot[]): Lot[] {
  return [...lots].sort((a, b) => {
    if (a.expiry && b.expiry && a.expiry !== b.expiry) return a.expiry < b.expiry ? -1 : 1;
    if (a.expiry && !b.expiry) return -1;
    if (!a.expiry && b.expiry) return 1;
    return a.receivedAt < b.receivedAt ? -1 : a.receivedAt > b.receivedAt ? 1 : 0;
  });
}

export function productStock(productId: string, lots: Lot[], reservations: Reservation[], today: string, warningDays = 7) {
  const own = sortFEFO(lots.filter((l) => l.productId === productId && l.kind === "stock" && l.status !== "discarded"));
  const detail = own.map((l) => ({ ...l, ...lotStock(l, reservations), daysToExpiry: daysToExpiry(l, today), expired: isExpired(l, today) }));
  const sum = (f: (l: (typeof detail)[number]) => number) => detail.reduce((s, l) => s + f(l), 0);
  return {
    onHand: sum((l) => l.onHand),
    reserved: sum((l) => l.reserved),
    available: sum((l) => l.available),
    expiringSoon: sum((l) => (!l.expired && l.daysToExpiry !== null && l.daysToExpiry <= warningDays ? l.onHand : 0)),
    expired: sum((l) => (l.expired ? l.onHand : 0)),
    lots: detail,
  };
}

/** FEFO suggestion to cover a quantity. It is a proposal: the person decides. */
export function suggestReservations(productId: string, qty: number, lots: Lot[], reservations: Reservation[], today: string) {
  const fit = sortFEFO(lots.filter((l) => l.productId === productId && unfitReason(l, today) === null));
  const suggestion: { lotId: string; qty: number }[] = [];
  let remaining = qty;
  for (const l of fit) {
    if (remaining <= 0) break;
    const q = Math.min(lotStock(l, reservations).available, remaining);
    if (q <= 0) continue;
    suggestion.push({ lotId: l.id, qty: q });
    remaining -= q;
  }
  return suggestion;
}

type View = Pick<State, "pickups" | "receipts" | "lots" | "dispatches" | "deliveries" | "returns">;

function offerDispatches(offer: Offer, s: View) {
  const lotIds = new Set(s.lots.filter((l) => l.offerId === offer.id).map((l) => l.id));
  const lineBelongs = (d: Dispatch, lotId?: string) => d.offerId === offer.id || (lotId !== undefined && lotIds.has(lotId));
  const dispatches = s.dispatches.filter((d) => d.offerId === offer.id || d.lines.some((l) => lineBelongs(d, l.lotId)));
  return { lotIds, dispatches, lineBelongs };
}

/** Quantity chain of an offer: every link is recorded separately so differences are visible. */
export function quantityChain(offer: Offer, s: View) {
  const sum = <T>(xs: T[], f: (x: T) => number) => xs.reduce((acc, x) => acc + f(x), 0);
  const pickups = s.pickups.filter((p) => p.offerId === offer.id);
  const receipts = s.receipts.filter((r) => r.offerId === offer.id);
  const { lotIds, dispatches, lineBelongs } = offerDispatches(offer, s);
  const dispatchIds = new Set(dispatches.map((d) => d.id));
  const deliveries = s.deliveries.filter((d) => dispatchIds.has(d.dispatchId));
  const reviewedReturns = s.returns.filter((r) => deliveries.some((d) => d.id === r.deliveryId) && r.review);
  const offered = offer.offeredQty;
  const picked = sum(pickups, (p) => p.pickedQty);
  const dispatched = sum(dispatches, (d) => sum(d.lines.filter((l) => lineBelongs(d, l.lotId)), (l) => l.qty));
  const confirmed = sum(deliveries, (del) => {
    const d = dispatches.find((x) => x.id === del.dispatchId)!;
    return sum(del.lines.filter((l) => lineBelongs(d, l.lotId)), (l) => l.confirmedQty);
  });
  return {
    flow: offer.flow,
    offered,
    picked,
    notPicked: Math.max(0, offered - picked),
    received: sum(receipts, (r) => r.receivedQty),
    accepted: sum(receipts, (r) => r.acceptedQty),
    rejected: sum(receipts, (r) => r.rejectedQty),
    inWarehouse: sum(s.lots.filter((l) => lotIds.has(l.id) && l.kind === "stock"), (l) => l.currentQty),
    dispatched,
    confirmed,
    deliveryDifference: dispatched - confirmed,
    confirmedDeliveries: deliveries.length,
    returnedFit: sum(reviewedReturns, (r) => r.review!.fitQty),
    returnedDiscarded: sum(reviewedReturns, (r) => r.review!.discardedQty),
  };
}

export type OrderStatus = "pending" | "reserved" | "dispatched" | "partial" | "completed" | "cancelled";

/** Order summary: per line, what is reserved, dispatched, confirmed and the pending balance. */
export function orderSummary(order: Order, s: { reservations: Reservation[]; dispatches: Dispatch[]; deliveries: Delivery[] }) {
  // A dispatch redirected to another organization no longer counts for this order.
  const dispatches = s.dispatches.filter((d) => d.orderId === order.id && d.organizationId === order.organizationId);
  const dispatchIds = new Set(dispatches.map((d) => d.id));
  const deliveries = s.deliveries.filter((d) => dispatchIds.has(d.dispatchId));
  const lines = order.lines.map((line) => {
    const reserved = s.reservations.filter((r) => r.orderId === order.id && r.lineId === line.id && r.status === "active").reduce((acc, r) => acc + r.qty, 0);
    const dispatched = dispatches.flatMap((d) => d.lines).filter((l) => l.orderLineId === line.id).reduce((acc, l) => acc + l.qty, 0);
    const confirmed = deliveries.flatMap((d) => d.lines).filter((l) => l.orderLineId === line.id).reduce((acc, l) => acc + l.confirmedQty, 0);
    return { ...line, reserved, dispatched, confirmed, balance: Math.max(0, line.qty - confirmed) };
  });
  let status: OrderStatus = "pending";
  if (order.cancellation) status = "cancelled";
  else if (lines.every((l) => l.balance === 0)) status = "completed";
  else if (lines.some((l) => l.confirmed > 0)) status = "partial";
  else if (lines.some((l) => l.dispatched > 0)) status = "dispatched";
  else if (lines.some((l) => l.reserved > 0)) status = "reserved";
  return { lines, status, dispatches, deliveries };
}
