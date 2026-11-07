// Demo seed: built by applying real domain actions, so history and stock are always consistent.
import { apply, type Action } from "@/domain/actions";
import { emptyState, type Allocation, type Flow, type Role, type State } from "@/domain/types";
import { DONORS, LOCATIONS, ORGANIZATIONS, PRODUCTS } from "./master-data";

export function relativeDate(today: string, days: number): string {
  const d = new Date(`${today}T12:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export interface Seed {
  state: State;
  ids: Record<string, string>;
}

type OfferData = Extract<Action, { type: "registerOffer" }>["data"];

export function buildSeed(today: string): Seed {
  let s = emptyState(today);
  s.products = structuredClone(PRODUCTS);
  s.locations = structuredClone(LOCATIONS);
  s.donors = structuredClone(DONORS);
  // Link status changes are applied as actions below so the history carries their reasons.
  s.organizations = structuredClone(ORGANIZATIONS).map((o) => ({ ...o, linkStatus: "active" as const }));
  const ids: Record<string, string> = {};

  const as = (role: Role) => {
    s = { ...s, role };
  };
  const step = (day: number, time: string, action: Action) => {
    s = apply(s, action, { now: `${relativeDate(today, day)}T${time}` });
  };
  const last = <T extends { id: string }>(xs: T[]) => xs[xs.length - 1].id;
  const offer = (day: number, time: string, data: OfferData) => {
    as("coordination");
    step(day, time, { type: "registerOffer", data });
    return last(s.offers);
  };
  const accept = (day: number, time: string, offerId: string, flow: Flow, allocations: Allocation[] = [], reason?: string) => {
    as("coordination");
    step(day, time, { type: "decideOffer", offerId, decision: "accept", flow, allocations, reason });
  };
  const pickUp = (day: number, time: string, offerId: string, pickedQty: number, vehicle = "Utilitario BAC 1", note?: string, split?: Allocation[]) => {
    as("logistics");
    step(day, time, { type: "registerPickup", offerId, pickedQty, responsible: "Luciana Paz", vehicle, note, split });
    return last(s.pickups);
  };
  const receive = (day: number, time: string, pickupId: string, receivedQty: number, acceptedQty: number, locationId: string, expiry?: string, rejectionReason?: string) => {
    as("warehouse");
    step(day, time, { type: "registerReceipt", pickupId, receivedQty, acceptedQty, rejectionReason, locationId, expiry });
    return last(s.lots);
  };
  const order = (day: number, time: string, organizationId: string, origin: "organization" | "bank", channel: string, lines: { productId: string; qty: number }[], notes = "") => {
    as(origin === "bank" ? "coordination" : "org_support");
    step(day, time, {
      type: "createOrder",
      organizationId,
      origin,
      channel,
      notes,
      lines: lines.map((l) => ({ ...l, unit: PRODUCTS.find((p) => p.id === l.productId)!.unit })),
    });
    return last(s.orders);
  };
  const reserve = (day: number, time: string, orderId: string, lineNo: number, reservations: { lotId: string; qty: number }[]) => {
    as("warehouse");
    step(day, time, { type: "reserve", orderId, lineId: `${orderId}-${lineNo}`, reservations });
  };
  const dispatch = (day: number, time: string, orderId: string, vehicle = "Utilitario BAC 1") => {
    as("warehouse");
    const reservationIds = s.reservations.filter((r) => r.orderId === orderId && r.status === "active").map((r) => r.id);
    step(day, time, { type: "dispatch", orderId, reservationIds, responsible: "Luciana Paz", vehicle });
    return last(s.dispatches);
  };
  const inTransit = (day: number, time: string, dispatchId: string) => {
    as("logistics");
    step(day, time, { type: "markDispatch", dispatchId, status: "in_transit" });
  };
  const confirm = (day: number, time: string, dispatchId: string, confirmedBy: string, adjustments: Record<string, { qty: number; note: string }> = {}) => {
    as("logistics");
    const d = s.dispatches.find((x) => x.id === dispatchId)!;
    step(day, time, {
      type: "confirmDelivery",
      dispatchId,
      confirmedBy,
      lines: d.lines.map((l) => ({ productId: l.productId, lotId: l.lotId, confirmedQty: adjustments[l.productId]?.qty ?? l.qty, note: adjustments[l.productId]?.note })),
    });
    return last(s.deliveries);
  };
  const dispatchOf = (orderId: string) => s.dispatches.find((d) => d.orderId === orderId)!.id;
  const dispatchesOfOffer = (offerId: string) => s.dispatches.filter((d) => d.offerId === offerId);

  // ---- Link status of some organizations (history with reasons) ----
  as("coordination");
  step(-30, "09:30", { type: "updateOrganization", organizationId: "ORG-013", changes: { linkStatus: "inactive", hours: "—" }, reason: "El comedor cerró en septiembre; el referente se mudó" });
  step(-25, "11:00", { type: "updateOrganization", organizationId: "ORG-006", changes: { linkStatus: "waiting" }, reason: "Sin equipamiento de frío; se espera la donación de una heladera" });
  step(-20, "15:20", { type: "updateOrganization", organizationId: "ORG-012", changes: { linkStatus: "waiting" }, reason: "Relevamiento inicial pendiente" });

  // ---- Warehouse intake (previous weeks) ----
  ids.flourOffer = offer(-20, "09:10", { donorId: "DON-05", pickupPointId: "PR-06", productId: "ART-10", description: "Harina 000 en bolsas de 25 kg", offeredQty: 600, unit: "kg", storage: "dry", expiry: relativeDate(today, 120), pickup: { date: relativeDate(today, -19), from: "09:00", to: "12:00" }, channel: "Correo electrónico", reference: "Mail de P. Lencinas", kind: "one_off" });
  accept(-20, "10:00", ids.flourOffer, "warehouse");
  ids.flourLot = receive(-19, "11:30", pickUp(-19, "10:15", ids.flourOffer, 600, "Camión BAC 2"), 600, 600, "UB-A1");

  ids.riceOffer = offer(-20, "12:00", { donorId: "DON-02", pickupPointId: "PR-03", productId: "ART-08", description: "Arroz largo fino, bolsas de 1 kg", offeredQty: 400, unit: "kg", storage: "dry", expiry: relativeDate(today, 200), pickup: { date: relativeDate(today, -19), from: "14:00", to: "17:00" }, channel: "WhatsApp", reference: "", kind: "one_off" });
  accept(-20, "12:30", ids.riceOffer, "warehouse");
  ids.riceLot = receive(-19, "17:30", pickUp(-19, "15:00", ids.riceOffer, 400, "Camión BAC 2"), 400, 390, "UB-A2", undefined, "10 bolsas rotas en el traslado");

  ids.oilOffer = offer(-18, "09:00", { donorId: "DON-08", pickupPointId: "PR-09", productId: "ART-11", description: "Aceite de girasol, botellas de 1,5 l", offeredQty: 300, unit: "liters", storage: "dry", expiry: relativeDate(today, 90), pickup: { date: relativeDate(today, -18), from: "09:00", to: "12:00" }, channel: "Teléfono", reference: "", kind: "one_off" });
  accept(-18, "09:20", ids.oilOffer, "warehouse");
  ids.oilLot = receive(-18, "12:30", pickUp(-18, "10:40", ids.oilOffer, 300), 300, 300, "UB-B1");

  ids.shortMilkOffer = offer(-18, "14:00", { donorId: "DON-04", pickupPointId: "PR-05", productId: "ART-05", description: "Leche entera larga vida, vencimiento corto", offeredQty: 500, unit: "liters", storage: "dry", expiry: relativeDate(today, 5), pickup: { date: relativeDate(today, -17), from: "10:00", to: "12:00" }, channel: "Correo electrónico", reference: "", kind: "one_off" });
  accept(-18, "14:30", ids.shortMilkOffer, "warehouse", [], "Vencimiento corto: priorizar en las próximas entregas");
  ids.shortMilkLot = receive(-17, "12:15", pickUp(-17, "10:30", ids.shortMilkOffer, 500, "Camión BAC 2"), 500, 500, "UB-A1");

  // ---- Orders of the first fortnight ----
  ids.historicOrder1 = order(-15, "09:40", "ORG-007", "organization", "WhatsApp", [{ productId: "ART-10", qty: 50 }, { productId: "ART-08", qty: 40 }, { productId: "ART-05", qty: 30 }], "Pedido semanal");
  reserve(-15, "11:00", ids.historicOrder1, 1, [{ lotId: ids.flourLot, qty: 50 }]);
  reserve(-15, "11:01", ids.historicOrder1, 2, [{ lotId: ids.riceLot, qty: 40 }]);
  reserve(-15, "11:02", ids.historicOrder1, 3, [{ lotId: ids.shortMilkLot, qty: 30 }]);
  dispatch(-14, "08:30", ids.historicOrder1);
  inTransit(-14, "09:30", dispatchOf(ids.historicOrder1));
  confirm(-14, "11:45", dispatchOf(ids.historicOrder1), "Jorge Ludueña");

  const semillasOrder = order(-15, "10:10", "ORG-001", "organization", "Teléfono", [{ productId: "ART-10", qty: 60 }, { productId: "ART-11", qty: 30 }]);
  reserve(-15, "11:10", semillasOrder, 1, [{ lotId: ids.flourLot, qty: 60 }]);
  reserve(-15, "11:11", semillasOrder, 2, [{ lotId: ids.oilLot, qty: 30 }]);
  dispatch(-14, "08:40", semillasOrder);
  inTransit(-14, "09:30", dispatchOf(semillasOrder));
  confirm(-14, "13:00", dispatchOf(semillasOrder), "Marcela Quinteros", { "ART-11": { qty: 28, note: "2 botellas rotas en el traslado" } });

  const fogonOrder = order(-12, "09:00", "ORG-003", "organization", "WhatsApp", [{ productId: "ART-08", qty: 40 }, { productId: "ART-05", qty: 40 }]);
  reserve(-12, "10:00", fogonOrder, 1, [{ lotId: ids.riceLot, qty: 40 }]);
  reserve(-12, "10:01", fogonOrder, 2, [{ lotId: ids.shortMilkLot, qty: 40 }]);
  dispatch(-11, "08:30", fogonOrder);
  inTransit(-11, "09:00", dispatchOf(fogonOrder));
  confirm(-11, "12:10", dispatchOf(fogonOrder), "Sofía Benegas");

  // ---- Cross-dock: carrots for three soup kitchens ----
  ids.carrotOffer = offer(-12, "07:30", { donorId: "DON-03", pickupPointId: "PR-04", productId: "ART-02", description: "Zanahoria en cajones de 20 kg", offeredQty: 350, unit: "kg", storage: "dry", pickup: { date: relativeDate(today, -12), from: "06:00", to: "09:00" }, channel: "WhatsApp", reference: "", kind: "one_off" });
  accept(-12, "07:45", ids.carrotOffer, "cross_dock", [{ organizationId: "ORG-007", qty: 120 }, { organizationId: "ORG-002", qty: 80 }, { organizationId: "ORG-009", qty: 150 }]);
  ids.carrotLot = receive(-12, "09:40", pickUp(-12, "08:20", ids.carrotOffer, 340, "Camión BAC 2", "Un cajón menos de lo anunciado"), 340, 330, "UB-T", undefined, "10 kg con producto pasado");
  {
    const exits = dispatchesOfOffer(ids.carrotOffer);
    for (const d of exits) inTransit(-12, "10:30", d.id);
    confirm(-12, "11:50", exits[0].id, "Noemí Ocampo");
    confirm(-12, "12:40", exits[1].id, "Rubén Aliaga");
    confirm(-12, "13:30", exits[2].id, "Walter Gigena", { "ART-02": { qty: exits[2].lines[0].qty - 2, note: "2 kg con producto pasado al llegar" } });
  }

  // ---- Second fortnight ----
  ids.longMilkOffer = offer(-10, "10:00", { donorId: "DON-01", pickupPointId: "PR-01", productId: "ART-05", description: "Leche larga vida, cajas de 12", offeredQty: 240, unit: "liters", storage: "dry", expiry: relativeDate(today, 60), pickup: { date: relativeDate(today, -10), from: "08:00", to: "11:00" }, channel: "WhatsApp", reference: "", kind: "one_off" });
  accept(-10, "10:15", ids.longMilkOffer, "warehouse");
  ids.longMilkLot = receive(-10, "12:00", pickUp(-10, "10:50", ids.longMilkOffer, 240), 240, 240, "UB-A2");

  ids.chickenOffer = offer(-9, "09:00", { donorId: "DON-07", pickupPointId: "PR-08", productId: "ART-14", description: "Pollo entero congelado, bolsas de 10 kg", offeredQty: 180, unit: "kg", storage: "frozen", expiry: relativeDate(today, 40), pickup: { date: relativeDate(today, -9), from: "10:00", to: "11:00" }, channel: "Teléfono", reference: "", kind: "one_off" });
  accept(-9, "09:15", ids.chickenOffer, "warehouse");
  ids.chickenLot = receive(-9, "11:40", pickUp(-9, "10:30", ids.chickenOffer, 180, "Utilitario BAC 1 (conservadoras)"), 180, 180, "UB-C1");

  ids.bankAllocationOrder = order(-8, "09:00", "ORG-007", "bank", "", [{ productId: "ART-14", qty: 40 }, { productId: "ART-08", qty: 20 }], "Asignación por disponibilidad de pollo; el comedor tiene freezer");
  reserve(-8, "10:00", ids.bankAllocationOrder, 1, [{ lotId: ids.chickenLot, qty: 40 }]);
  reserve(-8, "10:01", ids.bankAllocationOrder, 2, [{ lotId: ids.riceLot, qty: 20 }]);
  dispatch(-7, "08:30", ids.bankAllocationOrder, "Utilitario BAC 1 (conservadoras)");
  inTransit(-7, "09:00", dispatchOf(ids.bankAllocationOrder));
  confirm(-7, "11:30", dispatchOf(ids.bankAllocationOrder), "Jorge Ludueña");

  const tunasOrder = order(-7, "10:00", "ORG-011", "organization", "WhatsApp", [{ productId: "ART-14", qty: 30 }]);
  reserve(-7, "10:30", tunasOrder, 1, [{ lotId: ids.chickenLot, qty: 30 }]);
  dispatch(-6, "08:30", tunasOrder, "Utilitario BAC 1 (conservadoras)");
  inTransit(-6, "09:00", dispatchOf(tunasOrder));
  const tunasDelivery = confirm(-6, "11:00", dispatchOf(tunasOrder), "Ernesto Farías");
  as("org_support");
  step(-5, "16:20", { type: "registerReturn", deliveryId: tunasDelivery, productId: "ART-14", qty: 8, reason: "Freezer sin luz durante dos días; parte del pollo se descongeló" });
  ids.pendingReturn = last(s.returns);

  // Direct: sliced bread to two snack centers
  ids.breadOffer = offer(-6, "08:00", { donorId: "DON-01", pickupPointId: "PR-01", productId: "ART-13", description: "Pan de molde, vencimiento en 3 días", offeredQty: 120, unit: "units", storage: "dry", expiry: relativeDate(today, -3), pickup: { date: relativeDate(today, -6), from: "08:00", to: "10:00" }, channel: "WhatsApp", reference: "", kind: "recurring", recurrence: "Martes y viernes" });
  accept(-6, "08:10", ids.breadOffer, "direct", [{ organizationId: "ORG-005", qty: 60 }, { organizationId: "ORG-008", qty: 60 }]);
  pickUp(-6, "09:15", ids.breadOffer, 120);
  for (const d of dispatchesOfOffer(ids.breadOffer)) confirm(-6, d.organizationId === "ORG-005" ? "16:30" : "17:10", d.id, d.organizationId === "ORG-005" ? "Tomás Peralta Vivas" : "Analía Córdoba Ruiz");

  // Order with partial delivery: lentils out of stock
  ids.partialOrder = order(-5, "09:30", "ORG-007", "organization", "WhatsApp", [{ productId: "ART-10", qty: 80 }, { productId: "ART-11", qty: 60 }, { productId: "ART-15", qty: 50 }], "Pide lentejas para guiso de la semana que viene");
  reserve(-5, "10:30", ids.partialOrder, 1, [{ lotId: ids.flourLot, qty: 80 }]);
  reserve(-5, "10:31", ids.partialOrder, 2, [{ lotId: ids.oilLot, qty: 60 }]);
  dispatch(-4, "08:30", ids.partialOrder);
  inTransit(-4, "09:00", dispatchOf(ids.partialOrder));
  confirm(-4, "12:00", dispatchOf(ids.partialOrder), "Noemí Ocampo");

  // Destination change
  const ollitaOrder = order(-9, "11:00", "ORG-014", "organization", "Teléfono", [{ productId: "ART-10", qty: 40 }]);
  reserve(-9, "11:30", ollitaOrder, 1, [{ lotId: ids.flourLot, qty: 40 }]);
  dispatch(-8, "08:30", ollitaOrder);
  inTransit(-8, "09:00", dispatchOf(ollitaOrder));
  as("coordination");
  step(-8, "11:20", { type: "changeDestination", dispatchId: dispatchOf(ollitaOrder), organizationId: "ORG-010", reason: "Comedor cerrado al llegar; no atendieron el teléfono. Horizonte Sur queda a diez cuadras y había pedido harina" });
  ids.redirectedOrder = ollitaOrder;
  confirm(-8, "12:05", dispatchOf(ollitaOrder), "Daniela Brizuela");

  // Cancelled order
  const solOrder = order(-6, "15:00", "ORG-012", "organization", "Teléfono", [{ productId: "ART-08", qty: 30 }]);
  reserve(-6, "15:30", solOrder, 1, [{ lotId: ids.riceLot, qty: 30 }]);
  as("coordination");
  step(-5, "09:10", { type: "cancelOrder", orderId: solOrder, reason: "La organización está en lista de espera hasta completar el relevamiento; se prioriza a las activas" });
  ids.cancelledOrder = solOrder;

  // Lentils arrive after the partial order
  ids.lentilOffer = offer(-4, "09:00", { donorId: "DON-02", pickupPointId: "PR-03", productId: "ART-15", description: "Lentejas secas, bolsas de 500 g", offeredQty: 200, unit: "kg", storage: "dry", expiry: relativeDate(today, 300), pickup: { date: relativeDate(today, -3), from: "14:00", to: "17:00" }, channel: "WhatsApp", reference: "", kind: "one_off" });
  accept(-4, "09:30", ids.lentilOffer, "warehouse");
  ids.lentilLot = receive(-3, "17:20", pickUp(-3, "15:10", ids.lentilOffer, 200), 200, 200, "UB-B1");

  // Yogurt with very short expiry (expiring soon)
  ids.yogurtOffer = offer(-3, "09:00", { donorId: "DON-04", pickupPointId: "PR-05", productId: "ART-06", description: "Yogur bebible, sachets de 1 l", offeredQty: 120, unit: "liters", storage: "cold", expiry: relativeDate(today, 2), pickup: { date: relativeDate(today, -3), from: "10:00", to: "12:00" }, channel: "Teléfono", reference: "", kind: "one_off" });
  accept(-3, "09:10", ids.yogurtOffer, "warehouse", [], "Vence en 5 días: asignar esta semana");
  ids.yogurtLot = receive(-3, "12:30", pickUp(-3, "11:00", ids.yogurtOffer, 120, "Utilitario BAC 1 (conservadoras)"), 120, 120, "UB-F1");

  // Rejected offer
  ids.rejectedOffer = offer(-3, "16:00", { donorId: "DON-08", pickupPointId: "PR-09", productId: "ART-18", description: "Carne picada, bandejas de 1 kg", offeredQty: 50, unit: "kg", storage: "frozen", expiry: relativeDate(today, 1), pickup: { date: relativeDate(today, -2), from: "09:00", to: "12:00" }, channel: "Teléfono", reference: "", kind: "one_off" });
  as("coordination");
  step(-3, "16:30", { type: "decideOffer", offerId: ids.rejectedOffer, decision: "reject", reason: "No se puede garantizar la cadena de frío en el traslado y el vencimiento es inmediato" });

  // Pending order (to reserve with FEFO)
  ids.pendingOrder = order(-3, "10:30", "ORG-004", "organization", "WhatsApp", [{ productId: "ART-05", qty: 100 }, { productId: "ART-08", qty: 30 }], "Para la merienda de la semana");

  // Reserved order, not dispatched
  ids.reservedOrder = order(-2, "09:00", "ORG-002", "organization", "WhatsApp", [{ productId: "ART-10", qty: 60 }, { productId: "ART-05", qty: 40 }]);
  reserve(-2, "10:00", ids.reservedOrder, 1, [{ lotId: ids.flourLot, qty: 60 }]);
  reserve(-2, "10:01", ids.reservedOrder, 2, [{ lotId: ids.shortMilkLot, qty: 40 }]);

  // Registered offer, undecided
  ids.undecidedOffer = offer(-2, "11:00", { donorId: "DON-06", pickupPointId: "PR-07", productId: "ART-17", description: "Galletitas dulces surtidas, paquetes de 300 g", offeredQty: 300, unit: "units", storage: "dry", expiry: relativeDate(today, 30), pickup: { date: relativeDate(today, 1), from: "13:00", to: "15:00" }, channel: "WhatsApp", reference: "Mensaje de M. Villarreal", kind: "one_off" });

  // Pasta: picked up today, receipt pending
  ids.pastaOffer = offer(-2, "15:00", { donorId: "DON-05", pickupPointId: "PR-06", productId: "ART-09", description: "Fideos secos tirabuzón, paquetes de 500 g", offeredQty: 400, unit: "kg", storage: "dry", expiry: relativeDate(today, 240), pickup: { date: today, from: "08:00", to: "09:00" }, channel: "Correo electrónico", reference: "", kind: "one_off" });
  accept(-2, "15:20", ids.pastaOffer, "warehouse");
  ids.pastaPickup = pickUp(0, "08:40", ids.pastaOffer, 380, "Camión BAC 2", "Faltaba un pallet; el donante lo suma a la próxima");

  // 100 kg potato offer: direct to two soup kitchens, pickup today
  ids.potatoOffer = offer(-1, "17:00", { donorId: "DON-01", pickupPointId: "PR-02", productId: "ART-01", description: "Papa negra en bolsas de 25 kg", offeredQty: 100, unit: "kg", storage: "dry", pickup: { date: today, from: "09:00", to: "11:00" }, channel: "WhatsApp", reference: "Mensaje de R. Etchegaray", kind: "one_off" });
  accept(-1, "17:30", ids.potatoOffer, "direct", [{ organizationId: "ORG-001", qty: 55 }, { organizationId: "ORG-003", qty: 45 }], "Directo: los dos comedores están sobre la ruta de la sucursal Sur");

  // Apples from the fair: cross-dock, pickup today
  ids.appleOffer = offer(-1, "18:00", { donorId: "DON-09", pickupPointId: "PR-10", productId: "ART-03", description: "Manzana roja en cajones", offeredQty: 150, unit: "kg", storage: "dry", pickup: { date: today, from: "13:00", to: "14:00" }, channel: "WhatsApp", reference: "", kind: "one_off" });
  accept(-1, "18:10", ids.appleOffer, "cross_dock", [{ organizationId: "ORG-007", qty: 50 }, { organizationId: "ORG-014", qty: 50 }, { organizationId: "ORG-010", qty: 50 }]);

  // Recurring collection tomorrow
  ids.recurringOffer = offer(-1, "18:30", { donorId: "DON-01", pickupPointId: "PR-01", productId: "ART-04", description: "Banana madura, recolección habitual", offeredQty: 80, unit: "kg", storage: "dry", pickup: { date: relativeDate(today, 1), from: "08:00", to: "11:00" }, channel: "Acuerdo permanente", reference: "", kind: "recurring", recurrence: "Martes y viernes" });
  accept(-1, "18:40", ids.recurringOffer, "cross_dock", [{ organizationId: "ORG-002", qty: 40 }, { organizationId: "ORG-008", qty: 40 }]);

  // Orders with dispatch prepared for today
  ids.tierraFertilOrder = order(-1, "09:00", "ORG-009", "organization", "WhatsApp", [{ productId: "ART-08", qty: 50 }, { productId: "ART-11", qty: 20 }]);
  reserve(-1, "10:00", ids.tierraFertilOrder, 1, [{ lotId: ids.riceLot, qty: 50 }]);
  reserve(-1, "10:01", ids.tierraFertilOrder, 2, [{ lotId: ids.oilLot, qty: 20 }]);
  ids.tierraFertilDispatch = dispatch(0, "07:50", ids.tierraFertilOrder);

  ids.todayManosOrder = order(-1, "09:30", "ORG-007", "organization", "WhatsApp", [{ productId: "ART-15", qty: 40 }, { productId: "ART-05", qty: 30 }], "Lentejas para el guiso del jueves");
  reserve(-1, "10:10", ids.todayManosOrder, 1, [{ lotId: ids.lentilLot, qty: 40 }]);
  reserve(-1, "10:11", ids.todayManosOrder, 2, [{ lotId: ids.shortMilkLot, qty: 30 }]);
  ids.todayManosDispatch = dispatch(0, "07:55", ids.todayManosOrder);

  // ---- Today's and tomorrow's routes ----
  as("logistics");
  step(-1, "19:00", { type: "createRoute", date: today, vehicle: "Utilitario BAC 1", responsible: "Luciana Paz" });
  ids.todayRoute = last(s.routes);
  const pointOf = (pickupPointId: string) => DONORS.flatMap((d) => d.pickupPoints).find((p) => p.id === pickupPointId)!;
  const orgOf = (id: string) => ORGANIZATIONS.find((o) => o.id === id)!;
  const pickupStop = (offerId: string) => {
    const of = s.offers.find((o) => o.id === offerId)!;
    const p = pointOf(of.pickupPointId);
    const donor = DONORS.find((d) => d.id === of.donorId)!;
    return { kind: "pickup" as const, refId: of.id, name: `${donor.name} · ${p.name}`, address: p.address, lat: p.lat, lng: p.lng, window: { from: of.pickup.from, to: of.pickup.to } };
  };
  const deliveryStop = (dispatchId: string, from: string, to: string) => {
    const d = s.dispatches.find((x) => x.id === dispatchId)!;
    const o = orgOf(d.organizationId);
    return { kind: "delivery" as const, refId: d.id, name: o.name, address: `${o.address}, ${o.neighborhood}`, lat: o.lat, lng: o.lng, window: { from, to } };
  };
  step(-1, "19:05", { type: "addStop", routeId: ids.todayRoute, stop: pickupStop(ids.pastaOffer) });
  step(-1, "19:06", { type: "addStop", routeId: ids.todayRoute, stop: pickupStop(ids.potatoOffer) });
  step(-1, "19:07", { type: "addStop", routeId: ids.todayRoute, stop: deliveryStop(ids.todayManosDispatch, "11:30", "13:00") });
  step(-1, "19:08", { type: "addStop", routeId: ids.todayRoute, stop: deliveryStop(ids.tierraFertilDispatch, "12:00", "14:00") });
  step(-1, "19:09", { type: "addStop", routeId: ids.todayRoute, stop: pickupStop(ids.appleOffer) });
  step(0, "08:45", { type: "markStop", routeId: ids.todayRoute, stopId: s.routes[0].stops[0].id, status: "done" });

  step(-1, "19:20", { type: "createRoute", date: relativeDate(today, 1), vehicle: "Camión BAC 2", responsible: "Luciana Paz" });
  ids.tomorrowRoute = last(s.routes);
  step(-1, "19:21", { type: "addStop", routeId: ids.tomorrowRoute, stop: pickupStop(ids.recurringOffer) });

  // ---- Donor follow-up tasks ----
  as("org_support");
  step(-6, "17:30", { type: "addDonorTask", donorId: "DON-01", description: "Confirmar si la recolección habitual de panificados pasa a lunes, miércoles y viernes", date: relativeDate(today, 2) });
  step(-9, "12:00", { type: "addDonorTask", donorId: "DON-07", description: "Enviar informe de destino del pollo y agradecimiento", date: relativeDate(today, 1) });
  step(-17, "13:00", { type: "addDonorTask", donorId: "DON-04", description: "Pedir certificado de aptitud de la partida de leche", date: relativeDate(today, -15) });
  as("coordination");
  step(-15, "10:00", { type: "completeTask", donorId: "DON-04", taskId: s.donors.find((d) => d.id === "DON-04")!.tasks[0].id });

  // Recent update of an organization record
  as("org_support");
  step(-2, "12:30", { type: "updateOrganization", organizationId: "ORG-007", changes: { hours: "Lunes a viernes, 11.30 a 14 h; sábados, 11 a 13 h" } });

  as("coordination");
  return { state: s, ids };
}
