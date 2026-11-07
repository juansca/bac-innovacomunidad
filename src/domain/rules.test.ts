import { describe, expect, test } from "vitest";
import type { Lot, Reservation } from "./types";
import { isExpired, lotStock, orderSummary, productStock, suggestReservations, validateDispatch, validateReservation } from "./rules";

const TODAY = "2026-11-16";

function lot(partial: Partial<Lot> & { id: string }): Lot {
  return {
    productId: "ART-1",
    offerId: "OF-1",
    receiptId: "RC-1",
    donorId: "DON-1",
    initialQty: 100,
    currentQty: 100,
    locationId: "UB-1",
    storage: "dry",
    kind: "stock",
    status: "available",
    receivedAt: "2026-11-10",
    ...partial,
  };
}

function reservation(partial: Partial<Reservation> & { id: string; lotId: string; qty: number }): Reservation {
  return { orderId: "PED-1", lineId: "L1", status: "active", createdAt: TODAY, createdBy: "test", ...partial };
}

describe("lot stock", () => {
  test("available = on hand − active reservations; cancelled and dispatched ones do not count", () => {
    const l = lot({ id: "L-1", currentQty: 80 });
    const r = [
      reservation({ id: "RS-1", lotId: "L-1", qty: 30 }),
      reservation({ id: "RS-2", lotId: "L-1", qty: 10, status: "cancelled" }),
      reservation({ id: "RS-3", lotId: "L-1", qty: 5, status: "dispatched" }),
    ];
    expect(lotStock(l, r)).toEqual({ onHand: 80, reserved: 30, available: 50 });
  });

  test("reserving above the available quantity is rejected", () => {
    const l = lot({ id: "L-1", currentQty: 50 });
    const r = [reservation({ id: "RS-1", lotId: "L-1", qty: 40 })];
    expect(validateReservation(l, 10, r, TODAY)).toBeNull();
    expect(validateReservation(l, 11, r, TODAY)).toMatch(/disponible/);
    expect(validateReservation(l, 0, r, TODAY)).toMatch(/mayor a cero/);
  });

  test("dispatching cannot leave a negative balance", () => {
    const l = lot({ id: "L-1", currentQty: 20 });
    expect(validateDispatch(l, 20)).toBeNull();
    expect(validateDispatch(l, 21)).toMatch(/negativo/);
  });

  test("expired or transit lots cannot be reserved", () => {
    const expired = lot({ id: "L-1", expiry: "2026-11-15" });
    const transit = lot({ id: "L-2", kind: "transit" });
    expect(isExpired(expired, TODAY)).toBe(true);
    expect(validateReservation(expired, 1, [], TODAY)).toMatch(/vencid/);
    expect(validateReservation(transit, 1, [], TODAY)).toMatch(/tránsito/);
  });
});

describe("product stock", () => {
  test("aggregates stock lots and excludes cross-dock transit", () => {
    const lots = [
      lot({ id: "L-1", currentQty: 100, expiry: "2026-11-20" }),
      lot({ id: "L-2", currentQty: 40, expiry: "2027-03-01" }),
      lot({ id: "L-3", currentQty: 500, kind: "transit" }),
    ];
    const r = [reservation({ id: "RS-1", lotId: "L-1", qty: 30 })];
    const s = productStock("ART-1", lots, r, TODAY, 7);
    expect(s.onHand).toBe(140);
    expect(s.reserved).toBe(30);
    expect(s.available).toBe(110);
    expect(s.expiringSoon).toBe(100); // L-1 expires in 4 days
    expect(s.lots.map((x) => x.id)).toEqual(["L-1", "L-2"]);
  });
});

describe("FEFO", () => {
  test("suggests the fit lots closest to expiry first, no-expiry last, and skips expired ones", () => {
    const lots = [
      lot({ id: "L-none", currentQty: 100 }),
      lot({ id: "L-far", currentQty: 100, expiry: "2027-01-10" }),
      lot({ id: "L-near", currentQty: 30, expiry: "2026-11-25" }),
      lot({ id: "L-expired", currentQty: 100, expiry: "2026-11-01" }),
    ];
    expect(suggestReservations("ART-1", 120, lots, [], TODAY)).toEqual([
      { lotId: "L-near", qty: 30 },
      { lotId: "L-far", qty: 90 },
    ]);
  });

  test("discounts active reservations and leaves the rest uncovered when stock is short", () => {
    const lots = [lot({ id: "L-1", currentQty: 50, expiry: "2026-12-01" })];
    const r = [reservation({ id: "RS-1", lotId: "L-1", qty: 45 })];
    expect(suggestReservations("ART-1", 20, lots, r, TODAY)).toEqual([{ lotId: "L-1", qty: 5 }]);
  });

  test("an order can be completed from several lots and a lot can be shared by several organizations", () => {
    const lots = [lot({ id: "L-a", currentQty: 60, expiry: "2026-12-01" }), lot({ id: "L-b", currentQty: 60, expiry: "2026-12-10" })];
    const org1 = suggestReservations("ART-1", 80, lots, [], TODAY);
    expect(org1).toEqual([
      { lotId: "L-a", qty: 60 },
      { lotId: "L-b", qty: 20 },
    ]);
    const org1Reservations = org1.map((x, i) => reservation({ id: `RS-${i}`, orderId: "PED-1", lotId: x.lotId, qty: x.qty }));
    expect(suggestReservations("ART-1", 30, lots, org1Reservations, TODAY)).toEqual([{ lotId: "L-b", qty: 30 }]);
  });
});

describe("orders", () => {
  test("a partial delivery leaves a pending balance and a partial status", () => {
    const order = {
      id: "PED-1",
      organizationId: "ORG-1",
      date: TODAY,
      origin: "organization" as const,
      channel: "whatsapp",
      notes: "",
      lines: [{ id: "L1", productId: "ART-1", qty: 100, unit: "kg" as const }],
    };
    const dispatches = [
      {
        id: "DS-1",
        organizationId: "ORG-1",
        orderId: "PED-1",
        flow: "warehouse" as const,
        date: TODAY,
        lines: [{ productId: "ART-1", qty: 60, orderLineId: "L1" }],
        responsible: "Luciana Paz",
        status: "delivered" as const,
        destinationChanges: [],
      },
    ];
    const deliveries = [
      {
        id: "EN-1",
        dispatchId: "DS-1",
        organizationId: "ORG-1",
        date: TODAY,
        confirmedBy: "Referente",
        recordedBy: "test",
        lines: [{ productId: "ART-1", orderLineId: "L1", dispatchedQty: 60, confirmedQty: 58 }],
      },
    ];
    const r = orderSummary(order, { reservations: [], dispatches, deliveries });
    expect(r.status).toBe("partial");
    expect(r.lines[0].confirmed).toBe(58);
    expect(r.lines[0].balance).toBe(42);
  });
});
