"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { useAppState } from "@/state/provider";
import { historyFor, orderRelatedIds, orderSummary, orgName, productName } from "@/state/queries";
import { lotStock, suggestReservations, daysToExpiry } from "@/domain/rules";
import { ORDER_ORIGIN, ORDER_STATUS, expiryTone, formatDate, formatDateTime, formatQty } from "@/domain/labels";
import { can } from "@/domain/permissions";
import type { Order } from "@/domain/types";
import { Button, Card, DecisionNote, Empty, Field, Input, Notice, PageHeader, Table, Tag, Textarea } from "@/components/ui";
import { DispatchCard } from "@/components/DispatchCard";
import { Timeline } from "@/components/Timeline";

export default function OrderPage() {
  const { id } = useParams<{ id: string }>();
  const { state: s, dispatch } = useAppState();
  const [reservingLine, setReservingLine] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [dispatching, setDispatching] = useState(false);
  const [vehicle, setVehicle] = useState("Utilitario BAC 1");
  const [selected, setSelected] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const order = s.orders.find((o) => o.id === id);
  if (!order) {
    return (
      <>
        <PageHeader title="Pedido no encontrado" back={{ href: "/pedidos", text: "Pedidos" }} />
        <Empty>No existe un pedido con identificador {id}.</Empty>
      </>
    );
  }
  const summary = orderSummary(order, s);
  const activeReservations = s.reservations.filter((r) => r.orderId === order.id && r.status === "active");
  const dispatches = s.dispatches.filter((d) => d.orderId === order.id);
  const chosen = selected ?? activeReservations.map((r) => r.id);
  const history = historyFor(s, orderRelatedIds(s, order));
  const isOpen = summary.status !== "cancelled" && summary.status !== "completed";

  const doDispatch = () => {
    const err = dispatch({ type: "dispatch", orderId: order.id, reservationIds: chosen, responsible: s.users.logistics, vehicle });
    setError(err);
    if (!err) {
      setDispatching(false);
      setSelected(null);
    }
  };

  return (
    <>
      <PageHeader
        back={{ href: "/pedidos", text: "Pedidos" }}
        title={`${order.origin === "bank" ? "Asignación" : "Pedido"} ${order.id}`}
        tag={<Tag tone={ORDER_STATUS[summary.status].tone}>{ORDER_STATUS[summary.status].text}</Tag>}
        subtitle={
          <>
            <Link href={`/organizaciones/${order.organizationId}`} className="text-verde-900 underline">
              {orgName(s, order.organizationId)}
            </Link>{" "}
            · {formatDate(order.date, true)} · {ORDER_ORIGIN[order.origin]}
            {order.channel ? ` por ${order.channel}` : ""}
            {order.notes ? ` · ${order.notes}` : ""}
          </>
        }
        actions={
          <>
            {isOpen && activeReservations.length > 0 && can(s.role, "dispatch") && (
              <Button variant="primary" onClick={() => setDispatching((v) => !v)}>
                Preparar despacho
              </Button>
            )}
            {isOpen && dispatches.length === 0 && can(s.role, "cancelOrder") && (
              <Button variant="danger" onClick={() => setCancelling((v) => !v)}>
                {order.origin === "bank" ? "Cancelar asignación" : "Cancelar pedido"}
              </Button>
            )}
          </>
        }
      />

      {order.cancellation && (
        <div className="mb-4">
          <Notice tone="error" title={`Cancelado por ${order.cancellation.user} el ${formatDateTime(order.cancellation.date)}`}>
            Motivo: {order.cancellation.reason}. Las reservas que tenía volvieron a estar disponibles.
          </Notice>
        </div>
      )}

      {cancelling && (
        <Card title={order.origin === "bank" ? "Cancelar la asignación" : "Cancelar el pedido"} className="mb-4 border-rojo-700/40">
          <p className="mb-3 text-sm text-tinta-700">Se liberan las reservas activas. Queda registrado quién canceló, cuándo y por qué.</p>
          <Field label="Motivo" required>{(fid) => <Textarea id={fid} value={cancelReason} onChange={(ev) => setCancelReason(ev.target.value)} />}</Field>
          <div className="mt-3 flex justify-end gap-2">
            <Button variant="text" onClick={() => setCancelling(false)}>
              Volver
            </Button>
            <Button variant="danger" onClick={() => setError(dispatch({ type: "cancelOrder", orderId: order.id, reason: cancelReason }))}>
              Confirmar cancelación
            </Button>
          </div>
        </Card>
      )}

      <Card title="Líneas del pedido: pedido, reservado, despachado, confirmado y saldo">
        <Table
          rows={summary.lines}
          rowKey={(l) => l.id}
          highlight={(l) => l.balance > 0 && summary.status === "partial"}
          columns={[
            { key: "product", title: "Artículo", isTitle: true, render: (l) => <span className="font-semibold">{productName(s, l.productId)}</span> },
            { key: "qty", title: "Pedido", numeric: true, render: (l) => formatQty(l.qty, l.unit) },
            { key: "reserved", title: "Reservado", numeric: true, render: (l) => (l.reserved ? formatQty(l.reserved, l.unit) : "—") },
            { key: "dispatched", title: "Despachado", numeric: true, render: (l) => (l.dispatched ? formatQty(l.dispatched, l.unit) : "—") },
            { key: "confirmed", title: "Confirmado", numeric: true, render: (l) => (l.confirmed ? formatQty(l.confirmed, l.unit) : "—") },
            { key: "balance", title: "Saldo pendiente", numeric: true, render: (l) => (l.balance ? <strong className={l.confirmed ? "text-ambar-700" : ""}>{formatQty(l.balance, l.unit)}</strong> : <Tag tone="ok">Completo</Tag>) },
            {
              key: "action",
              title: "",
              render: (l) => {
                const uncovered = l.qty - l.reserved - l.dispatched;
                return isOpen && uncovered > 0 && can(s.role, "reserve") ? (
                  <Button small variant="secondary" onClick={() => setReservingLine(reservingLine === l.id ? null : l.id)}>
                    Reservar {formatQty(uncovered, l.unit)}
                  </Button>
                ) : null;
              },
            },
          ]}
        />
        {reservingLine && <ReservePanel order={order} lineId={reservingLine} onDone={() => setReservingLine(null)} />}
      </Card>

      {activeReservations.length > 0 && (
        <div className="mt-4">
          <Card title="Reservas activas (apartan stock; la salida física se registra al despachar)">
            <ul className="flex flex-col gap-2">
              {activeReservations.map((r) => {
                const lot = s.lots.find((l) => l.id === r.lotId)!;
                const line = order.lines.find((l) => l.id === r.lineId)!;
                return (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-crema-200 px-3 py-2">
                    <label className="flex items-center gap-3">
                      {dispatching && <input type="checkbox" className="h-5 w-5" checked={chosen.includes(r.id)} onChange={(ev) => setSelected(ev.target.checked ? [...chosen, r.id] : chosen.filter((x) => x !== r.id))} />}
                      <span>
                        <strong>{formatQty(r.qty, line.unit)}</strong> de {productName(s, line.productId)} · lote{" "}
                        <Link href={`/deposito/lotes/${lot.id}`} className="text-verde-900 underline">
                          {lot.id}
                        </Link>{" "}
                        <Tag tone={expiryTone(daysToExpiry(lot, s.today)).tone}>{expiryTone(daysToExpiry(lot, s.today)).text}</Tag>
                        <span className="block text-sm text-tinta-500">
                          {r.createdBy} · {formatDateTime(r.createdAt)}
                        </span>
                      </span>
                    </label>
                    {can(s.role, "cancelReservation") && <CancelReservationButton reservationId={r.id} />}
                  </li>
                );
              })}
            </ul>
            {dispatching && (
              <div className="mt-4 grid gap-3 rounded-md border border-verde-200 bg-verde-50 p-3 sm:grid-cols-[1fr_auto] sm:items-end">
                <Field label="Vehículo" hint={`Responsable: ${s.users.logistics}. Se despachan ${chosen.length} reserva(s); el stock físico baja en este paso.`}>
                  {(fid) => <Input id={fid} value={vehicle} onChange={(ev) => setVehicle(ev.target.value)} />}
                </Field>
                <div className="flex gap-2">
                  <Button variant="text" onClick={() => setDispatching(false)}>
                    Volver
                  </Button>
                  <Button onClick={doDispatch} disabled={chosen.length === 0}>
                    Despachar
                  </Button>
                </div>
              </div>
            )}
          </Card>
        </div>
      )}

      {error && (
        <div className="mt-4">
          <Notice tone="error">{error}</Notice>
        </div>
      )}

      {dispatches.length > 0 && (
        <div className="mt-4">
          <Card title="Despachos y entregas">
            <div className="flex flex-col gap-3">
              {dispatches.map((d) => (
                <DispatchCard key={d.id} dispatch={d} showOrganization={d.organizationId !== order.organizationId} />
              ))}
            </div>
          </Card>
        </div>
      )}

      <div className="mt-4">
        <Card title="Historial del pedido">
          <Timeline entries={history} />
        </Card>
      </div>
    </>
  );
}

function CancelReservationButton({ reservationId }: { reservationId: string }) {
  const { dispatch } = useAppState();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  if (!open)
    return (
      <Button small variant="text" onClick={() => setOpen(true)}>
        Cancelar reserva
      </Button>
    );
  return (
    <div className="flex w-full flex-wrap items-end gap-2 sm:w-auto">
      <Field label="Motivo" required>{(fid) => <Input id={fid} value={reason} onChange={(ev) => setReason(ev.target.value)} />}</Field>
      <Button small variant="danger" onClick={() => setError(dispatch({ type: "cancelReservation", reservationId, reason }))}>
        Confirmar
      </Button>
      <Button small variant="text" onClick={() => setOpen(false)}>
        Volver
      </Button>
      {error && <p className="w-full text-sm text-rojo-700">{error}</p>}
    </div>
  );
}

function ReservePanel({ order, lineId, onDone }: { order: Order; lineId: string; onDone: () => void }) {
  const { state: s, dispatch } = useAppState();
  const line = order.lines.find((l) => l.id === lineId)!;
  const summary = orderSummary(order, s).lines.find((l) => l.id === lineId)!;
  const uncovered = line.qty - summary.reserved - summary.dispatched;
  const suggestion = suggestReservations(line.productId, uncovered, s.lots, s.reservations, s.today);
  const candidates = s.lots
    .filter((l) => l.productId === line.productId && l.kind === "stock" && l.status === "available")
    .map((l) => ({ ...l, ...lotStock(l, s.reservations), days: daysToExpiry(l, s.today) }))
    .sort((a, b) => (a.expiry ?? "9999") < (b.expiry ?? "9999") ? -1 : 1);
  const [qty, setQty] = useState<Record<string, string>>(Object.fromEntries(suggestion.map((x) => [x.lotId, String(x.qty)])));
  const [error, setError] = useState<string | null>(null);
  const total = Object.values(qty).reduce((acc, v) => acc + (Number(v) || 0), 0);
  const covered = suggestion.reduce((acc, x) => acc + x.qty, 0);

  const submit = () => {
    const err = dispatch({
      type: "reserve",
      orderId: order.id,
      lineId,
      reservations: Object.entries(qty)
        .filter(([, v]) => Number(v) > 0)
        .map(([lotId, v]) => ({ lotId, qty: Number(v) })),
    });
    if (err) setError(err);
    else onDone();
  };

  return (
    <div className="mt-4 rounded-md border border-verde-200 bg-verde-50 p-3">
      <p className="font-semibold text-verde-950">
        Reservar {productName(s, line.productId)} · faltan {formatQty(uncovered, line.unit)}
      </p>
      <DecisionNote>
        Sugerencia FEFO: usar primero los lotes aptos más próximos a vencer.{" "}
        {covered < uncovered ? `El stock disponible cubre ${formatQty(covered, line.unit)}; el resto queda como saldo pendiente.` : "Podés cambiar las cantidades por lote antes de confirmar."}
      </DecisionNote>
      {candidates.length === 0 ? (
        <p className="mt-3 text-tinta-700">No hay lotes disponibles de este artículo. El saldo queda pendiente hasta que ingrese una oferta.</p>
      ) : (
        <ul className="mt-3 grid gap-2 md:grid-cols-2">
          {candidates.map((l) => (
            <li key={l.id} className="flex items-center gap-3 rounded-md border border-crema-200 bg-white p-2">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  <Link href={`/deposito/lotes/${l.id}`} className="text-verde-900 underline">
                    {l.id}
                  </Link>{" "}
                  <Tag tone={expiryTone(l.days).tone}>{expiryTone(l.days).text}</Tag>
                </p>
                <p className="text-sm text-tinta-500">
                  Disponible {formatQty(l.available, line.unit)} · {s.locations.find((u) => u.id === l.locationId)?.name}
                </p>
              </div>
              <label className="sr-only" htmlFor={`res-${l.id}`}>
                Cantidad del lote {l.id}
              </label>
              <Input id={`res-${l.id}`} type="number" inputMode="decimal" min={0} max={l.available} step="any" className="w-24" value={qty[l.id] ?? ""} onChange={(ev) => setQty({ ...qty, [l.id]: ev.target.value })} placeholder="0" />
            </li>
          ))}
        </ul>
      )}
      {error && (
        <div className="mt-3">
          <Notice tone="error">{error}</Notice>
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
        <span className="mr-auto text-sm text-tinta-700">
          Total a reservar: {formatQty(total, line.unit)} de {formatQty(uncovered, line.unit)}
        </span>
        <Button variant="text" onClick={onDone}>
          Volver
        </Button>
        <Button onClick={submit} disabled={total <= 0}>
          Confirmar reserva
        </Button>
      </div>
    </div>
  );
}
