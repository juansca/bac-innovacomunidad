import { describe, expect, test } from "vitest";
import { orderSummary, productStock, quantityChain } from "@/domain/rules";
import { buildSeed } from "./seed";

const TODAY = "2026-11-16";

describe("demo seed", () => {
  const { state: s, ids } = buildSeed(TODAY);

  test("builds without breaking rules and leaves the scenarios ready", () => {
    expect(s.offers.find((o) => o.id === ids.potatoOffer)).toMatchObject({ status: "accepted", flow: "direct", offeredQty: 100 });
    expect(s.pickups.some((p) => p.offerId === ids.potatoOffer)).toBe(false);
    expect(orderSummary(s.orders.find((o) => o.id === ids.partialOrder)!, s).status).toBe("partial");
    expect(orderSummary(s.orders.find((o) => o.id === ids.pendingOrder)!, s).status).toBe("pending");
    expect(s.returns.find((r) => r.id === ids.pendingReturn)?.status).toBe("pending_review");
    expect(productStock("ART-05", s.lots, s.reservations, TODAY).expiringSoon).toBeGreaterThan(0);
  });

  test("the carrot cross-dock left no warehouse balance", () => {
    const c = quantityChain(s.offers.find((o) => o.id === ids.carrotOffer)!, s);
    expect(c.inWarehouse).toBe(0);
    expect(c.received).toBe(340);
    expect(c.accepted).toBe(330);
    expect(c.dispatched).toBe(330);
    expect(c.confirmed).toBe(328);
  });

  test("no lot is negative or over-reserved", () => {
    for (const l of s.lots) {
      const reserved = s.reservations.filter((r) => r.lotId === l.id && r.status === "active").reduce((acc, r) => acc + r.qty, 0);
      expect(l.currentQty).toBeGreaterThanOrEqual(0);
      expect(reserved).toBeLessThanOrEqual(l.currentQty);
    }
  });
});
