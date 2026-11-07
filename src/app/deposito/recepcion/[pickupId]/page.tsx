"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { useAppState } from "@/state/provider";
import { donorName, productName } from "@/state/queries";
import { splitProportionally } from "@/domain/actions";
import { STORAGE, differenceText, formatDate, formatQty } from "@/domain/labels";
import { can } from "@/domain/permissions";
import { Button, Card, Empty, Field, Input, Notice, PageHeader, Select, SummaryList } from "@/components/ui";

export default function ReceiptPage() {
  const { pickupId } = useParams<{ pickupId: string }>();
  const { state: s, dispatch } = useAppState();
  const router = useRouter();
  const pickup = s.pickups.find((p) => p.id === pickupId);
  const offer = pickup ? s.offers.find((o) => o.id === pickup.offerId) : undefined;
  const existing = pickup ? s.receipts.find((r) => r.pickupId === pickup.id) : undefined;
  const isTransit = offer?.flow === "cross_dock";
  const locations = s.locations.filter((u) => (isTransit ? u.type === "transit" : u.type !== "transit"));
  const preferred = locations.find((u) => u.type === offer?.storage) ?? locations[0];

  const [received, setReceived] = useState(String(pickup?.pickedQty ?? ""));
  const [accepted, setAccepted] = useState(String(pickup?.pickedQty ?? ""));
  const [rejectionReason, setRejectionReason] = useState("");
  const [locationId, setLocationId] = useState(preferred?.id ?? "");
  const [expiry, setExpiry] = useState(offer?.expiry ?? "");
  const [split, setSplit] = useState<Record<string, string> | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!pickup || !offer) {
    return (
      <>
        <PageHeader title="Retiro no encontrado" back={{ href: "/deposito?vista=recepciones", text: "Depósito" }} />
        <Empty>No existe un retiro con identificador {pickupId}.</Empty>
      </>
    );
  }
  if (existing) {
    return (
      <>
        <PageHeader title="Recepción ya registrada" back={{ href: "/deposito", text: "Depósito" }} />
        <Notice tone="ok">
          El retiro {pickup.id} ya fue recibido el {formatDate(existing.date)}: lote{" "}
          <Link href={`/deposito/lotes/${existing.lotId}`} className="underline">
            {existing.lotId}
          </Link>
          .
        </Notice>
      </>
    );
  }
  if (!can(s.role, "registerReceipt")) {
    return (
      <>
        <PageHeader title="Registrar recepción" back={{ href: "/deposito", text: "Depósito" }} />
        <Notice tone="warning">La recepción la registra Depósito. Cambiá el rol en el selector de arriba.</Notice>
      </>
    );
  }

  const receivedQty = Number(received);
  const acceptedQty = Number(accepted);
  const rejected = receivedQty - acceptedQty;
  const suggestedSplit = splitProportionally(Number.isFinite(acceptedQty) ? acceptedQty : 0, offer.allocations);
  const currentSplit = offer.allocations.map((a) => ({ organizationId: a.organizationId, qty: split ? Number(split[a.organizationId] ?? 0) : (suggestedSplit.find((x) => x.organizationId === a.organizationId)?.qty ?? 0) }));

  const submit = () => {
    const lotId = `L-${String((s.sequences.L ?? 0) + 1).padStart(4, "0")}`;
    const err = dispatch({ type: "registerReceipt", pickupId: pickup.id, receivedQty, acceptedQty, rejectionReason: rejectionReason || undefined, locationId, expiry: expiry || undefined, split: isTransit ? currentSplit : undefined });
    if (err) return setError(err);
    router.push(isTransit ? `/ofertas/${offer.id}` : `/deposito/lotes/${lotId}`);
  };

  return (
    <>
      <PageHeader
        back={{ href: "/deposito?vista=recepciones", text: "Recepciones pendientes" }}
        title={`Recepción de ${productName(s, offer.productId)}`}
        subtitle={`Retiro ${pickup.id} · oferta ${offer.id} de ${donorName(s, offer.donorId)} · ${isTransit ? "paso breve por el galpón" : "con almacenamiento"}`}
      />
      <div className="grid gap-4 lg:grid-cols-[1fr_2fr]">
        <Card title="Lo que llegó al galpón">
          <SummaryList
            items={[
              { term: "Declarado por el oferente", value: formatQty(offer.offeredQty, offer.unit) },
              { term: "Retirado", value: `${formatQty(pickup.pickedQty, offer.unit)} · ${pickup.responsible}${pickup.vehicle ? ` · ${pickup.vehicle}` : ""}` },
              { term: "Observación del retiro", value: pickup.note || "—" },
              { term: "Conservación", value: STORAGE[offer.storage] },
              { term: "Vencimiento declarado", value: offer.expiry ? formatDate(offer.expiry, true) : "No corresponde" },
            ]}
          />
        </Card>
        <Card title="Inspección y registro">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Cantidad recibida" required hint={receivedQty !== pickup.pickedQty && !Number.isNaN(receivedQty) ? `Respecto de lo retirado: ${differenceText(pickup.pickedQty, receivedQty, offer.unit)}` : "Coincide con lo retirado"}>
              {(id) => <Input id={id} type="number" inputMode="decimal" min={0} step="any" value={received} onChange={(ev) => setReceived(ev.target.value)} />}
            </Field>
            <Field label="Cantidad aceptada" required hint={rejected > 0 ? `${formatQty(rejected, offer.unit)} rechazados en inspección (merma)` : "Solo lo aceptado queda disponible"}>
              {(id) => <Input id={id} type="number" inputMode="decimal" min={0} step="any" value={accepted} onChange={(ev) => setAccepted(ev.target.value)} />}
            </Field>
            <Field label="Motivo del rechazo" required={rejected > 0} hint="Obligatorio si hay rechazo parcial.">
              {(id) => <Input id={id} value={rejectionReason} onChange={(ev) => setRejectionReason(ev.target.value)} placeholder="Ej.: Bolsas rotas, producto pasado" />}
            </Field>
            <Field label={isTransit ? "Ubicación (tránsito)" : "Ubicación en el depósito"} required>
              {(id) => (
                <Select id={id} value={locationId} onChange={(ev) => setLocationId(ev.target.value)}>
                  {locations.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            {!isTransit && <Field label="Vencimiento del lote" hint="Precargado desde la oferta; corregilo con lo que dice el envase.">{(id) => <Input id={id} type="date" value={expiry} onChange={(ev) => setExpiry(ev.target.value)} />}</Field>}
          </div>
          {isTransit && (
            <div className="mt-4">
              <p className="mb-1 font-semibold text-tinta-700">
                Salida vinculada hacia cada organización <span className="font-normal text-tinta-500">· suma {formatQty(currentSplit.reduce((a, x) => a + x.qty, 0), offer.unit)} de {formatQty(acceptedQty || 0, offer.unit)} aceptados</span>
              </p>
              <p className="mb-2 text-sm text-tinta-500">El ingreso y la salida quedan vinculados en el mismo registro. No queda saldo en el depósito.</p>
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
          {error && (
            <div className="mt-3">
              <Notice tone="error">{error}</Notice>
            </div>
          )}
          <div className="mt-4 flex justify-end">
            <Button onClick={submit}>{isTransit ? "Registrar ingreso y salida" : "Registrar recepción y crear lote"}</Button>
          </div>
        </Card>
      </div>
    </>
  );
}
