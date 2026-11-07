"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { useAppState } from "@/state/provider";
import { historyFor, productName, quantityChain } from "@/state/queries";
import { FLOW, OFFER_STATUS, formatDate, formatQty } from "@/domain/labels";
import { can } from "@/domain/permissions";
import { relativeDate } from "@/data/seed";
import { Button, Card, Empty, Field, Input, LinkButton, Notice, PageHeader, Table, Tag } from "@/components/ui";
import { Timeline } from "@/components/Timeline";

export default function DonorPage() {
  const { id } = useParams<{ id: string }>();
  const { state: s, dispatch } = useAppState();
  const donor = s.donors.find((d) => d.id === id);
  const [description, setDescription] = useState("");
  const [date, setDate] = useState(relativeDate(s.today, 1));
  const [error, setError] = useState<string | null>(null);
  if (!donor) {
    return (
      <>
        <PageHeader title="Oferente no encontrado" back={{ href: "/oferentes", text: "Oferentes" }} />
        <Empty>No existe un oferente con identificador {id}.</Empty>
      </>
    );
  }
  const offers = [...s.offers].filter((o) => o.donorId === donor.id).sort((a, b) => (a.registeredAt < b.registeredAt ? 1 : -1));
  const tasks = [...donor.tasks].sort((a, b) => Number(a.status === "done") - Number(b.status === "done") || (a.date < b.date ? -1 : 1));

  const addTask = () => {
    const err = dispatch({ type: "addDonorTask", donorId: donor.id, description, date });
    setError(err);
    if (!err) setDescription("");
  };

  return (
    <>
      <PageHeader
        back={{ href: "/oferentes", text: "Oferentes" }}
        title={donor.name}
        subtitle={`${donor.id} · ${donor.type}`}
        actions={can(s.role, "registerOffer") ? <LinkButton variant="primary" href="/ofertas/nueva">Registrar oferta</LinkButton> : undefined}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Contactos">
          <ul className="flex flex-col gap-2">
            {donor.contacts.map((c) => (
              <li key={c.name} className="rounded-md border border-crema-200 px-3 py-2">
                <p className="font-semibold">{c.name}</p>
                <p className="text-sm text-tinta-500">
                  {c.role} · {c.phone}
                </p>
              </li>
            ))}
          </ul>
          {donor.notes && <p className="mt-3 text-sm text-tinta-700">{donor.notes}</p>}
        </Card>
        <Card title="Puntos de retiro">
          <ul className="flex flex-col gap-2">
            {donor.pickupPoints.map((p) => (
              <li key={p.id} className="rounded-md border border-crema-200 px-3 py-2">
                <p className="font-semibold">{p.name}</p>
                <p className="text-sm text-tinta-500">
                  {p.address}, {p.neighborhood} · {p.hours}
                </p>
                <Link href={`/mapa?punto=${p.id}`} className="text-sm font-semibold text-verde-900 underline">
                  Ver en el mapa
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="mt-4">
        <Card title="Aportes: ofertas registradas">
          <Table
            rows={offers}
            rowKey={(o) => o.id}
            empty="Este oferente todavía no registró ofertas"
            columns={[
              {
                key: "offer",
                title: "Oferta",
                isTitle: true,
                render: (o) => (
                  <Link href={`/ofertas/${o.id}`} className="font-semibold text-verde-900 hover:underline">
                    {o.id} · {formatQty(o.offeredQty, o.unit)} de {productName(s, o.productId)}
                  </Link>
                ),
              },
              { key: "date", title: "Registrada", render: (o) => formatDate(o.registeredAt) },
              { key: "flow", title: "Recorrido", render: (o) => (o.flow ? FLOW[o.flow].short : "—") },
              { key: "status", title: "Estado", render: (o) => <Tag tone={OFFER_STATUS[o.status].tone}>{OFFER_STATUS[o.status].text}</Tag> },
              {
                key: "chain",
                title: "Retirado / confirmado",
                numeric: true,
                render: (o) => {
                  const c = quantityChain(o, s);
                  return c.picked ? `${formatQty(c.picked, o.unit)} / ${c.confirmedDeliveries ? formatQty(c.confirmed, o.unit) : "—"}` : "—";
                },
              },
            ]}
          />
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title="Tareas de seguimiento">
          {tasks.length ? (
            <ul className="flex flex-col gap-2">
              {tasks.map((t) => (
                <li key={t.id} className="flex items-start justify-between gap-3 rounded-md border border-crema-200 px-3 py-2">
                  <div>
                    <p className={t.status === "done" ? "text-tinta-500 line-through" : "font-semibold"}>{t.description}</p>
                    <p className="text-sm text-tinta-500">
                      {formatDate(t.date)} · {t.assignee}
                    </p>
                  </div>
                  {t.status === "pending" ? (
                    can(s.role, "completeTask") && (
                      <Button small variant="secondary" onClick={() => setError(dispatch({ type: "completeTask", donorId: donor.id, taskId: t.id }))}>
                        Hecha
                      </Button>
                    )
                  ) : (
                    <Tag tone="ok">Hecha</Tag>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <Empty>Sin tareas de seguimiento</Empty>
          )}
          {can(s.role, "addDonorTask") && (
            <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_10rem_auto] sm:items-end">
              <Field label="Nueva tarea">{(fid) => <Input id={fid} value={description} onChange={(ev) => setDescription(ev.target.value)} placeholder="Ej.: Confirmar horario de retiro" />}</Field>
              <Field label="Fecha">{(fid) => <Input id={fid} type="date" value={date} onChange={(ev) => setDate(ev.target.value)} />}</Field>
              <Button variant="secondary" onClick={addTask}>
                Agregar
              </Button>
            </div>
          )}
          {error && (
            <div className="mt-3">
              <Notice tone="error">{error}</Notice>
            </div>
          )}
        </Card>
        <Card title="Historial">
          <Timeline entries={historyFor(s, [donor.id, ...offers.map((o) => o.id)])} limit={12} />
        </Card>
      </div>
    </>
  );
}
