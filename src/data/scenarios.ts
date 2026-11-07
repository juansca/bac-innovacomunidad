// Preloaded scenarios: seed + role + destination screen. Opened by URL at /demo/[id].
import type { Role, State } from "@/domain/types";
import { buildSeed } from "./seed";

export interface Scenario {
  id: string;
  title: string;
  role?: Role;
  destination: (ids: Record<string, string>) => string;
}

// Seed identifiers do not depend on the date; computed once.
export const SEED_IDS = buildSeed("2026-11-16").ids;

export const SCENARIOS: Scenario[] = [
  { id: "ficha-comedor", title: "¿Qué recibió este comedor?", role: "org_support", destination: () => "/organizaciones/ORG-007" },
  { id: "oferta-100kg", title: "Una oferta, dos comedores", role: "logistics", destination: (ids) => `/ofertas/${ids.potatoOffer}` },
  { id: "nueva-oferta", title: "Registrar una oferta", role: "coordination", destination: () => "/ofertas/nueva" },
  { id: "decision-oferta", title: "Decidir una oferta", role: "coordination", destination: (ids) => `/ofertas/${ids.undecidedOffer}` },
  // Multi-role flows open as Coordinación, which can perform every step.
  { id: "paso-breve", title: "Paso breve por el galpón", role: "coordination", destination: (ids) => `/ofertas/${ids.appleOffer}` },
  { id: "recepcion", title: "Recepción con diferencias", role: "warehouse", destination: (ids) => `/deposito/recepcion/${ids.pastaPickup}` },
  { id: "reserva-fefo", title: "Reservar con sugerencia FEFO", role: "warehouse", destination: (ids) => `/pedidos/${ids.pendingOrder}` },
  { id: "entrega-parcial", title: "Pedido con entrega parcial", role: "coordination", destination: (ids) => `/pedidos/${ids.partialOrder}` },
  { id: "despacho-hoy", title: "Despachar y confirmar una entrega", role: "logistics", destination: (ids) => `/pedidos/${ids.todayManosOrder}` },
  { id: "cambio-destino", title: "Cambiar el destino de un despacho", role: "coordination", destination: (ids) => `/pedidos/${ids.tierraFertilOrder}` },
  { id: "cancelacion", title: "Cancelar un pedido", role: "coordination", destination: (ids) => `/pedidos/${ids.reservedOrder}` },
  { id: "devolucion-revision", title: "Devolución pendiente de revisión", role: "warehouse", destination: () => "/deposito/devoluciones" },
  { id: "lote-por-vencer", title: "Lotes por vencer", role: "coordination", destination: () => "/deposito?vista=por-vencer" },
  { id: "lote-trazabilidad", title: "Trazabilidad de un lote", role: "warehouse", destination: (ids) => `/deposito/lotes/${ids.flourLot}` },
  { id: "nuevo-pedido", title: "Registrar un pedido del comedor", role: "org_support", destination: () => "/pedidos/nuevo" },
  { id: "asignacion-banco", title: "Asignación iniciada por el Banco", role: "coordination", destination: () => "/pedidos/nuevo?origen=banco" },
  { id: "agenda-dia", title: "Agenda logística del día", role: "logistics", destination: () => "/agenda" },
  { id: "mapa", title: "Mapa de organizaciones y puntos de retiro", role: "coordination", destination: () => "/mapa" },
  { id: "tablero", title: "Tablero de gestión", role: "coordination", destination: () => "/tablero" },
  { id: "ficha-oferente", title: "Ficha del oferente", role: "org_support", destination: () => "/oferentes/DON-01" },
  { id: "roles", title: "Roles por función", role: "warehouse", destination: () => "/deposito" },
  { id: "historial", title: "Historial de cambios", role: "coordination", destination: () => "/historial" },
  { id: "importacion", title: "Importación de ensayo desde planillas", role: "coordination", destination: () => "/importacion" },
];

export function findScenario(id: string): Scenario | undefined {
  return SCENARIOS.find((sc) => sc.id === id);
}

/** Builds the state of a scenario for the given date. Replaces the whole demo. */
export function buildScenario(scenario: Scenario, today: string): { state: State; destination: string } {
  const { state, ids } = buildSeed(today);
  return { state: { ...state, role: scenario.role ?? "coordination" }, destination: scenario.destination(ids) };
}
