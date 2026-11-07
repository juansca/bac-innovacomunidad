"use client";
import Link from "next/link";
import { useState } from "react";
import { useAppState } from "@/state/provider";
import { confirmedByOrganization, organizationMovements } from "@/state/queries";
import { LINK_STATUS, formatQty } from "@/domain/labels";
import type { LinkStatus } from "@/domain/types";
import { Field, Input, PageHeader, Select, Table, Tag } from "@/components/ui";

const OPEN_STATUSES = ["pending", "reserved", "dispatched", "partial"];

export default function OrganizationsPage() {
  const { state: s } = useAppState();
  const [query, setQuery] = useState("");
  const [linkFilter, setLinkFilter] = useState<LinkStatus | "all">("all");

  const rows = s.organizations
    .filter((o) => linkFilter === "all" || o.linkStatus === linkFilter)
    .filter((o) => `${o.name} ${o.neighborhood} ${o.id}`.toLowerCase().includes(query.toLowerCase()))
    .map((o) => {
      const movements = organizationMovements(s, o.id);
      return {
        ...o,
        openLines: movements.filter((m) => m.orderStatus && OPEN_STATUSES.includes(m.orderStatus)).length,
        received: confirmedByOrganization(s, o.id, 30),
      };
    });

  return (
    <>
      <PageHeader title="Organizaciones" subtitle="Comedores, merenderos y centros con vínculo con el Banco. Abrí una ficha para ver qué pidió, qué se le asignó y qué confirmó." />
      <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_14rem]">
        <Field label="Buscar por nombre, barrio o identificador">{(id) => <Input id={id} type="search" value={query} onChange={(ev) => setQuery(ev.target.value)} placeholder="Ej.: Villa Siburu" />}</Field>
        <Field label="Estado del vínculo">
          {(id) => (
            <Select id={id} value={linkFilter} onChange={(ev) => setLinkFilter(ev.target.value as LinkStatus | "all")}>
              <option value="all">Todas</option>
              <option value="active">Activas</option>
              <option value="waiting">En espera</option>
              <option value="inactive">Baja</option>
            </Select>
          )}
        </Field>
      </div>
      <Table
        rows={rows}
        rowKey={(o) => o.id}
        empty="Ninguna organización coincide con la búsqueda"
        columns={[
          {
            key: "name",
            title: "Organización",
            isTitle: true,
            render: (o) => (
              <Link href={`/organizaciones/${o.id}`} className="font-semibold text-verde-900 hover:underline">
                {o.name}
              </Link>
            ),
          },
          { key: "id", title: "Identificador", render: (o) => <span className="tabular-nums">{o.id}</span> },
          { key: "type", title: "Tipo", render: (o) => o.type },
          { key: "neighborhood", title: "Barrio", render: (o) => o.neighborhood },
          { key: "link", title: "Vínculo", render: (o) => <Tag tone={LINK_STATUS[o.linkStatus].tone}>{LINK_STATUS[o.linkStatus].text}</Tag> },
          { key: "open", title: "Líneas abiertas", numeric: true, render: (o) => o.openLines || "—" },
          { key: "received", title: "Confirmado (30 días)", render: (o) => Object.entries(o.received).map(([u, n]) => formatQty(n, u)).join(" · ") || "—" },
        ]}
      />
    </>
  );
}
