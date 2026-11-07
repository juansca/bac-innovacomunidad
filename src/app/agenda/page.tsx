"use client";
import Link from "next/link";
import { useState } from "react";
import { useAppState } from "@/state/provider";
import { donorName, orgName, pickupPointById, productName, todayPending } from "@/state/queries";
import { formatDate, formatLongDate, formatQty } from "@/domain/labels";
import { can } from "@/domain/permissions";
import type { Route } from "@/domain/types";
import { relativeDate } from "@/data/seed";
import { Button, Card, Empty, Field, Input, Notice, PageHeader, Select, Tag, cx, downloadCSV } from "@/components/ui";

export default function AgendaPage() {
  const { state: s, dispatch } = useAppState();
  const [date, setDate] = useState(s.today);
  const [error, setError] = useState<string | null>(null);
  const [vehicle, setVehicle] = useState("Utilitario BAC 1");
  const routes = s.routes.filter((r) => r.date === date);
  const dates = [...new Set([s.today, relativeDate(s.today, 1), relativeDate(s.today, 2), ...s.routes.map((r) => r.date)])].sort();

  return (
    <>
      <PageHeader
        title="Agenda logística"
        subtitle="Dirección, ventana horaria, vehículo, responsable y orden de paradas. El itinerario lo arma el equipo; no hay optimización de rutas ni GPS."
        actions={
          can(s.role, "createRoute") ? (
            <div className="flex flex-wrap items-end gap-2">
              <Field label="Vehículo de la nueva ruta">{(id) => <Input id={id} value={vehicle} onChange={(ev) => setVehicle(ev.target.value)} className="w-48" />}</Field>
              <Button variant="secondary" onClick={() => setError(dispatch({ type: "createRoute", date, vehicle, responsible: s.users.logistics }))}>
                Nueva ruta para {formatDate(date)}
              </Button>
            </div>
          ) : undefined
        }
      />
      <div className="mb-4 max-w-xs">
        <Field label="Día">
          {(id) => (
            <Select id={id} value={date} onChange={(ev) => setDate(ev.target.value)}>
              {dates.map((d) => (
                <option key={d} value={d}>
                  {d === s.today ? "Hoy · " : ""}
                  {formatLongDate(d)}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      {error && (
        <div className="mb-4">
          <Notice tone="error">{error}</Notice>
        </div>
      )}
      {routes.length === 0 ? <Empty>No hay rutas armadas para este día</Empty> : routes.map((r) => <RouteCard key={r.id} route={r} />)}
    </>
  );
}

function RouteCard({ route }: { route: Route }) {
  const { state: s, dispatch } = useAppState();
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const pending = todayPending(s);
  const canEdit = can(s.role, "addStop");

  // Operations that could be added: accepted offers without pickup, and dispatches not yet delivered, not already in this route.
  const inRoute = new Set(route.stops.map((st) => st.refId));
  const pickupCandidates = s.offers.filter((o) => o.status === "accepted" && !s.pickups.some((p) => p.offerId === o.id) && !inRoute.has(o.id));
  const deliveryCandidates = pending.openDispatches.filter((d) => !inRoute.has(d.id));
  const [candidate, setCandidate] = useState("");
  const [from, setFrom] = useState("09:00");
  const [to, setTo] = useState("11:00");

  const addStop = () => {
    const offer = pickupCandidates.find((o) => o.id === candidate);
    const d = deliveryCandidates.find((x) => x.id === candidate);
    if (offer) {
      const point = pickupPointById(s, offer.donorId, offer.pickupPointId)!;
      setError(dispatch({ type: "addStop", routeId: route.id, stop: { kind: "pickup", refId: offer.id, name: `${donorName(s, offer.donorId)} · ${point.name}`, address: point.address, lat: point.lat, lng: point.lng, window: { from: offer.pickup.from, to: offer.pickup.to } } }));
    } else if (d) {
      const org = s.organizations.find((o) => o.id === d.organizationId)!;
      setError(dispatch({ type: "addStop", routeId: route.id, stop: { kind: "delivery", refId: d.id, name: org.name, address: `${org.address}, ${org.neighborhood}`, lat: org.lat, lng: org.lng, window: { from, to } } }));
    }
    setAdding(false);
    setCandidate("");
  };

  const exportRoute = () =>
    downloadCSV(
      `itinerario-${route.date}-${route.id}.csv`,
      ["Orden", "Tipo", "Lugar", "Dirección", "Desde", "Hasta", "Referencia", "Detalle", "Estado"],
      route.stops.map((st) => [st.order, st.kind === "pickup" ? "Retiro" : "Entrega", st.name, st.address, st.window.from, st.window.to, st.refId, stopDetail(st.refId), st.status === "done" ? "Hecha" : "Pendiente"]),
    );

  const stopDetail = (refId: string) => {
    const offer = s.offers.find((o) => o.id === refId);
    if (offer) return `${formatQty(offer.offeredQty, offer.unit)} de ${productName(s, offer.productId)}`;
    const d = s.dispatches.find((x) => x.id === refId);
    return d ? d.lines.map((l) => `${formatQty(l.qty)} ${productName(s, l.productId)}`).join(", ") : "";
  };
  const stopHref = (refId: string) => {
    if (s.offers.some((o) => o.id === refId)) return `/ofertas/${refId}`;
    const d = s.dispatches.find((x) => x.id === refId);
    return d?.orderId ? `/pedidos/${d.orderId}` : d?.offerId ? `/ofertas/${d.offerId}` : "#";
  };

  return (
    <Card
      className="mb-4"
      title={`${route.id} · ${route.vehicle} · ${route.responsible}`}
      actions={
        <>
          {canEdit && (
            <Button small variant="secondary" onClick={() => setAdding((v) => !v)}>
              Agregar parada
            </Button>
          )}
          <Button small variant="secondary" onClick={exportRoute}>
            Exportar itinerario (CSV)
          </Button>
        </>
      }
    >
      {adding && (
        <div className="mb-3 grid gap-3 rounded-md border border-verde-200 bg-verde-50 p-3 sm:grid-cols-[1fr_7rem_7rem_auto] sm:items-end">
          <Field label="Operación pendiente">
            {(id) => (
              <Select id={id} value={candidate} onChange={(ev) => setCandidate(ev.target.value)}>
                <option value="">Elegí una operación</option>
                {pickupCandidates.map((o) => (
                  <option key={o.id} value={o.id}>
                    Retiro · {donorName(s, o.donorId)} · {formatQty(o.offeredQty, o.unit)} {productName(s, o.productId)} ({formatDate(o.pickup.date)} {o.pickup.from}–{o.pickup.to})
                  </option>
                ))}
                {deliveryCandidates.map((d) => (
                  <option key={d.id} value={d.id}>
                    Entrega · {d.id} · {orgName(s, d.organizationId)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Desde">{(id) => <Input id={id} type="time" value={from} onChange={(ev) => setFrom(ev.target.value)} />}</Field>
          <Field label="Hasta">{(id) => <Input id={id} type="time" value={to} onChange={(ev) => setTo(ev.target.value)} />}</Field>
          <Button onClick={addStop} disabled={!candidate}>
            Agregar
          </Button>
        </div>
      )}
      {route.stops.length === 0 ? (
        <Empty>Sin paradas todavía</Empty>
      ) : (
        <ol className="flex flex-col gap-2">
          {route.stops.map((st, i) => (
            <li key={st.id} className={cx("flex flex-wrap items-start gap-3 rounded-md border px-3 py-2", st.status === "done" ? "border-verde-200 bg-verde-50" : "border-crema-200")}>
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-verde-900 font-bold text-white">{st.order}</span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  <Tag tone={st.kind === "pickup" ? "progress" : "ok"}>{st.kind === "pickup" ? "Retiro" : "Entrega"}</Tag> {st.name}
                </p>
                <p className="text-sm text-tinta-700">
                  {st.window.from}–{st.window.to} h · {st.address}
                </p>
                <p className="text-sm text-tinta-500">
                  <Link href={stopHref(st.refId)} className="text-verde-900 underline">
                    {st.refId}
                  </Link>{" "}
                  · {stopDetail(st.refId)}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <Tag tone={st.status === "done" ? "ok" : "neutral"}>{st.status === "done" ? "Hecha" : "Pendiente"}</Tag>
                {canEdit && (
                  <>
                    <Button small variant="text" aria-label={`Subir parada ${st.order}`} disabled={i === 0} onClick={() => setError(dispatch({ type: "moveStop", routeId: route.id, stopId: st.id, direction: "up" }))}>
                      ↑
                    </Button>
                    <Button small variant="text" aria-label={`Bajar parada ${st.order}`} disabled={i === route.stops.length - 1} onClick={() => setError(dispatch({ type: "moveStop", routeId: route.id, stopId: st.id, direction: "down" }))}>
                      ↓
                    </Button>
                    <Button small variant="text" onClick={() => setError(dispatch({ type: "markStop", routeId: route.id, stopId: st.id, status: st.status === "done" ? "pending" : "done" }))}>
                      {st.status === "done" ? "Reabrir" : "Marcar hecha"}
                    </Button>
                  </>
                )}
                <Link href={stopHref(st.refId)} className="inline-flex min-h-9 items-center rounded-md px-3 text-sm font-semibold text-verde-900 hover:bg-verde-50">
                  {st.kind === "pickup" ? "Registrar retiro" : "Ver despacho"}
                </Link>
              </div>
            </li>
          ))}
        </ol>
      )}
      {error && (
        <div className="mt-3">
          <Notice tone="error">{error}</Notice>
        </div>
      )}
    </Card>
  );
}
