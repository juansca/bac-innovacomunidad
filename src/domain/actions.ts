// Domain reducer: applies an action to the state, checks permissions and rules, and writes the history.
import { ACTION_DESCRIPTION, ROLE_NAME, can } from "./permissions";
import { lotStock, orderSummary, validateDispatch, validateReservation } from "./rules";
import {
  DomainError,
  type Allocation,
  type Flow,
  type Offer,
  type OrderLine,
  type Organization,
  type Role,
  type State,
  type Stop,
  type Storage,
  type Unit,
} from "./types";

export type Action =
  | {
      type: "registerOffer";
      data: {
        donorId: string;
        pickupPointId: string;
        productId: string;
        description: string;
        offeredQty: number;
        unit: Unit;
        storage: Storage;
        expiry?: string;
        pickup: { date: string; from: string; to: string };
        channel: string;
        reference: string;
        kind: "one_off" | "recurring";
        recurrence?: string;
      };
    }
  | { type: "decideOffer"; offerId: string; decision: "accept"; flow: Flow; allocations: Allocation[]; reason?: string }
  | { type: "decideOffer"; offerId: string; decision: "reject"; reason: string }
  | { type: "registerPickup"; offerId: string; pickedQty: number; responsible: string; vehicle?: string; note?: string; split?: Allocation[] }
  | { type: "registerReceipt"; pickupId: string; receivedQty: number; acceptedQty: number; rejectionReason?: string; locationId: string; expiry?: string; split?: Allocation[] }
  | { type: "createOrder"; organizationId: string; origin: "organization" | "bank"; channel: string; lines: Omit<OrderLine, "id">[]; notes: string }
  | { type: "reserve"; orderId: string; lineId: string; reservations: { lotId: string; qty: number }[] }
  | { type: "cancelReservation"; reservationId: string; reason: string }
  | { type: "dispatch"; orderId: string; reservationIds: string[]; responsible: string; vehicle?: string }
  | { type: "markDispatch"; dispatchId: string; status: "in_transit" }
  | { type: "confirmDelivery"; dispatchId: string; confirmedBy: string; lines: { productId: string; lotId?: string; confirmedQty: number; note?: string }[] }
  | { type: "cancelOrder"; orderId: string; reason: string }
  | { type: "changeDestination"; dispatchId: string; organizationId: string; reason: string }
  | { type: "registerReturn"; deliveryId: string; productId: string; qty: number; reason: string }
  | { type: "reviewReturn"; returnId: string; fitQty: number; note: string }
  | { type: "createRoute"; date: string; vehicle: string; responsible: string }
  | { type: "addStop"; routeId: string; stop: Omit<Stop, "id" | "order" | "status"> }
  | { type: "moveStop"; routeId: string; stopId: string; direction: "up" | "down" }
  | { type: "markStop"; routeId: string; stopId: string; status: Stop["status"] }
  | {
      type: "updateOrganization";
      organizationId: string;
      changes: Partial<Pick<Organization, "linkStatus" | "hours" | "notes" | "storage" | "contacts" | "address">>;
      reason?: string;
    }
  | { type: "addDonorTask"; donorId: string; description: string; date: string }
  | { type: "completeTask"; donorId: string; taskId: string }
  | { type: "switchRole"; role: Role };

export interface Meta {
  now: string; // local ISO datetime, e.g. 2026-11-16T10:00
}

export const FLOW_NAME: Record<Flow, string> = {
  warehouse: "con almacenamiento",
  cross_dock: "paso breve por el galpón",
  direct: "directo al comedor",
};

const ID_WIDTH: Record<string, number> = { OF: 4, RT: 4, RC: 4, L: 4, PED: 4, RS: 4, DS: 4, EN: 4, DV: 3, RU: 3, PA: 4, H: 5, T: 3 };

export function nextId(s: State, prefix: string): string {
  s.sequences[prefix] = (s.sequences[prefix] ?? 0) + 1;
  return `${prefix}-${String(s.sequences[prefix]).padStart(ID_WIDTH[prefix] ?? 4, "0")}`;
}

function find<T extends { id: string }>(xs: T[], id: string, label: string): T {
  const x = xs.find((i) => i.id === id);
  if (!x) throw new DomainError(`No existe ${label} ${id}`);
  return x;
}

function require(condition: unknown, message: string): asserts condition {
  if (!condition) throw new DomainError(message);
}

/** Splits `total` following the proportions of `base`, in integers; the last destination absorbs rounding. */
export function splitProportionally(total: number, base: Allocation[]): Allocation[] {
  const sum = base.reduce((s, a) => s + a.qty, 0);
  if (base.length === 0 || sum === 0) return [];
  let accumulated = 0;
  return base.map((a, i) => {
    const qty = i === base.length - 1 ? total - accumulated : Math.round((total * a.qty) / sum);
    accumulated += qty;
    return { organizationId: a.organizationId, qty };
  });
}

export function apply(state: State, action: Action, meta: Meta): State {
  if (!can(state.role, action.type)) {
    throw new DomainError(`El rol ${ROLE_NAME[state.role]} no tiene permiso para ${ACTION_DESCRIPTION[action.type] ?? action.type}`);
  }
  const s = structuredClone(state);
  const today = meta.now.slice(0, 10);
  const user = s.users[s.role];
  const log = (entity: string, entityId: string, detail: string, reason?: string) => {
    s.history.push({ id: nextId(s, "H"), date: meta.now, user, role: s.role, action: action.type, entity, entityId, detail, reason });
  };
  const orgName = (id: string) => find(s.organizations, id, "la organización").name;
  const productName = (id: string) => find(s.products, id, "el artículo").name;
  const qtyText = (productId: string, qty: number) => {
    const p = find(s.products, productId, "el artículo");
    return `${qty} ${UNIT_TEXT[p.unit]} de ${p.name}`;
  };

  switch (action.type) {
    case "switchRole": {
      s.role = action.role;
      return s;
    }

    case "registerOffer": {
      const d = action.data;
      require(d.offeredQty > 0, "La cantidad ofrecida debe ser mayor a cero");
      const donor = find(s.donors, d.donorId, "el oferente");
      find(donor.pickupPoints, d.pickupPointId, "el punto de retiro");
      find(s.products, d.productId, "el artículo");
      const offer: Offer = { ...d, id: nextId(s, "OF"), status: "registered", allocations: [], registeredAt: meta.now, registeredBy: user };
      s.offers.push(offer);
      log("offer", offer.id, `Oferta de ${donor.name}: ${d.offeredQty} ${UNIT_TEXT[d.unit]} de ${productName(d.productId)} por ${d.channel}`);
      return s;
    }

    case "decideOffer": {
      const offer = find(s.offers, action.offerId, "la oferta");
      require(offer.status === "registered", `La oferta ${offer.id} ya fue decidida`);
      if (action.decision === "reject") {
        require(action.reason.trim(), "El rechazo requiere un motivo");
        offer.status = "rejected";
        offer.decision = { date: meta.now, user, reason: action.reason };
        log("offer", offer.id, "Oferta rechazada", action.reason);
        return s;
      }
      const total = action.allocations.reduce((acc, a) => acc + a.qty, 0);
      if (action.flow !== "warehouse") {
        require(action.allocations.length > 0, "El recorrido directo o de paso breve necesita al menos una organización destino");
      }
      require(action.allocations.every((a) => a.qty > 0), "Cada asignación debe tener una cantidad mayor a cero");
      require(total <= offer.offeredQty, `Las asignaciones (${total}) superan la cantidad ofrecida (${offer.offeredQty})`);
      for (const a of action.allocations) {
        const org = find(s.organizations, a.organizationId, "la organización");
        require(org.linkStatus === "active", `${org.name} no está activa`);
      }
      offer.status = "accepted";
      offer.flow = action.flow;
      offer.allocations = action.allocations;
      offer.decision = { date: meta.now, user, reason: action.reason };
      const destinations = action.allocations.map((a) => `${orgName(a.organizationId)} (${a.qty})`).join(", ");
      log("offer", offer.id, `Oferta aceptada, recorrido ${FLOW_NAME[action.flow]}${destinations ? `; destino: ${destinations}` : ""}`, action.reason);
      return s;
    }

    case "registerPickup": {
      const offer = find(s.offers, action.offerId, "la oferta");
      require(offer.status === "accepted", `La oferta ${offer.id} no está aceptada`);
      require(s.pickups.every((p) => p.offerId !== offer.id), `La oferta ${offer.id} ya tiene un retiro registrado`);
      require(action.pickedQty > 0, "La cantidad retirada debe ser mayor a cero");
      const pickup = { id: nextId(s, "RT"), offerId: offer.id, date: today, pickedQty: action.pickedQty, responsible: action.responsible, vehicle: action.vehicle, note: action.note };
      s.pickups.push(pickup);
      const notPicked = offer.offeredQty - action.pickedQty;
      log("pickup", pickup.id, `Retiro de ${action.pickedQty} ${UNIT_TEXT[offer.unit]} (ofrecidos ${offer.offeredQty}${notPicked > 0 ? `, ${notPicked} no retirados` : ""}) por ${action.responsible}`);
      for (const route of s.routes) for (const st of route.stops) if (st.refId === offer.id) st.status = "done";
      if (offer.flow === "direct") {
        // Direct: food leaves the donor towards each destination without entering the warehouse.
        const split = action.split ?? splitProportionally(action.pickedQty, offer.allocations);
        require(split.reduce((acc, a) => acc + a.qty, 0) === action.pickedQty, "El reparto entre destinos debe sumar la cantidad retirada");
        for (const a of split) {
          if (a.qty <= 0) continue;
          find(s.organizations, a.organizationId, "la organización");
          const d = { id: nextId(s, "DS"), organizationId: a.organizationId, offerId: offer.id, flow: "direct" as const, date: today, lines: [{ productId: offer.productId, qty: a.qty }], responsible: action.responsible, vehicle: action.vehicle, status: "in_transit" as const, destinationChanges: [] };
          s.dispatches.push(d);
          log("dispatch", d.id, `Entrega directa en camino: ${a.qty} ${UNIT_TEXT[offer.unit]} de ${productName(offer.productId)} para ${orgName(a.organizationId)}`);
        }
      }
      return s;
    }

    case "registerReceipt": {
      const pickup = find(s.pickups, action.pickupId, "el retiro");
      const offer = find(s.offers, pickup.offerId, "la oferta");
      require(offer.flow !== "direct", "El recorrido directo no pasa por el depósito: la entrega se confirma en destino");
      require(s.receipts.every((r) => r.pickupId !== pickup.id), `El retiro ${pickup.id} ya fue recibido`);
      require(action.receivedQty > 0, "La cantidad recibida debe ser mayor a cero");
      require(action.acceptedQty >= 0 && action.acceptedQty <= action.receivedQty, "Lo aceptado no puede superar lo recibido");
      const rejected = action.receivedQty - action.acceptedQty;
      require(rejected === 0 || action.rejectionReason?.trim(), "El rechazo parcial requiere un motivo");
      const location = find(s.locations, action.locationId, "la ubicación");
      const isTransit = offer.flow === "cross_dock";
      require(!isTransit || location.type === "transit", "El paso breve se registra en la zona de tránsito");
      require(isTransit || location.type !== "transit", "La zona de tránsito no es una ubicación de guardado");
      const lot = {
        id: nextId(s, "L"),
        productId: offer.productId,
        offerId: offer.id,
        receiptId: "",
        donorId: offer.donorId,
        initialQty: action.acceptedQty,
        currentQty: action.acceptedQty,
        expiry: action.expiry ?? offer.expiry,
        locationId: action.locationId,
        storage: offer.storage,
        kind: isTransit ? ("transit" as const) : ("stock" as const),
        status: action.acceptedQty > 0 ? ("available" as const) : ("depleted" as const),
        receivedAt: today,
      };
      const receipt = { id: nextId(s, "RC"), pickupId: pickup.id, offerId: offer.id, date: today, receivedQty: action.receivedQty, acceptedQty: action.acceptedQty, rejectedQty: rejected, rejectionReason: action.rejectionReason, inspectedBy: user, lotId: lot.id };
      lot.receiptId = receipt.id;
      s.receipts.push(receipt);
      s.lots.push(lot);
      log("receipt", receipt.id, `Recepción de ${action.receivedQty} ${UNIT_TEXT[offer.unit]}: ${action.acceptedQty} aceptados${rejected ? `, ${rejected} rechazados` : ""}; lote ${lot.id} en ${location.name}${isTransit ? " (tránsito)" : ""}`, action.rejectionReason);
      if (isTransit) {
        // Cross-dock: the exit is linked to the entry and the transit lot leaves no balance.
        const split = action.split ?? splitProportionally(action.acceptedQty, offer.allocations);
        require(split.reduce((acc, a) => acc + a.qty, 0) === action.acceptedQty, "La salida del paso breve debe sumar la cantidad aceptada");
        for (const a of split) {
          if (a.qty <= 0) continue;
          find(s.organizations, a.organizationId, "la organización");
          const d = { id: nextId(s, "DS"), organizationId: a.organizationId, offerId: offer.id, flow: "cross_dock" as const, date: today, lines: [{ productId: offer.productId, qty: a.qty, lotId: lot.id }], responsible: user, status: "prepared" as const, destinationChanges: [] };
          s.dispatches.push(d);
          log("dispatch", d.id, `Salida de paso breve: ${a.qty} ${UNIT_TEXT[offer.unit]} de ${productName(offer.productId)} para ${orgName(a.organizationId)} (lote ${lot.id})`);
        }
        lot.currentQty = 0;
        lot.status = "depleted";
      } else {
        offer.status = "closed";
      }
      return s;
    }

    case "createOrder": {
      const org = find(s.organizations, action.organizationId, "la organización");
      require(org.linkStatus !== "inactive", `${org.name} está dada de baja; no puede recibir pedidos`);
      require(action.lines.length > 0, "El pedido necesita al menos una línea");
      require(action.lines.every((l) => l.qty > 0), "Cada línea debe tener una cantidad mayor a cero");
      const id = nextId(s, "PED");
      const lines = action.lines.map((l, i) => ({ ...l, id: `${id}-${i + 1}`, productId: find(s.products, l.productId, "el artículo").id }));
      s.orders.push({ id, organizationId: org.id, date: today, origin: action.origin, channel: action.channel, lines, notes: action.notes });
      const summary = lines.map((l) => `${l.qty} ${UNIT_TEXT[l.unit]} ${productName(l.productId)}`).join(", ");
      log("order", id, `${action.origin === "bank" ? "Asignación iniciada por el Banco" : "Pedido de la organización"} para ${org.name}: ${summary}`);
      return s;
    }

    case "reserve": {
      const order = find(s.orders, action.orderId, "el pedido");
      require(!order.cancellation, `El pedido ${order.id} está cancelado`);
      const line = find(order.lines, action.lineId, "la línea del pedido");
      const summary = orderSummary(order, s).lines.find((l) => l.id === line.id)!;
      const uncovered = line.qty - summary.reserved - summary.dispatched;
      const total = action.reservations.reduce((acc, r) => acc + r.qty, 0);
      require(total <= uncovered, `La línea pide ${line.qty}; ya hay ${summary.reserved + summary.dispatched} cubiertos y no se pueden reservar ${total} más`);
      for (const r of action.reservations) {
        const lot = find(s.lots, r.lotId, "el lote");
        require(lot.productId === line.productId, `El lote ${lot.id} no es de ${productName(line.productId)}`);
        const error = validateReservation(lot, r.qty, s.reservations, today);
        require(!error, error ?? "");
        const reservation = { id: nextId(s, "RS"), orderId: order.id, lineId: line.id, lotId: lot.id, qty: r.qty, status: "active" as const, createdAt: meta.now, createdBy: user };
        s.reservations.push(reservation);
        log("reservation", reservation.id, `Reserva de ${r.qty} ${UNIT_TEXT[line.unit]} del lote ${lot.id} para ${order.id} (${orgName(order.organizationId)}); quedan ${lotStock(lot, s.reservations).available} disponibles`);
      }
      return s;
    }

    case "cancelReservation": {
      const r = find(s.reservations, action.reservationId, "la reserva");
      require(r.status === "active", `La reserva ${r.id} no está activa`);
      require(action.reason.trim(), "La cancelación requiere un motivo");
      r.status = "cancelled";
      log("reservation", r.id, `Reserva cancelada: ${r.qty} del lote ${r.lotId} vuelven a estar disponibles`, action.reason);
      return s;
    }

    case "dispatch": {
      const order = find(s.orders, action.orderId, "el pedido");
      require(!order.cancellation, `El pedido ${order.id} está cancelado`);
      require(action.reservationIds.length > 0, "Elegí al menos una reserva para despachar");
      const lines = action.reservationIds.map((rid) => {
        const r = find(s.reservations, rid, "la reserva");
        require(r.orderId === order.id && r.status === "active", `La reserva ${r.id} no está activa para este pedido`);
        const lot = find(s.lots, r.lotId, "el lote");
        const error = validateDispatch(lot, r.qty);
        require(!error, error ?? "");
        lot.currentQty -= r.qty;
        if (lot.currentQty === 0) lot.status = "depleted";
        r.status = "dispatched";
        return { productId: lot.productId, qty: r.qty, lotId: lot.id, reservationId: r.id, orderLineId: r.lineId };
      });
      const d = { id: nextId(s, "DS"), organizationId: order.organizationId, orderId: order.id, flow: "warehouse" as const, date: today, lines, responsible: action.responsible, vehicle: action.vehicle, status: "prepared" as const, destinationChanges: [] };
      s.dispatches.push(d);
      log("dispatch", d.id, `Despacho preparado para ${orgName(order.organizationId)}: ${lines.map((l) => `${qtyText(l.productId, l.qty)} (lote ${l.lotId})`).join(", ")}`);
      return s;
    }

    case "markDispatch": {
      const d = find(s.dispatches, action.dispatchId, "el despacho");
      require(d.status === "prepared", `El despacho ${d.id} no está en preparación`);
      d.status = "in_transit";
      log("dispatch", d.id, `Despacho en camino a ${orgName(d.organizationId)}`);
      return s;
    }

    case "confirmDelivery": {
      const d = find(s.dispatches, action.dispatchId, "el despacho");
      require(d.status !== "delivered", `El despacho ${d.id} ya fue entregado`);
      require(action.confirmedBy.trim(), "Indicá quién confirma en la organización");
      const lines = d.lines.map((dl) => {
        const c = action.lines.find((l) => l.productId === dl.productId && (l.lotId === undefined || l.lotId === dl.lotId));
        require(c, `Falta la cantidad confirmada de ${productName(dl.productId)}`);
        require(c.confirmedQty >= 0 && c.confirmedQty <= dl.qty, `Lo confirmado de ${productName(dl.productId)} (${c.confirmedQty}) no puede superar lo despachado (${dl.qty})`);
        require(c.confirmedQty === dl.qty || c.note?.trim(), `Indicá el motivo de la diferencia en ${productName(dl.productId)}`);
        return { productId: dl.productId, lotId: dl.lotId, orderLineId: dl.orderLineId, dispatchedQty: dl.qty, confirmedQty: c.confirmedQty, note: c.note };
      });
      const delivery = { id: nextId(s, "EN"), dispatchId: d.id, organizationId: d.organizationId, date: today, lines, confirmedBy: action.confirmedBy, recordedBy: user };
      s.deliveries.push(delivery);
      d.status = "delivered";
      for (const route of s.routes) for (const st of route.stops) if (st.refId === d.id) st.status = "done";
      if (d.offerId) {
        const offer = find(s.offers, d.offerId, "la oferta");
        if (s.dispatches.filter((x) => x.offerId === offer.id).every((x) => x.status === "delivered")) offer.status = "closed";
      }
      const difference = lines.reduce((acc, l) => acc + (l.dispatchedQty - l.confirmedQty), 0);
      log(
        "delivery",
        delivery.id,
        `Entrega confirmada por ${action.confirmedBy} en ${orgName(d.organizationId)}: ${lines.map((l) => `${l.confirmedQty}/${l.dispatchedQty} ${productName(l.productId)}`).join(", ")}${difference ? ` (diferencia ${difference})` : ""}`,
        lines.map((l) => l.note).filter(Boolean).join("; ") || undefined,
      );
      return s;
    }

    case "cancelOrder": {
      const order = find(s.orders, action.orderId, "el pedido");
      require(!order.cancellation, `El pedido ${order.id} ya está cancelado`);
      require(action.reason.trim(), "La cancelación requiere un motivo");
      require(s.dispatches.every((d) => d.orderId !== order.id), "El pedido ya tiene despachos; cambiá el destino del despacho o registrá una devolución");
      order.cancellation = { date: meta.now, user, role: s.role, reason: action.reason };
      const released = s.reservations.filter((r) => r.orderId === order.id && r.status === "active");
      for (const r of released) r.status = "cancelled";
      log("order", order.id, `Pedido cancelado; ${released.length} reserva(s) liberada(s)`, action.reason);
      return s;
    }

    case "changeDestination": {
      const d = find(s.dispatches, action.dispatchId, "el despacho");
      require(d.status !== "delivered", `El despacho ${d.id} ya fue entregado`);
      require(action.reason.trim(), "El cambio de destino requiere un motivo");
      require(action.organizationId !== d.organizationId, "El destino elegido es el mismo");
      const target = find(s.organizations, action.organizationId, "la organización");
      require(target.linkStatus === "active", `${target.name} no está activa`);
      const from = d.organizationId;
      d.destinationChanges.push({ date: meta.now, user, role: s.role, reason: action.reason, fromOrganizationId: from });
      d.organizationId = target.id;
      for (const route of s.routes) for (const st of route.stops) if (st.refId === d.id) Object.assign(st, { name: target.name, address: `${target.address}, ${target.neighborhood}`, lat: target.lat, lng: target.lng });
      log("dispatch", d.id, `Cambio de destino: de ${orgName(from)} a ${target.name}`, action.reason);
      return s;
    }

    case "registerReturn": {
      const delivery = find(s.deliveries, action.deliveryId, "la entrega");
      const line = delivery.lines.find((l) => l.productId === action.productId);
      require(line, `La entrega ${delivery.id} no incluye ${productName(action.productId)}`);
      require(action.qty > 0 && action.qty <= line.confirmedQty, `La devolución (${action.qty}) no puede superar lo confirmado (${line.confirmedQty})`);
      require(action.reason.trim(), "La devolución requiere un motivo");
      const ret = { id: nextId(s, "DV"), deliveryId: delivery.id, organizationId: delivery.organizationId, productId: action.productId, lotId: line.lotId, qty: action.qty, reason: action.reason, date: today, recordedBy: user, status: "pending_review" as const };
      s.returns.push(ret);
      log("return", ret.id, `Devolución de ${qtyText(action.productId, action.qty)} desde ${orgName(delivery.organizationId)}; pendiente de revisión en depósito`, action.reason);
      return s;
    }

    case "reviewReturn": {
      const ret = find(s.returns, action.returnId, "la devolución");
      require(ret.status === "pending_review", `La devolución ${ret.id} ya fue revisada`);
      require(action.fitQty >= 0 && action.fitQty <= ret.qty, `Lo apto (${action.fitQty}) no puede superar lo devuelto (${ret.qty})`);
      const discarded = ret.qty - action.fitQty;
      if (action.fitQty > 0) {
        require(ret.lotId, "La devolución de una entrega directa no tiene lote de origen: solo puede descartarse o registrarse como nueva oferta");
        const lot = find(s.lots, ret.lotId, "el lote");
        lot.currentQty += action.fitQty;
        lot.status = "available";
      }
      ret.status = "reviewed";
      ret.review = { date: meta.now, user, fitQty: action.fitQty, discardedQty: discarded, note: action.note };
      log("return", ret.id, `Devolución revisada: ${qtyText(ret.productId, action.fitQty)} vuelven al lote ${ret.lotId ?? "—"}, ${discarded} descartados`, action.note || undefined);
      return s;
    }

    case "createRoute": {
      const route = { id: nextId(s, "RU"), date: action.date, vehicle: action.vehicle, responsible: action.responsible, stops: [] };
      s.routes.push(route);
      log("route", route.id, `Ruta del ${action.date} con ${action.vehicle}, responsable ${action.responsible}`);
      return s;
    }

    case "addStop": {
      const route = find(s.routes, action.routeId, "la ruta");
      require(route.stops.every((st) => st.refId !== action.stop.refId), "Esa operación ya está en la ruta");
      const stop = { ...action.stop, id: nextId(s, "PA"), order: route.stops.length + 1, status: "pending" as const };
      route.stops.push(stop);
      log("route", route.id, `Parada ${stop.order}: ${stop.kind === "pickup" ? "retiro en" : "entrega en"} ${stop.name}`);
      return s;
    }

    case "moveStop": {
      const route = find(s.routes, action.routeId, "la ruta");
      const i = route.stops.findIndex((st) => st.id === action.stopId);
      require(i >= 0, "No existe la parada");
      const j = action.direction === "up" ? i - 1 : i + 1;
      require(j >= 0 && j < route.stops.length, "La parada ya está en el extremo");
      [route.stops[i], route.stops[j]] = [route.stops[j], route.stops[i]];
      route.stops.forEach((st, k) => (st.order = k + 1));
      log("route", route.id, `Orden de paradas cambiado: ${route.stops.map((st) => st.name).join(" → ")}`);
      return s;
    }

    case "markStop": {
      const route = find(s.routes, action.routeId, "la ruta");
      const st = find(route.stops, action.stopId, "la parada");
      st.status = action.status;
      log("route", route.id, `Parada ${st.name} marcada como ${action.status === "done" ? "hecha" : "pendiente"}`);
      return s;
    }

    case "updateOrganization": {
      const org = find(s.organizations, action.organizationId, "la organización");
      if (action.changes.linkStatus && action.changes.linkStatus !== org.linkStatus) {
        require(action.reason?.trim(), "El cambio de estado del vínculo requiere un motivo");
      }
      const fields = Object.keys(action.changes);
      require(fields.length > 0, "No hay cambios para guardar");
      Object.assign(org, action.changes);
      const fieldLabel: Record<string, string> = { linkStatus: "estado del vínculo", hours: "horarios", notes: "notas", storage: "conservación", contacts: "referentes", address: "domicilio" };
      log("organization", org.id, `Ficha actualizada: ${fields.map((f) => fieldLabel[f] ?? f).join(", ")}${action.changes.linkStatus ? ` (vínculo: ${LINK_TEXT[action.changes.linkStatus]})` : ""}`, action.reason);
      return s;
    }

    case "addDonorTask": {
      const donor = find(s.donors, action.donorId, "el oferente");
      require(action.description.trim(), "La tarea necesita una descripción");
      const task = { id: nextId(s, "T"), date: action.date, description: action.description, status: "pending" as const, assignee: user };
      donor.tasks.push(task);
      log("donor", donor.id, `Tarea de seguimiento para el ${action.date}: ${action.description}`);
      return s;
    }

    case "completeTask": {
      const donor = find(s.donors, action.donorId, "el oferente");
      const task = find(donor.tasks, action.taskId, "la tarea");
      task.status = "done";
      log("donor", donor.id, `Tarea completada: ${task.description}`);
      return s;
    }
  }
}

const UNIT_TEXT: Record<Unit, string> = { kg: "kg", units: "unidades", liters: "litros" };
const LINK_TEXT = { active: "activa", waiting: "en espera", inactive: "baja" } as const;
