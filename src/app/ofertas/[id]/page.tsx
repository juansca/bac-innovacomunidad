"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { useAppState } from "@/state/provider";
import { donorById, historyFor, offerRelatedIds, offerStage, pickupPointById, productName, quantityChain } from "@/state/queries";
import { splitProportionally } from "@/domain/actions";
import { FLOW, OFFER_STATUS, STORAGE, formatDate, formatDateTime, formatQty } from "@/domain/labels";
import { can } from "@/domain/permissions";
import type { Allocation, Flow, Offer, Organization } from "@/domain/types";
import { Button, Card, DecisionNote, Empty, Field, Input, LinkButton, Notice, PageHeader, SummaryList, Tag, Textarea, cx } from "@/components/ui";
import { QuantityChain } from "@/components/QuantityChain";
import { DispatchCard } from "@/components/DispatchCard";
import { Timeline } from "@/components/Timeline";

export default function OfferPage() {
  const { id } = useParams<{ id: string }>();
  const { state: s } = useAppState();
  const offer = s.offers.find((o) => o.id === id);
  if (!offer) {
    return (
      <>
        <PageHeader title="Oferta no encontrada" back={{ href: "/ofertas", text: "Ofertas" }} />
        <Empty>No existe una oferta con identificador {id}.</Empty>
      </>
    );
  }
  const donor = donorById(s, offer.donorId);
  const point = pickupPointById(s, offer.donorId, offer.pickupPointId);
  const chain = quantityChain(offer, s);
  const stage = offerStage(s, offer);
  const pickup = s.pickups.find((p) => p.offerId === offer.id);
  const receipt = pickup ? s.receipts.find((r) => r.pickupId === pickup.id) : undefined;
  const lots = s.lots.filter((l) => l.offerId === offer.id);
  const dispatches = s.dispatches.filter((d) => d.offerId === offer.id || d.lines.some((l) => l.lotId && lots.some((x) => x.id === l.lotId)));
  const history = historyFor(s, offerRelatedIds(s, offer));

  return (
    <>
      <PageHeader
        back={{ href: "/ofertas", text: "Ofertas" }}
        title={`${formatQty(offer.offeredQty, offer.unit)} de ${productName(s, offer.productId)}`}
        tag={<Tag tone={OFFER_STATUS[offer.status].tone}>{OFFER_STATUS[offer.status].text}</Tag>}
        subtitle={
          <>
            {offer.id} ·{" "}
            <Link href={`/oferentes/${offer.donorId}`} className="text-verde-900 underline">
              {donor?.name}
            </Link>{" "}
            · {point?.name} ({point?.neighborhood}) · retiro {offer.pickup.date === s.today ? "hoy" : formatDate(offer.pickup.date)} {offer.pickup.from}–{offer.pickup.to} h
          </>
        }
      />

      <div className="flex flex-col gap-4">
        {/* An undecided offer shows the decision first: the chain is still empty. */}
        {offer.status === "registered" && (can(s.role, "decideOffer") ? <DecisionForm offer={offer} /> : <Notice tone="warning">Esta oferta espera la decisión de Coordinación. Con tu rol solo podés consultarla.</Notice>)}

        <Card title="Cadena de cantidades">
          <QuantityChain chain={chain} unit={offer.unit} />
          <p className="mt-3 text-sm text-tinta-700">
            <strong>Situación:</strong> {stage.text}.{offer.flow && <> Recorrido: {FLOW[offer.flow].text}.</>}
          </p>
        </Card>

        {offer.status === "accepted" && !pickup && (can(s.role, "registerPickup") ? <PickupForm offer={offer} /> : <Notice tone="neutral">Retiro pendiente. Lo registra Logística al pasar por el punto oferente.</Notice>)}

        {pickup && offer.flow !== "direct" && !receipt && (
          <Card title="Recepción pendiente en el galpón">
            <p className="text-tinta-700">
              Se retiraron {formatQty(pickup.pickedQty, offer.unit)} el {formatDate(pickup.date)} ({pickup.responsible}
              {pickup.vehicle ? `, ${pickup.vehicle}` : ""}).{pickup.note && <> Observación: {pickup.note}.</>} Falta inspeccionar y registrar la recepción
              {offer.flow === "cross_dock" ? " en la zona de tránsito; la salida hacia cada organización se registra en el mismo paso" : " y asignar lote, vencimiento y ubicación"}.
            </p>
            <div className="mt-3">
              {can(s.role, "registerReceipt") ? (
                <LinkButton variant="primary" href={`/deposito/recepcion/${pickup.id}`}>
                  Registrar recepción
                </LinkButton>
              ) : (
                <span className="text-sm text-tinta-500">La recepción la registra Depósito.</span>
              )}
            </div>
          </Card>
        )}

        {(offer.flow === "direct" || offer.flow === "cross_dock") && offer.allocations.length > 0 && (
          <Card title={offer.flow === "direct" ? "Destinos de la entrega directa" : "Destinos del paso breve"}>
            <ul className="grid gap-2 sm:grid-cols-2">
              {offer.allocations.map((a) => (
                <li key={a.organizationId} className="rounded-md border border-crema-200 px-3 py-2">
                  <Link href={`/organizaciones/${a.organizationId}`} className="font-semibold text-verde-900 underline">
                    {s.organizations.find((o) => o.id === a.organizationId)?.name}
                  </Link>
                  <p className="text-sm text-tinta-500">Previsto: {formatQty(a.qty, offer.unit)}</p>
                </li>
              ))}
            </ul>
          </Card>
        )}

        {dispatches.length > 0 && (
          <Card title={offer.flow === "warehouse" ? "Despachos desde los lotes de esta oferta" : offer.flow === "direct" ? "Entregas directas" : "Salidas del paso breve"}>
            <div className="flex flex-col gap-3">
              {dispatches.map((d) => (
                <DispatchCard key={d.id} dispatch={d} />
              ))}
            </div>
          </Card>
        )}

        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Datos declarados por el oferente">
            <SummaryList
              items={[
                { term: "Producto", value: `${productName(s, offer.productId)}${offer.description ? ` · ${offer.description}` : ""}` },
                { term: "Cantidad y unidad declaradas", value: formatQty(offer.offeredQty, offer.unit) },
                { term: "Conservación", value: STORAGE[offer.storage] },
                { term: "Vencimiento", value: offer.expiry ? formatDate(offer.expiry, true) : "No corresponde" },
                { term: "Tipo", value: offer.kind === "recurring" ? `Recolección habitual · ${offer.recurrence}` : "Oferta puntual" },
                { term: "Canal", value: `${offer.channel}${offer.reference ? ` · ${offer.reference}` : ""}` },
                { term: "Registrada", value: `${formatDateTime(offer.registeredAt)} por ${offer.registeredBy}` },
                ...(offer.decision ? [{ term: offer.status === "rejected" ? "Rechazada" : "Aceptada", value: `${formatDateTime(offer.decision.date)} por ${offer.decision.user}${offer.decision.reason ? ` · ${offer.decision.reason}` : ""}` }] : []),
              ]}
            />
          </Card>
          <Card title="Lotes generados">
            {lots.length ? (
              <ul className="flex flex-col gap-2">
                {lots.map((l) => (
                  <li key={l.id} className="flex items-center justify-between gap-2 rounded-md border border-crema-200 px-3 py-2">
                    <Link href={`/deposito/lotes/${l.id}`} className="font-semibold text-verde-900 underline">
                      {l.id}
                    </Link>
                    <span className="text-sm text-tinta-700">
                      {l.kind === "transit" ? "Tránsito (paso breve)" : `${formatQty(l.currentQty, offer.unit)} en existencia`} · {s.locations.find((u) => u.id === l.locationId)?.name}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>{offer.flow === "direct" ? "El recorrido directo no genera lotes ni ingreso al depósito." : "Todavía no hay recepción registrada."}</Empty>
            )}
          </Card>
        </div>

        <Card title="Historial de la oferta">
          <Timeline entries={history} />
        </Card>
      </div>
    </>
  );
}

function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(h));
}

function DecisionForm({ offer }: { offer: Offer }) {
  const { state: s, dispatch } = useAppState();
  const [flow, setFlow] = useState<Flow>(offer.storage === "dry" && offer.expiry ? "warehouse" : "cross_dock");
  const [qty, setQty] = useState<Record<string, string>>({});
  const [reason, setReason] = useState("");
  const [rejectReason, setRejectReason] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const point = pickupPointById(s, offer.donorId, offer.pickupPointId);

  const candidates = useMemo(() => {
    const compatible = (o: Organization) => (offer.storage === "cold" ? o.storage.fridge || o.storage.freezer : offer.storage === "frozen" ? o.storage.freezer : true);
    return s.organizations
      .filter((o) => o.linkStatus === "active")
      .map((o) => ({ ...o, km: point ? distanceKm(point, o) : 0, compatible: compatible(o) }))
      .sort((a, b) => Number(b.compatible) - Number(a.compatible) || a.km - b.km)
      .map((o, i) => ({ ...o, suggested: o.compatible && i < 3 }));
  }, [s.organizations, offer.storage, point]);

  const allocations: Allocation[] = Object.entries(qty)
    .filter(([, v]) => Number(v) > 0)
    .map(([organizationId, v]) => ({ organizationId, qty: Number(v) }));
  const total = allocations.reduce((acc, a) => acc + a.qty, 0);

  const accept = () => setError(dispatch({ type: "decideOffer", offerId: offer.id, decision: "accept", flow, allocations, reason: reason || undefined }));
  const reject = () => setError(dispatch({ type: "decideOffer", offerId: offer.id, decision: "reject", reason: rejectReason }));

  return (
    <Card title="Decisión del Banco">
      <DecisionNote>Las organizaciones sugeridas son las activas más cercanas al punto de retiro que pueden conservar este alimento. Elegí recorrido y destino; nada se asigna solo.</DecisionNote>
      <fieldset className="mt-4">
        <legend className="mb-2 font-semibold text-tinta-700">Recorrido</legend>
        <div className="grid gap-2 md:grid-cols-3">
          {(Object.keys(FLOW) as Flow[]).map((f) => (
            <label key={f} className={cx("flex cursor-pointer flex-col gap-1 rounded-md border p-3", flow === f ? "border-verde-900 bg-verde-50" : "border-crema-200 hover:border-verde-500")}>
              <span className="flex items-center gap-2 font-semibold">
                <input type="radio" name="flow" value={f} checked={flow === f} onChange={() => setFlow(f)} className="h-5 w-5" />
                {FLOW[f].text}
              </span>
              <span className="text-sm text-tinta-700">{FLOW[f].description}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {flow !== "warehouse" && (
        <div className="mt-4">
          <p className="mb-2 font-semibold text-tinta-700">
            Destino previsto <span className="font-normal text-tinta-500">· {formatQty(total, offer.unit)} de {formatQty(offer.offeredQty, offer.unit)} asignados</span>
          </p>
          <ul className="grid gap-2 md:grid-cols-2">
            {candidates.map((o) => (
              <li key={o.id} className={cx("flex items-center gap-3 rounded-md border p-2", o.suggested ? "border-verde-500 bg-verde-50" : "border-crema-200", !o.compatible && "opacity-60")}>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{o.name}</p>
                  <p className="text-sm text-tinta-500">
                    {o.neighborhood} · {o.km.toFixed(1)} km {o.suggested && <Tag tone="ok">Sugerida</Tag>} {!o.compatible && <Tag tone="warning">Sin {offer.storage === "frozen" ? "freezer" : "heladera"}</Tag>}
                  </p>
                </div>
                <label className="sr-only" htmlFor={`qty-${o.id}`}>
                  Cantidad para {o.name}
                </label>
                <Input id={`qty-${o.id}`} type="number" inputMode="decimal" min={0} step="any" className="w-24" value={qty[o.id] ?? ""} onChange={(ev) => setQty({ ...qty, [o.id]: ev.target.value })} placeholder="0" />
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-4">
        <Field label="Observación de la decisión" hint="Opcional; queda en el historial.">
          {(id) => <Input id={id} value={reason} onChange={(ev) => setReason(ev.target.value)} placeholder="Ej.: Vencimiento corto, priorizar esta semana" />}
        </Field>
      </div>
      {error && (
        <div className="mt-3">
          <Notice tone="error">{error}</Notice>
        </div>
      )}
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <Button variant="danger" onClick={() => setRejecting((v) => !v)}>
          Rechazar
        </Button>
        <Button onClick={accept}>Aceptar con este recorrido</Button>
      </div>
      {rejecting && (
        <div className="mt-3 rounded-md border border-rojo-700/40 bg-rojo-100/40 p-3">
          <Field label="Motivo del rechazo" required>
            {(id) => <Textarea id={id} value={rejectReason} onChange={(ev) => setRejectReason(ev.target.value)} placeholder="Ej.: No se puede garantizar la cadena de frío" />}
          </Field>
          <div className="mt-2 flex justify-end">
            <Button variant="danger" onClick={reject}>
              Confirmar rechazo
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}

function PickupForm({ offer }: { offer: Offer }) {
  const { state: s, dispatch } = useAppState();
  const [qty, setQty] = useState(String(offer.offeredQty));
  const [responsible, setResponsible] = useState(s.users.logistics);
  const [vehicle, setVehicle] = useState("Utilitario BAC 1");
  const [note, setNote] = useState("");
  const [split, setSplit] = useState<Record<string, string> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const picked = Number(qty);
  const suggestedSplit = splitProportionally(Number.isFinite(picked) ? picked : 0, offer.allocations);
  const currentSplit = offer.allocations.map((a) => ({ organizationId: a.organizationId, qty: split ? Number(split[a.organizationId] ?? 0) : (suggestedSplit.find((x) => x.organizationId === a.organizationId)?.qty ?? 0) }));
  const splitTotal = currentSplit.reduce((acc, a) => acc + a.qty, 0);
  const notPicked = offer.offeredQty - picked;

  const submit = () =>
    setError(dispatch({ type: "registerPickup", offerId: offer.id, pickedQty: picked, responsible, vehicle: vehicle || undefined, note: note || undefined, split: offer.flow === "direct" ? currentSplit : undefined }));

  return (
    <Card title="Registrar el retiro en el punto oferente">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label={`Cantidad retirada (${offer.unit === "units" ? "unidades" : offer.unit === "liters" ? "litros" : "kg"})`} required hint={notPicked > 0 ? `${formatQty(notPicked, offer.unit)} quedan en origen: no cuentan como merma ni como entrega` : notPicked < 0 ? "Se retira más de lo declarado" : "Coincide con lo declarado"}>
          {(id) => <Input id={id} type="number" inputMode="decimal" min={0} step="any" value={qty} onChange={(ev) => setQty(ev.target.value)} />}
        </Field>
        <Field label="Responsable" required>{(id) => <Input id={id} value={responsible} onChange={(ev) => setResponsible(ev.target.value)} />}</Field>
        <Field label="Vehículo">{(id) => <Input id={id} value={vehicle} onChange={(ev) => setVehicle(ev.target.value)} />}</Field>
        <Field label="Observación">{(id) => <Input id={id} value={note} onChange={(ev) => setNote(ev.target.value)} placeholder="Ej.: Faltaba un pallet" />}</Field>
      </div>
      {offer.flow === "direct" && (
        <div className="mt-4">
          <p className="mb-2 font-semibold text-tinta-700">
            Reparto real entre destinos <span className="font-normal text-tinta-500">· suma {formatQty(splitTotal, offer.unit)} de {formatQty(picked || 0, offer.unit)} retirados</span>
          </p>
          <p className="mb-2 text-sm text-tinta-500">Precargado en proporción a lo previsto; ajustalo según lo que realmente sube a cada destino.</p>
          <ul className="grid gap-2 sm:grid-cols-2">
            {offer.allocations.map((a) => (
              <li key={a.organizationId} className="flex items-center gap-3 rounded-md border border-crema-200 p-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{s.organizations.find((o) => o.id === a.organizationId)?.name}</p>
                  <p className="text-sm text-tinta-500">Previsto {formatQty(a.qty, offer.unit)}</p>
                </div>
                <label className="sr-only" htmlFor={`split-${a.organizationId}`}>
                  Cantidad real
                </label>
                <Input
                  id={`split-${a.organizationId}`}
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="any"
                  className="w-24"
                  value={split ? (split[a.organizationId] ?? "") : String(currentSplit.find((x) => x.organizationId === a.organizationId)?.qty ?? 0)}
                  onChange={(ev) => setSplit({ ...(split ?? Object.fromEntries(currentSplit.map((x) => [x.organizationId, String(x.qty)]))), [a.organizationId]: ev.target.value })}
                />
              </li>
            ))}
          </ul>
        </div>
      )}
      {offer.flow === "cross_dock" && <p className="mt-3 text-sm text-tinta-700">Paso breve: después del retiro, Depósito registra la recepción en la zona de tránsito y en el mismo paso la salida hacia cada organización.</p>}
      {error && (
        <div className="mt-3">
          <Notice tone="error">{error}</Notice>
        </div>
      )}
      <div className="mt-4 flex justify-end">
        <Button onClick={submit}>Registrar retiro</Button>
      </div>
    </Card>
  );
}
