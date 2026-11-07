"use client";
import { useState } from "react";
import { useAppState } from "@/state/provider";
import { formatDateTime } from "@/domain/labels";
import { ACTION_DESCRIPTION, ROLE_NAME, canView } from "@/domain/permissions";
import { Field, Input, Notice, PageHeader, Select, Table, Tag } from "@/components/ui";

const ENTITY_NAME: Record<string, string> = {
  offer: "Oferta",
  pickup: "Retiro",
  receipt: "Recepción",
  lot: "Lote",
  order: "Pedido",
  reservation: "Reserva",
  dispatch: "Despacho",
  delivery: "Entrega",
  return: "Devolución",
  route: "Ruta",
  organization: "Organización",
  donor: "Oferente",
};

export default function HistoryPage() {
  const { state: s } = useAppState();
  const [entity, setEntity] = useState("todas");
  const [user, setUser] = useState("todos");
  const [query, setQuery] = useState("");

  if (!canView(s.role, "history")) {
    return (
      <>
        <PageHeader title="Historial de cambios" />
        <Notice tone="warning">El historial completo lo consulta Coordinación. Cambiá el rol en el selector de arriba.</Notice>
      </>
    );
  }

  const rows = [...s.history]
    .filter((h) => (entity === "todas" || h.entity === entity) && (user === "todos" || h.user === user) && `${h.detail} ${h.reason ?? ""} ${h.entityId}`.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => (a.date < b.date ? 1 : -1));

  return (
    <>
      <PageHeader title="Historial de cambios" subtitle="Quién hizo qué, cuándo y por qué. Cada acción del sistema deja una entrada; las cancelaciones, cambios de destino, rechazos y devoluciones llevan motivo." />
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Field label="Buscar">{(id) => <Input id={id} type="search" value={query} onChange={(ev) => setQuery(ev.target.value)} placeholder="Texto, identificador o motivo" />}</Field>
        <Field label="Entidad">
          {(id) => (
            <Select id={id} value={entity} onChange={(ev) => setEntity(ev.target.value)}>
              <option value="todas">Todas</option>
              {Object.entries(ENTITY_NAME).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Usuario">
          {(id) => (
            <Select id={id} value={user} onChange={(ev) => setUser(ev.target.value)}>
              <option value="todos">Todos</option>
              {Object.values(s.users).map((u) => (
                <option key={u}>{u}</option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      <p className="mb-2 text-sm text-tinta-500">{rows.length} entradas</p>
      <Table
        rows={rows}
        rowKey={(h) => h.id}
        empty="No hay entradas con ese filtro"
        columns={[
          { key: "date", title: "Fecha y hora", render: (h) => <span className="whitespace-nowrap tabular-nums">{formatDateTime(h.date)}</span> },
          { key: "user", title: "Usuario", render: (h) => `${h.user} · ${ROLE_NAME[h.role]}` },
          { key: "action", title: "Acción", render: (h) => <Tag>{ACTION_DESCRIPTION[h.action] ?? h.action}</Tag> },
          { key: "entity", title: "Entidad", render: (h) => `${ENTITY_NAME[h.entity] ?? h.entity} ${h.entityId}` },
          {
            key: "detail",
            title: "Detalle",
            isTitle: true,
            render: (h) => (
              <span>
                {h.detail}
                {h.reason && <span className="block text-sm italic text-tinta-700">Motivo: {h.reason}</span>}
              </span>
            ),
          },
        ]}
      />
    </>
  );
}
