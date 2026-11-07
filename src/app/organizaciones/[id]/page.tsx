"use client";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useAppState } from "@/state/provider";
import { confirmedByOrganization, historyFor, orderRelatedIds, organizationMovements, productName, productUnit, type Movement } from "@/state/queries";
import { DISPATCH_STATUS, LINK_STATUS, ORDER_STATUS, differenceText, formatDate, formatQty } from "@/domain/labels";
import { can } from "@/domain/permissions";
import type { LinkStatus, Organization } from "@/domain/types";
import { Button, Card, Empty, Field, Input, LinkButton, Modal, Notice, PageHeader, Select, Stat, SummaryList, Table, Tabs, Tag, Textarea } from "@/components/ui";
import { Timeline } from "@/components/Timeline";

const TABS = [
  { id: "resumen", title: "Resumen" },
  { id: "entregas", title: "Pedidos y entregas" },
  { id: "datos", title: "Datos de la ficha" },
  { id: "historial", title: "Historial" },
];

const OPEN_STATUSES = ["pending", "reserved", "dispatched", "partial"];

export default function OrganizationPage() {
  const { id } = useParams<{ id: string }>();
  const { state: s, dispatch } = useAppState();
  const router = useRouter();
  const params = useSearchParams();
  const tab = params.get("pestana") ?? "resumen";
  const [editing, setEditing] = useState(false);

  const org = s.organizations.find((o) => o.id === id);
  if (!org) {
    return (
      <>
        <PageHeader title="Organización no encontrada" back={{ href: "/organizaciones", text: "Organizaciones" }} />
        <Empty>No existe una organización con identificador {id}.</Empty>
      </>
    );
  }

  const movements = organizationMovements(s, org.id);
  const received30 = confirmedByOrganization(s, org.id, 30);
  const orders = s.orders.filter((o) => o.organizationId === org.id);
  const open = movements.filter((m) => m.orderStatus && OPEN_STATUSES.includes(m.orderStatus));
  const withBalance = open.filter((m) => (m.balance ?? 0) > 0);
  const lastDelivery = s.deliveries.filter((d) => d.organizationId === org.id).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  const history = historyFor(s, [
    org.id,
    ...orders.flatMap((o) => orderRelatedIds(s, o)),
    ...s.dispatches.filter((d) => d.organizationId === org.id).map((d) => d.id),
    ...s.deliveries.filter((d) => d.organizationId === org.id).map((d) => d.id),
  ]);
  const changeTab = (t: string) => router.replace(`/organizaciones/${org.id}?pestana=${t}`, { scroll: false });

  return (
    <>
      <PageHeader
        back={{ href: "/organizaciones", text: "Organizaciones" }}
        title={org.name}
        tag={<Tag tone={LINK_STATUS[org.linkStatus].tone}>{LINK_STATUS[org.linkStatus].text}</Tag>}
        subtitle={`${org.id} · ${org.type} · ${org.neighborhood} · ${org.contacts[0]?.name ?? "Sin referente"} ${org.contacts[0]?.phone ?? ""}`}
        actions={
          <>
            {can(s.role, "createOrder") && org.linkStatus !== "inactive" && (
              <LinkButton variant="primary" href={`/pedidos/nuevo?organizacion=${org.id}`}>
                Nuevo pedido
              </LinkButton>
            )}
            {can(s.role, "updateOrganization") && (
              <Button variant="secondary" onClick={() => setEditing(true)}>
                Editar ficha
              </Button>
            )}
          </>
        }
      />

      <Tabs tabs={TABS.map((t) => (t.id === "entregas" ? { ...t, count: movements.length } : t))} active={tab} onChange={changeTab} />

      {tab === "resumen" && (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat title="Líneas abiertas" value={open.length} detail={withBalance.length ? `${withBalance.length} con saldo pendiente` : "sin saldo pendiente"} tone={withBalance.length ? "warning" : undefined} />
            <Stat title="Confirmado en 30 días" value={Object.entries(received30).map(([u, n]) => formatQty(n, u)).join(" · ") || "—"} />
            <Stat title="Última entrega" value={lastDelivery ? formatDate(lastDelivery.date) : "—"} detail={lastDelivery ? `confirmó ${lastDelivery.confirmedBy}` : undefined} />
            <Stat title="Conservación" value={[org.storage.fridge && "Heladera", org.storage.freezer && "Freezer", "Seco"].filter(Boolean).join(" · ")} detail={org.storage.dryNotes || undefined} />
          </div>
          <Card
            title="¿Qué recibió este comedor?"
            actions={
              <Button small variant="text" onClick={() => changeTab("entregas")}>
                Ver todo
              </Button>
            }
          >
            <p className="mb-3 text-sm text-tinta-500">Qué pidió, qué se le asignó, de qué lote provino y cuánto confirmó haber recibido. Últimos movimientos.</p>
            <MovementsTable movements={movements.slice(0, 6)} />
          </Card>
          {org.notes && (
            <Notice tone="neutral" title="Notas operativas">
              {org.notes}
            </Notice>
          )}
        </div>
      )}

      {tab === "entregas" && (
        <Card title="Pedidos, asignaciones y entregas">
          <MovementsTable movements={movements} />
        </Card>
      )}

      {tab === "datos" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Identificación">
            <SummaryList
              items={[
                { term: "Identificador", value: org.id },
                { term: "Nombre", value: org.name },
                { term: "Tipo de organización", value: org.type },
                { term: "Estado del vínculo", value: <Tag tone={LINK_STATUS[org.linkStatus].tone}>{LINK_STATUS[org.linkStatus].text}</Tag> },
              ]}
            />
          </Card>
          <Card title="Referentes">
            <ul className="flex flex-col gap-2">
              {org.contacts.map((c) => (
                <li key={c.name} className="rounded-md border border-crema-200 px-3 py-2">
                  <p className="font-semibold">{c.name}</p>
                  <p className="text-sm text-tinta-500">
                    {c.role} · {c.phone}
                  </p>
                </li>
              ))}
            </ul>
          </Card>
          <Card title="Domicilio y ubicación">
            <SummaryList
              items={[
                { term: "Domicilio", value: org.address },
                { term: "Barrio", value: org.neighborhood },
                { term: "Coordenadas", value: `${org.lat.toFixed(4)}, ${org.lng.toFixed(4)}` },
                { term: "Horarios de recepción", value: org.hours },
              ]}
            />
            <Link href={`/mapa?organizacion=${org.id}`} className="mt-3 inline-block font-semibold text-verde-900 underline">
              Ver en el mapa
            </Link>
          </Card>
          <Card title="Capacidad de conservación">
            <SummaryList
              items={[
                { term: "Heladera", value: org.storage.fridge ? "Sí" : "No" },
                { term: "Freezer", value: org.storage.freezer ? "Sí" : "No" },
                { term: "Secos", value: org.storage.dryNotes || "Sin observaciones" },
                { term: "Notas", value: org.notes || "—" },
              ]}
            />
          </Card>
          <Notice tone="neutral" title="Qué no incluye esta ficha en el núcleo">
            Servicios y población atendida, infraestructura, agua, higiene e inocuidad, visitas, fotos y documentación de campo corresponden a la ampliación 1 (visitas y relevamientos) y se cotizan por separado. Ver{" "}
            <Link href="/proximas-etapas" className="underline">
              Próximas etapas
            </Link>
            .
          </Notice>
        </div>
      )}

      {tab === "historial" && (
        <Card title="Historial de cambios y movimientos">
          <Timeline entries={history} />
        </Card>
      )}

      {editing && <EditDialog org={org} onClose={() => setEditing(false)} dispatch={dispatch} />}
    </>
  );
}

function MovementsTable({ movements }: { movements: Movement[] }) {
  const { state: s } = useAppState();
  return (
    <Table
      rows={movements}
      rowKey={(m) => m.key}
      empty="Todavía no hay pedidos ni entregas para esta organización"
      highlight={(m) => (m.balance ?? 0) > 0 && m.orderStatus === "partial"}
      columns={[
        { key: "date", title: "Fecha", render: (m) => formatDate(m.date) },
        {
          key: "origin",
          title: "Origen",
          isTitle: true,
          render: (m) => (
            <Link href={m.origin.href} className="font-semibold text-verde-900 hover:underline">
              {m.origin.text}
            </Link>
          ),
        },
        { key: "product", title: "Artículo", render: (m) => productName(s, m.productId) },
        { key: "requested", title: "Pidió", numeric: true, render: (m) => (m.requested !== undefined ? formatQty(m.requested, productUnit(s, m.productId)) : <span className="text-tinta-500">Asignación del Banco</span>) },
        { key: "assigned", title: "Asignado / despachado", numeric: true, render: (m) => (m.assigned ? formatQty(m.assigned, productUnit(s, m.productId)) : "—") },
        {
          key: "lot",
          title: "Lote de origen",
          render: (m) =>
            m.lots.length ? (
              m.lots.map((l) => (
                <Link key={l} href={`/deposito/lotes/${l}`} className="mr-1 text-verde-900 underline">
                  {l}
                </Link>
              ))
            ) : m.flow === "direct" ? (
              <span className="text-tinta-500">Directo, sin lote</span>
            ) : (
              "—"
            ),
        },
        {
          key: "confirmed",
          title: "Confirmó recibir",
          numeric: true,
          render: (m) =>
            m.confirmed !== undefined ? (
              <span>
                {formatQty(m.confirmed, productUnit(s, m.productId))}
                {m.assigned !== m.confirmed && <span className="block text-sm text-ambar-700">{differenceText(m.assigned, m.confirmed, productUnit(s, m.productId))}</span>}
                {m.note && <span className="block text-sm text-tinta-500">{m.note}</span>}
              </span>
            ) : m.dispatchStatus ? (
              <span className="text-tinta-500">Pendiente</span>
            ) : (
              "—"
            ),
        },
        {
          key: "status",
          title: "Estado",
          render: (m) =>
            m.orderStatus ? (
              <span>
                <Tag tone={ORDER_STATUS[m.orderStatus].tone}>{ORDER_STATUS[m.orderStatus].text}</Tag>
                {(m.balance ?? 0) > 0 && m.orderStatus !== "cancelled" && <span className="block text-sm text-tinta-700">Saldo {formatQty(m.balance!, productUnit(s, m.productId))}</span>}
              </span>
            ) : m.dispatchStatus ? (
              <Tag tone={DISPATCH_STATUS[m.dispatchStatus].tone}>{DISPATCH_STATUS[m.dispatchStatus].text}</Tag>
            ) : (
              "—"
            ),
        },
      ]}
    />
  );
}

function EditDialog({ org, onClose, dispatch }: { org: Organization; onClose: () => void; dispatch: ReturnType<typeof useAppState>["dispatch"] }) {
  const [linkStatus, setLinkStatus] = useState<LinkStatus>(org.linkStatus);
  const [hours, setHours] = useState(org.hours);
  const [address, setAddress] = useState(org.address);
  const [fridge, setFridge] = useState(org.storage.fridge);
  const [freezer, setFreezer] = useState(org.storage.freezer);
  const [notes, setNotes] = useState(org.notes);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const linkChanges = linkStatus !== org.linkStatus;

  const save = () => {
    const err = dispatch({
      type: "updateOrganization",
      organizationId: org.id,
      changes: { linkStatus, hours, address, notes, storage: { ...org.storage, fridge, freezer } },
      reason: reason || undefined,
    });
    if (err) setError(err);
    else onClose();
  };

  return (
    <Modal open title={`Editar ficha de ${org.name}`} onClose={onClose}>
      <div className="flex flex-col gap-3">
        <Field label="Estado del vínculo">
          {(id) => (
            <Select id={id} value={linkStatus} onChange={(ev) => setLinkStatus(ev.target.value as LinkStatus)}>
              <option value="active">Activa</option>
              <option value="waiting">En espera</option>
              <option value="inactive">Baja</option>
            </Select>
          )}
        </Field>
        {linkChanges && (
          <Field label="Motivo del cambio de estado" required hint="Queda en el historial con quién y cuándo.">
            {(id) => <Textarea id={id} value={reason} onChange={(ev) => setReason(ev.target.value)} />}
          </Field>
        )}
        <Field label="Domicilio">{(id) => <Input id={id} value={address} onChange={(ev) => setAddress(ev.target.value)} />}</Field>
        <Field label="Horarios de recepción">{(id) => <Input id={id} value={hours} onChange={(ev) => setHours(ev.target.value)} />}</Field>
        <fieldset className="flex flex-wrap gap-4">
          <legend className="mb-1 font-semibold text-tinta-700">Capacidad de conservación</legend>
          <label className="flex min-h-11 items-center gap-2">
            <input type="checkbox" className="h-5 w-5" checked={fridge} onChange={(ev) => setFridge(ev.target.checked)} /> Heladera
          </label>
          <label className="flex min-h-11 items-center gap-2">
            <input type="checkbox" className="h-5 w-5" checked={freezer} onChange={(ev) => setFreezer(ev.target.checked)} /> Freezer
          </label>
        </fieldset>
        <Field label="Notas operativas">{(id) => <Textarea id={id} value={notes} onChange={(ev) => setNotes(ev.target.value)} />}</Field>
        {error && <Notice tone="error">{error}</Notice>}
        <div className="flex justify-end gap-2">
          <Button variant="text" onClick={onClose}>
            Cancelar
          </Button>
          <Button onClick={save}>Guardar cambios</Button>
        </div>
      </div>
    </Modal>
  );
}
