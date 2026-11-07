// Permissions per role. Deny by default: an action is allowed only if listed here.
import type { Role } from "./types";

export const ROLE_NAME: Record<Role, string> = {
  coordination: "Coordinación",
  warehouse: "Depósito",
  logistics: "Logística",
  org_support: "Atención a organizaciones",
};

export const ROLES: Role[] = ["coordination", "warehouse", "logistics", "org_support"];

const PERMISSIONS: Record<Exclude<Role, "coordination">, readonly string[]> = {
  warehouse: ["registerReceipt", "reserve", "cancelReservation", "dispatch", "markDispatch", "reviewReturn", "completeTask"],
  logistics: ["registerPickup", "markDispatch", "confirmDelivery", "createRoute", "addStop", "moveStop", "markStop", "completeTask"],
  org_support: ["createOrder", "confirmDelivery", "registerReturn", "updateOrganization", "addDonorTask", "completeTask"],
};

export function can(role: Role, action: string): boolean {
  if (action === "switchRole") return true;
  if (role === "coordination") return true;
  return PERMISSIONS[role].includes(action);
}

export type Section = "history" | "import" | "export";

/** UI sections visible per role. */
export function canView(role: Role, section: Section): boolean {
  if (role === "coordination") return true;
  if (section === "export") return role === "warehouse";
  return false;
}

export const ACTION_DESCRIPTION: Record<string, string> = {
  registerOffer: "registrar una oferta",
  decideOffer: "aceptar o rechazar una oferta",
  registerPickup: "registrar un retiro",
  registerReceipt: "registrar una recepción",
  createOrder: "crear un pedido",
  reserve: "reservar stock",
  cancelReservation: "cancelar una reserva",
  dispatch: "preparar un despacho",
  markDispatch: "marcar un despacho en camino",
  confirmDelivery: "confirmar una entrega",
  cancelOrder: "cancelar un pedido",
  changeDestination: "cambiar el destino de un despacho",
  registerReturn: "registrar una devolución",
  reviewReturn: "revisar una devolución",
  createRoute: "crear una ruta",
  addStop: "agregar una parada",
  moveStop: "reordenar paradas",
  markStop: "marcar una parada",
  updateOrganization: "actualizar la ficha de una organización",
  addDonorTask: "agregar una tarea de seguimiento",
  completeTask: "completar una tarea",
};
