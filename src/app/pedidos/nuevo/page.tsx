"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useAppState } from "@/state/provider";
import { productStock } from "@/state/queries";
import { formatQty } from "@/domain/labels";
import { can } from "@/domain/permissions";
import { Button, Card, DecisionNote, Field, Input, Notice, PageHeader, Select, Textarea } from "@/components/ui";

const CHANNELS = ["WhatsApp", "Teléfono", "Visita", "Correo electrónico"];

export default function NewOrderPage() {
  const { state: s, dispatch } = useAppState();
  const router = useRouter();
  const params = useSearchParams();
  const origin = params.get("origen") === "banco" ? "bank" : "organization";
  const eligible = s.organizations.filter((o) => o.linkStatus !== "inactive");
  const [organizationId, setOrganizationId] = useState(params.get("organizacion") ?? eligible[0]?.id ?? "");
  const [channel, setChannel] = useState(CHANNELS[0]);
  const preselected = s.products.find((p) => p.id === params.get("articulo"))?.id ?? s.products[0]?.id ?? "";
  const [lines, setLines] = useState<{ productId: string; qty: string }[]>([{ productId: preselected, qty: "" }]);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (!can(s.role, "createOrder")) {
    return (
      <>
        <PageHeader title="Registrar pedido" back={{ href: "/pedidos", text: "Pedidos" }} />
        <Notice tone="warning">Tu rol no puede registrar pedidos. Cambiá a Atención a organizaciones o Coordinación.</Notice>
      </>
    );
  }

  const submit = () => {
    const nextId = `PED-${String((s.sequences.PED ?? 0) + 1).padStart(4, "0")}`;
    const err = dispatch({
      type: "createOrder",
      organizationId,
      origin,
      channel: origin === "bank" ? "" : channel,
      notes,
      lines: lines.map((l) => ({ productId: l.productId, qty: Number(l.qty), unit: s.products.find((p) => p.id === l.productId)!.unit })),
    });
    if (err) return setError(err);
    router.push(`/pedidos/${nextId}`);
  };

  return (
    <>
      <PageHeader
        title={origin === "bank" ? "Asignación iniciada por el Banco" : "Registrar un pedido del comedor"}
        subtitle={origin === "bank" ? "El Banco decide asignar alimento disponible a una organización, por ejemplo un lote próximo a vencer." : "La necesidad que informó la organización, por el canal que usó. Después se reserva y se despacha."}
        back={{ href: "/pedidos", text: "Pedidos" }}
      />
      <div className="grid gap-4 lg:grid-cols-[1fr_2fr]">
        <Card title="Organización">
          <div className="flex flex-col gap-3">
            <Field label="Organización destino" required>
              {(id) => (
                <Select id={id} value={organizationId} onChange={(ev) => setOrganizationId(ev.target.value)}>
                  {eligible.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name} · {o.neighborhood}
                      {o.linkStatus === "waiting" ? " (en espera)" : ""}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            {origin === "organization" && (
              <Field label="Canal por el que pidió" required>
                {(id) => (
                  <Select id={id} value={channel} onChange={(ev) => setChannel(ev.target.value)}>
                    {CHANNELS.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </Select>
                )}
              </Field>
            )}
            <Field label="Notas">{(id) => <Textarea id={id} value={notes} onChange={(ev) => setNotes(ev.target.value)} placeholder={origin === "bank" ? "Ej.: Asignación por vencimiento próximo" : "Ej.: Para el guiso del jueves"} />}</Field>
          </div>
        </Card>
        <Card title="Qué se pide">
          {origin === "bank" && <DecisionNote>La disponibilidad que se muestra es orientativa; la reserva por lote se hace en el paso siguiente.</DecisionNote>}
          <ul className="mt-3 flex flex-col gap-3">
            {lines.map((l, i) => {
              const p = s.products.find((x) => x.id === l.productId);
              const stock = productStock(l.productId, s.lots, s.reservations, s.today);
              return (
                <li key={i} className="grid gap-3 rounded-md border border-crema-200 p-3 sm:grid-cols-[1fr_8rem_auto] sm:items-end">
                  <Field label={`Artículo ${i + 1}`} hint={`Disponible hoy: ${formatQty(stock.available, p?.unit)}${stock.expiringSoon ? ` · ${formatQty(stock.expiringSoon, p?.unit)} por vencer` : ""}`}>
                    {(id) => (
                      <Select id={id} value={l.productId} onChange={(ev) => setLines(lines.map((x, j) => (j === i ? { ...x, productId: ev.target.value } : x)))}>
                        {s.products.map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.name}
                          </option>
                        ))}
                      </Select>
                    )}
                  </Field>
                  <Field label={`Cantidad (${p?.unit === "units" ? "u." : p?.unit === "liters" ? "l" : "kg"})`} required>
                    {(id) => <Input id={id} type="number" inputMode="decimal" min={0} step="any" value={l.qty} onChange={(ev) => setLines(lines.map((x, j) => (j === i ? { ...x, qty: ev.target.value } : x)))} />}
                  </Field>
                  <Button variant="text" disabled={lines.length === 1} onClick={() => setLines(lines.filter((_, j) => j !== i))} aria-label={`Quitar artículo ${i + 1}`}>
                    Quitar
                  </Button>
                </li>
              );
            })}
          </ul>
          <div className="mt-3">
            <Button variant="secondary" onClick={() => setLines([...lines, { productId: s.products[0].id, qty: "" }])}>
              Agregar artículo
            </Button>
          </div>
        </Card>
      </div>
      {error && (
        <div className="mt-4">
          <Notice tone="error">{error}</Notice>
        </div>
      )}
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <Button variant="text" onClick={() => router.push("/pedidos")}>
          Cancelar
        </Button>
        <Button onClick={submit}>{origin === "bank" ? "Registrar asignación" : "Registrar pedido"}</Button>
      </div>
    </>
  );
}
