"use client";
import Link from "next/link";
import { useAppState } from "@/state/provider";
import { formatDate, formatQty } from "@/domain/labels";
import { LinkButton, PageHeader, Table } from "@/components/ui";

export default function DonorsPage() {
  const { state: s } = useAppState();
  const rows = s.donors.map((d) => {
    const offers = s.offers.filter((o) => o.donorId === d.id);
    const accepted = offers.filter((o) => o.status === "accepted" || o.status === "closed");
    const perUnit: Record<string, number> = {};
    for (const o of accepted) perUnit[o.unit] = (perUnit[o.unit] ?? 0) + o.offeredQty;
    return { ...d, offers: offers.length, pendingTasks: d.tasks.filter((t) => t.status === "pending").length, perUnit, last: offers.sort((a, b) => (a.registeredAt < b.registeredAt ? 1 : -1))[0]?.registeredAt };
  });
  return (
    <>
      <PageHeader title="Oferentes" subtitle="Donantes de alimentos con sus contactos, puntos de retiro, aportes y tareas de seguimiento." back={{ href: "/ofertas", text: "Ofertas" }} actions={<LinkButton href="/ofertas">Ver ofertas</LinkButton>} />
      <Table
        rows={rows}
        rowKey={(d) => d.id}
        columns={[
          {
            key: "name",
            title: "Oferente",
            isTitle: true,
            render: (d) => (
              <Link href={`/oferentes/${d.id}`} className="font-semibold text-verde-900 hover:underline">
                {d.name}
              </Link>
            ),
          },
          { key: "type", title: "Tipo", render: (d) => d.type },
          { key: "points", title: "Puntos de retiro", render: (d) => d.pickupPoints.map((p) => p.neighborhood).join(", ") },
          { key: "offers", title: "Ofertas", numeric: true, render: (d) => d.offers },
          { key: "qty", title: "Aportes aceptados", render: (d) => Object.entries(d.perUnit).map(([u, n]) => formatQty(n, u)).join(" · ") || "—" },
          { key: "last", title: "Última oferta", render: (d) => (d.last ? formatDate(d.last) : "—") },
          { key: "tasks", title: "Tareas pendientes", numeric: true, render: (d) => d.pendingTasks || "—" },
        ]}
      />
    </>
  );
}
