import { beforeEach, describe, expect, test } from "vitest";
import { apply } from "./actions";
import { productStock, quantityChain } from "./rules";
import { DomainError, emptyState, type State } from "./types";

const TODAY = "2026-11-16";
const NOW = "2026-11-16T10:00";
const meta = { now: NOW };

function base(): State {
  const s = emptyState(TODAY);
  s.products.push({ id: "ART-1", name: "Papa", category: "Frutas y verduras", unit: "kg", storage: "dry" });
  s.locations.push({ id: "UB-1", name: "Estantería A", type: "dry" }, { id: "UB-T", name: "Zona de tránsito", type: "transit" });
  s.donors.push({
    id: "DON-1",
    name: "Mayorista Don Anselmo",
    type: "Mayorista",
    contacts: [],
    pickupPoints: [{ id: "PR-1", name: "Depósito", address: "Calle 1", neighborhood: "Alberdi", lat: 0, lng: 0, hours: "8 a 12" }],
    notes: "",
    tasks: [],
  });
  for (const id of ["ORG-1", "ORG-2"]) {
    s.organizations.push({
      id,
      name: `Comedor ${id}`,
      type: "Comedor",
      contacts: [{ name: "Ref", role: "Referente", phone: "" }],
      address: "",
      neighborhood: "Güemes",
      lat: 0,
      lng: 0,
      hours: "",
      linkStatus: "active",
      storage: { fridge: true, freezer: false, dryNotes: "" },
      notes: "",
    });
  }
  return s;
}

function registerOffer(s: State, qty = 100) {
  return apply(
    s,
    {
      type: "registerOffer",
      data: {
        donorId: "DON-1",
        pickupPointId: "PR-1",
        productId: "ART-1",
        description: "Papa negra en bolsas",
        offeredQty: qty,
        unit: "kg",
        storage: "dry",
        pickup: { date: TODAY, from: "09:00", to: "11:00" },
        channel: "WhatsApp",
        reference: "",
        kind: "one_off",
      },
    },
    meta,
  );
}

describe("direct flow: one offer, two soup kitchens", () => {
  let s: State;
  beforeEach(() => {
    s = registerOffer(base());
    const offer = s.offers[0];
    s = apply(s, { type: "decideOffer", offerId: offer.id, decision: "accept", flow: "direct", allocations: [{ organizationId: "ORG-1", qty: 55 }, { organizationId: "ORG-2", qty: 45 }] }, meta);
    s = apply(s, { type: "registerPickup", offerId: offer.id, pickedQty: 90, responsible: "Luciana Paz" }, meta);
  });

  test("100 offered, 90 picked, 50 and 40 delivered: the 10 not picked are neither waste nor delivery", () => {
    const offer = s.offers[0];
    const [d1, d2] = s.dispatches.filter((d) => d.offerId === offer.id);
    expect(s.dispatches).toHaveLength(2);
    s = apply(s, { type: "confirmDelivery", dispatchId: d1.id, confirmedBy: "Ref", lines: [{ productId: "ART-1", confirmedQty: 50 }] }, meta);
    s = apply(s, { type: "confirmDelivery", dispatchId: d2.id, confirmedBy: "Ref", lines: [{ productId: "ART-1", confirmedQty: 40 }] }, meta);
    const c = quantityChain(offer, s);
    expect(c.offered).toBe(100);
    expect(c.picked).toBe(90);
    expect(c.notPicked).toBe(10);
    expect(c.rejected).toBe(0);
    expect(c.confirmed).toBe(90);
    expect(c.confirmedDeliveries).toBe(2);
  });

  test("the direct flow never enters the warehouse", () => {
    expect(s.receipts).toHaveLength(0);
    expect(s.lots).toHaveLength(0);
    expect(productStock("ART-1", s.lots, s.reservations, TODAY).onHand).toBe(0);
  });
});

describe("warehouse flow", () => {
  let s: State;
  beforeEach(() => {
    s = registerOffer(base(), 200);
    const offer = s.offers[0];
    s = apply(s, { type: "decideOffer", offerId: offer.id, decision: "accept", flow: "warehouse", allocations: [] }, meta);
    s = apply(s, { type: "registerPickup", offerId: offer.id, pickedQty: 180, responsible: "Luciana Paz" }, meta);
  });

  test("on receipt only the accepted quantity becomes available", () => {
    s = apply(s, { type: "registerReceipt", pickupId: s.pickups[0].id, receivedQty: 180, acceptedQty: 170, rejectionReason: "Bolsas rotas", locationId: "UB-1", expiry: "2026-12-20" }, meta);
    const c = quantityChain(s.offers[0], s);
    expect(c.received).toBe(180);
    expect(c.accepted).toBe(170);
    expect(c.rejected).toBe(10);
    expect(productStock("ART-1", s.lots, s.reservations, TODAY).available).toBe(170);
    expect(s.lots[0].kind).toBe("stock");
  });

  test("reserving more than available throws and leaves the state untouched", () => {
    s = apply(s, { type: "registerReceipt", pickupId: s.pickups[0].id, receivedQty: 180, acceptedQty: 180, locationId: "UB-1" }, meta);
    s = apply(s, { type: "createOrder", organizationId: "ORG-1", origin: "organization", channel: "Teléfono", lines: [{ productId: "ART-1", qty: 200, unit: "kg" }], notes: "" }, meta);
    const order = s.orders[0];
    expect(() => apply(s, { type: "reserve", orderId: order.id, lineId: order.lines[0].id, reservations: [{ lotId: s.lots[0].id, qty: 181 }] }, meta)).toThrow(DomainError);
    expect(s.reservations).toHaveLength(0);
  });

  test("cancelling an order releases its reservations and records who, when and why", () => {
    s = apply(s, { type: "registerReceipt", pickupId: s.pickups[0].id, receivedQty: 180, acceptedQty: 180, locationId: "UB-1" }, meta);
    s = apply(s, { type: "createOrder", organizationId: "ORG-1", origin: "organization", channel: "Teléfono", lines: [{ productId: "ART-1", qty: 100, unit: "kg" }], notes: "" }, meta);
    const order = s.orders[0];
    s = apply(s, { type: "reserve", orderId: order.id, lineId: order.lines[0].id, reservations: [{ lotId: s.lots[0].id, qty: 100 }] }, meta);
    expect(productStock("ART-1", s.lots, s.reservations, TODAY).available).toBe(80);
    s = apply(s, { type: "cancelOrder", orderId: order.id, reason: "El comedor cerró por vacaciones" }, meta);
    expect(productStock("ART-1", s.lots, s.reservations, TODAY).available).toBe(180);
    expect(s.reservations[0].status).toBe("cancelled");
    const h = s.history.at(-1)!;
    expect(h).toMatchObject({ action: "cancelOrder", user: "Valeria Montes", reason: "El comedor cerró por vacaciones", date: NOW });
  });

  test("a return is not available again until reviewed; discarded quantity is waste", () => {
    s = apply(s, { type: "registerReceipt", pickupId: s.pickups[0].id, receivedQty: 180, acceptedQty: 180, locationId: "UB-1" }, meta);
    s = apply(s, { type: "createOrder", organizationId: "ORG-1", origin: "bank", channel: "", lines: [{ productId: "ART-1", qty: 100, unit: "kg" }], notes: "" }, meta);
    const order = s.orders[0];
    s = apply(s, { type: "reserve", orderId: order.id, lineId: order.lines[0].id, reservations: [{ lotId: s.lots[0].id, qty: 100 }] }, meta);
    s = apply(s, { type: "dispatch", orderId: order.id, reservationIds: [s.reservations[0].id], responsible: "Luciana Paz", vehicle: "Utilitario" }, meta);
    expect(s.lots[0].currentQty).toBe(80);
    s = apply(s, { type: "confirmDelivery", dispatchId: s.dispatches[0].id, confirmedBy: "Ref", lines: [{ productId: "ART-1", confirmedQty: 100 }] }, meta);
    s = apply(s, { type: "registerReturn", deliveryId: s.deliveries[0].id, productId: "ART-1", qty: 30, reason: "Llegó con humedad" }, meta);
    expect(s.returns[0].status).toBe("pending_review");
    expect(s.lots[0].currentQty).toBe(80);
    expect(productStock("ART-1", s.lots, s.reservations, TODAY).available).toBe(80);
    s = apply(s, { type: "reviewReturn", returnId: s.returns[0].id, fitQty: 20, note: "10 kg descartados" }, meta);
    expect(s.lots[0].currentQty).toBe(100);
    expect(s.returns[0].review?.discardedQty).toBe(10);
    expect(quantityChain(s.offers[0], s).returnedDiscarded).toBe(10);
  });

  test("changing a dispatch destination is recorded with a reason", () => {
    s = apply(s, { type: "registerReceipt", pickupId: s.pickups[0].id, receivedQty: 180, acceptedQty: 180, locationId: "UB-1" }, meta);
    s = apply(s, { type: "createOrder", organizationId: "ORG-1", origin: "bank", channel: "", lines: [{ productId: "ART-1", qty: 50, unit: "kg" }], notes: "" }, meta);
    const order = s.orders[0];
    s = apply(s, { type: "reserve", orderId: order.id, lineId: order.lines[0].id, reservations: [{ lotId: s.lots[0].id, qty: 50 }] }, meta);
    s = apply(s, { type: "dispatch", orderId: order.id, reservationIds: [s.reservations[0].id], responsible: "Luciana Paz" }, meta);
    s = apply(s, { type: "changeDestination", dispatchId: s.dispatches[0].id, organizationId: "ORG-2", reason: "Comedor cerrado al llegar" }, meta);
    expect(s.dispatches[0].organizationId).toBe("ORG-2");
    expect(s.dispatches[0].destinationChanges[0]).toMatchObject({ fromOrganizationId: "ORG-1", reason: "Comedor cerrado al llegar", user: "Valeria Montes" });
  });
});

describe("cross-dock (paso breve)", () => {
  test("entry and exit are linked without creating a warehouse balance", () => {
    let s = registerOffer(base(), 300);
    const offer = s.offers[0];
    s = apply(s, { type: "decideOffer", offerId: offer.id, decision: "accept", flow: "cross_dock", allocations: [{ organizationId: "ORG-1", qty: 150 }, { organizationId: "ORG-2", qty: 150 }] }, meta);
    s = apply(s, { type: "registerPickup", offerId: offer.id, pickedQty: 300, responsible: "Luciana Paz" }, meta);
    s = apply(s, { type: "registerReceipt", pickupId: s.pickups[0].id, receivedQty: 300, acceptedQty: 290, rejectionReason: "Verdura pasada", locationId: "UB-T" }, meta);
    expect(s.lots[0].kind).toBe("transit");
    expect(productStock("ART-1", s.lots, s.reservations, TODAY).onHand).toBe(0);
    const exits = s.dispatches.filter((d) => d.offerId === offer.id);
    expect(exits).toHaveLength(2);
    expect(exits.map((d) => d.lines[0].qty)).toEqual([145, 145]);
    expect(exits[0].lines[0].lotId).toBe(s.lots[0].id);
    expect(s.lots[0].currentQty).toBe(0);
  });
});

describe("governance", () => {
  test("permissions deny by default: warehouse cannot decide an offer", () => {
    let s = registerOffer(base());
    s = { ...s, role: "warehouse" };
    expect(() => apply(s, { type: "decideOffer", offerId: s.offers[0].id, decision: "reject", reason: "Sin cadena de frío" }, meta)).toThrow(/permiso/);
  });

  test("every action leaves a history entry with user and role", () => {
    const s = registerOffer(base());
    expect(s.history).toHaveLength(1);
    expect(s.history[0]).toMatchObject({ action: "registerOffer", role: "coordination", user: "Valeria Montes", entityId: s.offers[0].id });
  });
});
