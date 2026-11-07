"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useAppState } from "@/state/provider";
import { orderSummary, orgName, productName, productUnit } from "@/state/queries";
import type { OrderStatus } from "@/domain/rules";
import { ORDER_ORIGIN, ORDER_STATUS, formatDate, formatQty } from "@/domain/labels";
import { can } from "@/domain/permissions";
import { Field, LinkButton, PageHeader, Select, Table, Tag } from "@/components/ui";

const FILTERS: Record<string, { label: string; statuses: OrderStatus[] | null }> = {
  abiertos: { label: "Abiertos", statuses: ["pending", "reserved", "dispatched", "partial"] },
  pendientes: { label: "Pendientes de reserva", statuses: ["pending"] },
  "en-camino": { label: "En camino", statuses: ["dispatched"] },
  parciales: { label: "Con entrega parcial", statuses: ["partial"] },
  completados: { label: "Completados", statuses: ["completed"] },
  cancelados: { label: "Cancelados", statuses: ["cancelled"] },
  todos: { label: "Todos", statuses: null },
};

export default function OrdersPage() {
  const { state: s } = useAppState();
  const params = useSearchParams();
  const [filter, setFilter] = useState(params.get("filtro") && FILTERS[params.get("filtro")!] ? params.get("filtro")! : "abiertos");
  const [organizationId, setOrganizationId] = useState("todas");

  const rows = [...s.orders]
    .map((o) => ({ ...o, summary: orderSummary(o, s) }))
    .filter((o) => (FILTERS[filter].statuses?.includes(o.summary.status) ?? true) && (organizationId === "todas" || o.organizationId === organizationId))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.id < b.id ? 1 : -1));

  return (
    <>
      <PageHeader
        title="Pedidos y entregas"
        subtitle="El circuito puede empezar con un pedido del comedor o con una asignación iniciada por el Banco. Cada línea muestra lo pedido, lo despachado, lo confirmado y el saldo."
        actions={
          can(s.role, "createOrder") ? (
            <>
              <LinkButton href="/pedidos/nuevo?origen=banco">Asignación del Banco</LinkButton>
              <LinkButton variant="primary" href="/pedidos/nuevo">
                Registrar pedido
              </LinkButton>
            </>
          ) : undefined
        }
      />
      <div className="mb-4 grid gap-3 sm:grid-cols-2">
        <Field label="Estado">
          {(id) => (
            <Select id={id} value={filter} onChange={(ev) => setFilter(ev.target.value)}>
              {Object.entries(FILTERS).map(([k, f]) => (
                <option key={k} value={k}>
                  {f.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Organización">
          {(id) => (
            <Select id={id} value={organizationId} onChange={(ev) => setOrganizationId(ev.target.value)}>
              <option value="todas">Todas</option>
              {s.organizations.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      <Table
        rows={rows}
        rowKey={(o) => o.id}
        empty="No hay pedidos con ese filtro"
        columns={[
          {
            key: "id",
            title: "Pedido",
            isTitle: true,
            render: (o) => (
              <Link href={`/pedidos/${o.id}`} className="font-semibold text-verde-900 hover:underline">
                {o.id} · {orgName(s, o.organizationId)}
              </Link>
            ),
          },
          { key: "date", title: "Fecha", render: (o) => formatDate(o.date) },
          { key: "origin", title: "Origen", render: (o) => ORDER_ORIGIN[o.origin] },
          { key: "lines", title: "Líneas", render: (o) => o.lines.map((l) => `${formatQty(l.qty, l.unit)} ${productName(s, l.productId)}`).join(", ") },
          { key: "status", title: "Estado", render: (o) => <Tag tone={ORDER_STATUS[o.summary.status].tone}>{ORDER_STATUS[o.summary.status].text}</Tag> },
          {
            key: "balance",
            title: "Saldo pendiente",
            render: (o) =>
              o.summary.status === "cancelled" || o.summary.status === "completed"
                ? "—"
                : o.summary.lines
                    .filter((l) => l.balance > 0)
                    .map((l) => `${formatQty(l.balance, productUnit(s, l.productId))} ${productName(s, l.productId)}`)
                    .join(", "),
          },
        ]}
      />
    </>
  );
}
