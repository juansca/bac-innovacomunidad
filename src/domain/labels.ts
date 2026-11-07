// Spanish labels and visual tones for domain states. The only place where enum values meet user-facing text.
import type { OrderStatus } from "./rules";
import type { Dispatch, Flow, LinkStatus, Offer, Return, Storage, Unit } from "./types";

export type Tone = "neutral" | "progress" | "ok" | "warning" | "error";

export const OFFER_STATUS: Record<Offer["status"], { text: string; tone: Tone }> = {
  registered: { text: "Por decidir", tone: "warning" },
  accepted: { text: "Aceptada", tone: "progress" },
  rejected: { text: "Rechazada", tone: "error" },
  closed: { text: "Cerrada", tone: "ok" },
};

export const FLOW: Record<Flow, { text: string; short: string; description: string }> = {
  warehouse: { text: "Con almacenamiento", short: "Almacenamiento", description: "Retiro, recepción, inspección, lote, reserva, despacho y entrega. Solo lo aceptado queda disponible." },
  cross_dock: { text: "Paso breve por el galpón", short: "Paso breve", description: "Ingreso y salida vinculados el mismo día. El tránsito se distingue del acopio: no queda saldo de depósito." },
  direct: { text: "Directo al comedor", short: "Directo", description: "Retiro en el punto oferente y confirmación en destino. El Banco coordina aunque el alimento no pase por el galpón." },
};

export const ORDER_STATUS: Record<OrderStatus, { text: string; tone: Tone }> = {
  pending: { text: "Pendiente", tone: "warning" },
  reserved: { text: "Reservado", tone: "progress" },
  dispatched: { text: "Despachado", tone: "progress" },
  partial: { text: "Entrega parcial", tone: "warning" },
  completed: { text: "Completado", tone: "ok" },
  cancelled: { text: "Cancelado", tone: "error" },
};

export const DISPATCH_STATUS: Record<Dispatch["status"], { text: string; tone: Tone }> = {
  prepared: { text: "Preparado", tone: "neutral" },
  in_transit: { text: "En camino", tone: "progress" },
  delivered: { text: "Entregado", tone: "ok" },
};

export const LINK_STATUS: Record<LinkStatus, { text: string; tone: Tone }> = {
  active: { text: "Activa", tone: "ok" },
  waiting: { text: "En espera", tone: "warning" },
  inactive: { text: "Baja", tone: "neutral" },
};

export const RETURN_STATUS: Record<Return["status"], { text: string; tone: Tone }> = {
  pending_review: { text: "Pendiente de revisión", tone: "warning" },
  reviewed: { text: "Revisada", tone: "ok" },
};

export const STORAGE: Record<Storage, string> = { dry: "Seco", cold: "Frío", frozen: "Congelado" };

export const UNIT: Record<Unit, string> = { kg: "kg", units: "unidades", liters: "litros" };

export const ORDER_ORIGIN = { organization: "Pedido de la organización", bank: "Asignación iniciada por el Banco" } as const;

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const WEEKDAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

export function formatDate(iso: string | undefined, withYear = false): string {
  if (!iso) return "—";
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return `${d} ${MONTHS[m - 1]}${withYear ? ` ${y}` : ""}`;
}

export function formatLongDate(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  const weekday = new Date(y, m - 1, d).getDay();
  return `${WEEKDAYS[weekday]} ${d} de ${MONTHS[m - 1]} de ${y}`;
}

export function formatDateTime(iso: string): string {
  return `${formatDate(iso)} · ${iso.slice(11, 16)} h`;
}

export function formatQty(value: number, unit?: Unit | string): string {
  const n = Number.isInteger(value) ? value.toLocaleString("es-AR") : value.toLocaleString("es-AR", { maximumFractionDigits: 1 });
  if (!unit) return n;
  if (unit === "units") return `${n} u.`;
  if (unit === "liters") return `${n} l`;
  return `${n} ${unit}`;
}

/** Sums quantities per unit and renders them as "1.080 kg · 760 l" (never mixes units into one number). */
export function formatByUnit<T>(items: T[], unitOf: (x: T) => string, qtyOf: (x: T) => number): string {
  const totals: Record<string, number> = {};
  for (const it of items) totals[unitOf(it)] = (totals[unitOf(it)] ?? 0) + qtyOf(it);
  const parts = Object.entries(totals)
    .filter(([, n]) => n !== 0)
    .map(([u, n]) => formatQty(n, u));
  return parts.length ? parts.join(" · ") : "—";
}

/** Text for the gap between expected and actual, in words and not only in color. */
export function differenceText(expected: number, actual: number, unit?: Unit | string): string {
  const d = expected - actual;
  if (d === 0) return "Sin diferencia";
  return d > 0 ? `Faltan ${formatQty(d, unit)}` : `Sobran ${formatQty(-d, unit)}`;
}

export function expiryTone(days: number | null): { text: string; tone: Tone } {
  if (days === null) return { text: "Sin vencimiento", tone: "neutral" };
  if (days < 0) return { text: `Vencido hace ${-days} d`, tone: "error" };
  if (days === 0) return { text: "Vence hoy", tone: "error" };
  if (days <= 7) return { text: `Vence en ${days} d`, tone: "warning" };
  return { text: `Vence en ${days} d`, tone: "ok" };
}
