"use client";
// A dispatch with its actions: mark in transit, confirm delivery (expected vs. actual), change destination, register a return.
import Link from "next/link";
import { useState } from "react";
import { useAppState } from "@/state/provider";
import { deliveryByDispatch, orgName, productName, productUnit } from "@/state/queries";
import { DISPATCH_STATUS, differenceText, formatDate, formatQty } from "@/domain/labels";
import { can } from "@/domain/permissions";
import type { Dispatch } from "@/domain/types";
import { Button, Field, Input, Modal, Notice, Select, Tag, Textarea } from "./ui";

export function DispatchCard({ dispatch: d, showOrganization = true }: { dispatch: Dispatch; showOrganization?: boolean }) {
  const { state: s, dispatch: run } = useAppState();
  const [confirming, setConfirming] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [returning, setReturning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const delivery = deliveryByDispatch(s, d.id);

  const markInTransit = () => setError(run({ type: "markDispatch", dispatchId: d.id, status: "in_transit" }));

  return (
    <article className="rounded-md border border-crema-200 bg-white p-3" aria-label={`Despacho ${d.id}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold">
            {d.id}
            {showOrganization && (
              <>
                {" · "}
                <Link href={`/organizaciones/${d.organizationId}`} className="text-verde-900 underline">
                  {orgName(s, d.organizationId)}
                </Link>
              </>
            )}
          </p>
          <p className="text-sm text-tinta-500">
            {formatDate(d.date)} · {d.responsible}
            {d.vehicle ? ` · ${d.vehicle}` : ""}
          </p>
        </div>
        <Tag tone={DISPATCH_STATUS[d.status].tone}>{DISPATCH_STATUS[d.status].text}</Tag>
      </div>
      <ul className="mt-2 flex flex-col gap-1 text-[15px]">
        {d.lines.map((l, i) => {
          const confirmed = delivery?.lines.find((x) => x.productId === l.productId && x.lotId === l.lotId);
          return (
            <li key={i} className="flex flex-wrap items-baseline justify-between gap-x-3 border-b border-crema-100 pb-1 last:border-0">
              <span>
                {productName(s, l.productId)}
                {l.lotId ? (
                  <>
                    {" · lote "}
                    <Link href={`/deposito/lotes/${l.lotId}`} className="text-verde-900 underline">
                      {l.lotId}
                    </Link>
                  </>
                ) : (
                  <span className="text-tinta-500"> · directo, sin lote</span>
                )}
              </span>
              <span className="tabular-nums">
                {formatQty(l.qty, productUnit(s, l.productId))} despachados
                {confirmed && (
                  <>
                    {" → "}
                    <strong>{formatQty(confirmed.confirmedQty, productUnit(s, l.productId))} confirmados</strong>
                    {confirmed.confirmedQty !== l.qty && <span className="ml-1 text-ambar-700">({differenceText(l.qty, confirmed.confirmedQty, productUnit(s, l.productId))})</span>}
                  </>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      {delivery && (
        <p className="mt-2 text-sm text-tinta-700">
          Confirmó {delivery.confirmedBy} el {formatDate(delivery.date)}; registró {delivery.recordedBy}.
          {delivery.lines.some((l) => l.note) && <> Observaciones: {delivery.lines.map((l) => l.note).filter(Boolean).join("; ")}.</>}
        </p>
      )}
      {d.destinationChanges.length > 0 && (
        <p className="mt-2 text-sm text-tinta-700">
          {d.destinationChanges.map((c, i) => (
            <span key={i} className="block">
              Cambio de destino desde {orgName(s, c.fromOrganizationId)} ({c.user}, {formatDate(c.date)}): {c.reason}
            </span>
          ))}
        </p>
      )}
      {error && (
        <div className="mt-2">
          <Notice tone="error">{error}</Notice>
        </div>
      )}
      {d.status !== "delivered" && !can(s.role, "confirmDelivery") && (
        <p className="mt-2 text-sm text-tinta-500">La confirmación en destino la registran Logística o Atención a organizaciones (cambiá el rol arriba).</p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {d.status === "prepared" && can(s.role, "markDispatch") && (
          <Button small variant="secondary" onClick={markInTransit}>
            Marcar en camino
          </Button>
        )}
        {d.status !== "delivered" && can(s.role, "confirmDelivery") && (
          <Button small onClick={() => setConfirming(true)}>
            Confirmar entrega en destino
          </Button>
        )}
        {d.status !== "delivered" && can(s.role, "changeDestination") && (
          <Button small variant="secondary" onClick={() => setRedirecting(true)}>
            Cambiar destino
          </Button>
        )}
        {delivery && can(s.role, "registerReturn") && (
          <Button small variant="danger" onClick={() => setReturning(true)}>
            Registrar devolución
          </Button>
        )}
      </div>
      {confirming && <ConfirmDeliveryDialog dispatch={d} onClose={() => setConfirming(false)} />}
      {redirecting && <ChangeDestinationDialog dispatch={d} onClose={() => setRedirecting(false)} />}
      {returning && delivery && <ReturnDialog deliveryId={delivery.id} onClose={() => setReturning(false)} />}
    </article>
  );
}

function ConfirmDeliveryDialog({ dispatch: d, onClose }: { dispatch: Dispatch; onClose: () => void }) {
  const { state: s, dispatch: run } = useAppState();
  const org = s.organizations.find((o) => o.id === d.organizationId);
  const [confirmedBy, setConfirmedBy] = useState(org?.contacts[0]?.name ?? "");
  const [qty, setQty] = useState<Record<string, string>>(Object.fromEntries(d.lines.map((l, i) => [String(i), String(l.qty)])));
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    const err = run({
      type: "confirmDelivery",
      dispatchId: d.id,
      confirmedBy,
      lines: d.lines.map((l, i) => ({ productId: l.productId, lotId: l.lotId, confirmedQty: Number(qty[String(i)]), note: notes[String(i)] || undefined })),
    });
    if (err) setError(err);
    else onClose();
  };

  return (
    <Modal open title={`Confirmar entrega en ${orgName(s, d.organizationId)}`} onClose={onClose}>
      <div className="flex flex-col gap-3">
        <p className="text-sm text-tinta-500">Lo que el comedor confirma haber recibido se registra aparte de lo despachado. Si hay diferencia, indicá el motivo.</p>
        <Field label="Quién confirma en la organización" required>
          {(id) => (
            <Select id={id} value={confirmedBy} onChange={(ev) => setConfirmedBy(ev.target.value)}>
              {org?.contacts.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name} · {c.role}
                </option>
              ))}
              <option value="Otra persona del comedor">Otra persona del comedor</option>
            </Select>
          )}
        </Field>
        {d.lines.map((l, i) => {
          const u = productUnit(s, l.productId);
          const actual = Number(qty[String(i)]);
          const differs = !Number.isNaN(actual) && actual !== l.qty;
          return (
            <div key={i} className="rounded-md border border-crema-200 p-3">
              <p className="font-semibold">
                {productName(s, l.productId)} <span className="font-normal text-tinta-500">· despachados {formatQty(l.qty, u)}</span>
              </p>
              <div className="mt-2 grid gap-3 sm:grid-cols-2">
                <Field label={`Recibido (${u === "units" ? "unidades" : u === "liters" ? "litros" : "kg"})`} required>
                  {(id) => <Input id={id} inputMode="decimal" type="number" min={0} max={l.qty} step="any" value={qty[String(i)]} onChange={(ev) => setQty({ ...qty, [String(i)]: ev.target.value })} />}
                </Field>
                <Field label="Observación" hint={differs ? differenceText(l.qty, actual, u) : "Solo si hay diferencia"} required={differs}>
                  {(id) => <Input id={id} value={notes[String(i)] ?? ""} onChange={(ev) => setNotes({ ...notes, [String(i)]: ev.target.value })} placeholder="Ej.: 2 bolsas rotas" />}
                </Field>
              </div>
            </div>
          );
        })}
        {error && <Notice tone="error">{error}</Notice>}
        <div className="flex justify-end gap-2">
          <Button variant="text" onClick={onClose}>
            Cancelar
          </Button>
          <Button onClick={submit}>Confirmar recepción</Button>
        </div>
      </div>
    </Modal>
  );
}

function ChangeDestinationDialog({ dispatch: d, onClose }: { dispatch: Dispatch; onClose: () => void }) {
  const { state: s, dispatch: run } = useAppState();
  const candidates = s.organizations.filter((o) => o.linkStatus === "active" && o.id !== d.organizationId);
  const [organizationId, setOrganizationId] = useState(candidates[0]?.id ?? "");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const submit = () => {
    const err = run({ type: "changeDestination", dispatchId: d.id, organizationId, reason });
    if (err) setError(err);
    else onClose();
  };
  return (
    <Modal open title={`Cambiar destino del despacho ${d.id}`} onClose={onClose}>
      <div className="flex flex-col gap-3">
        <p className="text-sm text-tinta-500">El cambio queda registrado con quién lo decidió, cuándo y por qué. El pedido original conserva su saldo pendiente.</p>
        <Field label="Nuevo destino" required>
          {(id) => (
            <Select id={id} value={organizationId} onChange={(ev) => setOrganizationId(ev.target.value)}>
              {candidates.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name} · {o.neighborhood}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Motivo" required>
          {(id) => <Textarea id={id} value={reason} onChange={(ev) => setReason(ev.target.value)} placeholder="Ej.: Comedor cerrado al llegar" />}
        </Field>
        {error && <Notice tone="error">{error}</Notice>}
        <div className="flex justify-end gap-2">
          <Button variant="text" onClick={onClose}>
            Cancelar
          </Button>
          <Button onClick={submit}>Cambiar destino</Button>
        </div>
      </div>
    </Modal>
  );
}

function ReturnDialog({ deliveryId, onClose }: { deliveryId: string; onClose: () => void }) {
  const { state: s, dispatch: run } = useAppState();
  const delivery = s.deliveries.find((d) => d.id === deliveryId)!;
  const [productId, setProductId] = useState(delivery.lines[0]?.productId ?? "");
  const [qty, setQty] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const submit = () => {
    const err = run({ type: "registerReturn", deliveryId, productId, qty: Number(qty), reason });
    if (err) setError(err);
    else onClose();
  };
  return (
    <Modal open title="Registrar devolución" onClose={onClose}>
      <div className="flex flex-col gap-3">
        <p className="text-sm text-tinta-500">La devolución pasa por revisión en el depósito antes de volver a estar disponible. No equivale a disponibilidad automática.</p>
        <Field label="Artículo" required>
          {(id) => (
            <Select id={id} value={productId} onChange={(ev) => setProductId(ev.target.value)}>
              {delivery.lines.map((l) => (
                <option key={l.productId} value={l.productId}>
                  {productName(s, l.productId)} · confirmados {formatQty(l.confirmedQty, productUnit(s, l.productId))}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Cantidad devuelta" required>{(id) => <Input id={id} type="number" inputMode="decimal" min={0} step="any" value={qty} onChange={(ev) => setQty(ev.target.value)} />}</Field>
        <Field label="Motivo" required>{(id) => <Textarea id={id} value={reason} onChange={(ev) => setReason(ev.target.value)} placeholder="Ej.: Llegó con humedad" />}</Field>
        {error && <Notice tone="error">{error}</Notice>}
        <div className="flex justify-end gap-2">
          <Button variant="text" onClick={onClose}>
            Cancelar
          </Button>
          <Button onClick={submit}>Registrar devolución</Button>
        </div>
      </div>
    </Modal>
  );
}
