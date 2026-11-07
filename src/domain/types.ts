// Domain types. No UI dependencies. User-facing strings stay in Spanish; identifiers are English.

export type Unit = "kg" | "units" | "liters";
export type Storage = "dry" | "cold" | "frozen";
/** The three pathways a donation can take (recorridos). */
export type Flow = "warehouse" | "cross_dock" | "direct";
export type Role = "coordination" | "warehouse" | "logistics" | "org_support";
export type LinkStatus = "active" | "waiting" | "inactive";

export interface Contact {
  name: string;
  role: string;
  phone: string;
}

export interface PickupPoint {
  id: string;
  name: string;
  address: string;
  neighborhood: string;
  lat: number;
  lng: number;
  hours: string;
}

export interface Task {
  id: string;
  date: string; // YYYY-MM-DD
  description: string;
  status: "pending" | "done";
  assignee: string;
}

export interface Donor {
  id: string;
  name: string;
  type: string;
  contacts: Contact[];
  pickupPoints: PickupPoint[];
  notes: string;
  tasks: Task[];
}

export interface Organization {
  id: string;
  name: string;
  type: string;
  contacts: Contact[];
  address: string;
  neighborhood: string;
  lat: number;
  lng: number;
  hours: string;
  linkStatus: LinkStatus;
  storage: { fridge: boolean; freezer: boolean; dryNotes: string };
  notes: string;
}

export interface Product {
  id: string;
  name: string;
  category: string;
  unit: Unit;
  storage: Storage;
}

export interface Location {
  id: string;
  name: string;
  type: Storage | "transit";
}

export interface Allocation {
  organizationId: string;
  qty: number;
}

export interface Offer {
  id: string;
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
  status: "registered" | "accepted" | "rejected" | "closed";
  flow?: Flow;
  allocations: Allocation[];
  decision?: { date: string; user: string; reason?: string };
  registeredAt: string;
  registeredBy: string;
}

export interface Pickup {
  id: string;
  offerId: string;
  date: string;
  pickedQty: number;
  responsible: string;
  vehicle?: string;
  note?: string;
}

export interface Receipt {
  id: string;
  pickupId: string;
  offerId: string;
  date: string;
  receivedQty: number;
  acceptedQty: number;
  rejectedQty: number;
  rejectionReason?: string;
  inspectedBy: string;
  lotId: string;
}

export interface Lot {
  id: string;
  productId: string;
  offerId: string;
  receiptId: string;
  donorId: string;
  initialQty: number;
  currentQty: number;
  expiry?: string;
  locationId: string;
  storage: Storage;
  /** `transit` lots belong to a cross-dock pass and never count as stock. */
  kind: "stock" | "transit";
  status: "available" | "depleted" | "discarded";
  receivedAt: string;
}

export interface OrderLine {
  id: string;
  productId: string;
  qty: number;
  unit: Unit;
}

export interface Reason {
  date: string;
  user: string;
  role: Role;
  reason: string;
}

export interface Order {
  id: string;
  organizationId: string;
  date: string;
  origin: "organization" | "bank";
  channel: string;
  lines: OrderLine[];
  notes: string;
  cancellation?: Reason;
}

export interface Reservation {
  id: string;
  orderId: string;
  lineId: string;
  lotId: string;
  qty: number;
  status: "active" | "dispatched" | "cancelled";
  createdAt: string;
  createdBy: string;
}

export interface DispatchLine {
  productId: string;
  qty: number;
  lotId?: string;
  reservationId?: string;
  orderLineId?: string;
}

export interface Dispatch {
  id: string;
  organizationId: string;
  orderId?: string;
  offerId?: string; // direct and cross-dock flows
  flow: Flow;
  date: string;
  lines: DispatchLine[];
  responsible: string;
  vehicle?: string;
  status: "prepared" | "in_transit" | "delivered";
  destinationChanges: (Reason & { fromOrganizationId: string })[];
}

export interface DeliveryLine {
  productId: string;
  lotId?: string;
  orderLineId?: string;
  dispatchedQty: number;
  confirmedQty: number;
  note?: string;
}

export interface Delivery {
  id: string;
  dispatchId: string;
  organizationId: string;
  date: string;
  lines: DeliveryLine[];
  confirmedBy: string; // organization contact who confirmed
  recordedBy: string;
}

export interface Return {
  id: string;
  deliveryId: string;
  organizationId: string;
  productId: string;
  lotId?: string;
  qty: number;
  reason: string;
  date: string;
  recordedBy: string;
  status: "pending_review" | "reviewed";
  review?: {
    date: string;
    user: string;
    fitQty: number;
    discardedQty: number;
    note: string;
  };
}

export interface Stop {
  id: string;
  order: number;
  kind: "pickup" | "delivery";
  refId: string; // offerId or dispatchId
  name: string;
  address: string;
  lat: number;
  lng: number;
  window: { from: string; to: string };
  status: "pending" | "done";
}

export interface Route {
  id: string;
  date: string;
  vehicle: string;
  responsible: string;
  stops: Stop[];
}

export interface HistoryEntry {
  id: string;
  date: string; // ISO datetime
  user: string;
  role: Role;
  action: string;
  entity: string;
  entityId: string;
  detail: string;
  reason?: string;
}

export interface State {
  version: number;
  today: string;
  role: Role;
  users: Record<Role, string>;
  sequences: Record<string, number>;
  donors: Donor[];
  organizations: Organization[];
  products: Product[];
  locations: Location[];
  offers: Offer[];
  pickups: Pickup[];
  receipts: Receipt[];
  lots: Lot[];
  orders: Order[];
  reservations: Reservation[];
  dispatches: Dispatch[];
  deliveries: Delivery[];
  returns: Return[];
  routes: Route[];
  history: HistoryEntry[];
}

export const STATE_VERSION = 2;

export function emptyState(today: string): State {
  return {
    version: STATE_VERSION,
    today,
    role: "coordination",
    users: {
      coordination: "Valeria Montes",
      warehouse: "Daniel Ferreyra",
      logistics: "Luciana Paz",
      org_support: "Mauro Ríos",
    },
    sequences: {},
    donors: [],
    organizations: [],
    products: [],
    locations: [],
    offers: [],
    pickups: [],
    receipts: [],
    lots: [],
    orders: [],
    reservations: [],
    dispatches: [],
    deliveries: [],
    returns: [],
    routes: [],
    history: [],
  };
}

export class DomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DomainError";
  }
}
