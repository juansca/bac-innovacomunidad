"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAppState } from "@/state/provider";
import { STORAGE } from "@/domain/labels";
import { can } from "@/domain/permissions";
import type { Storage, Unit } from "@/domain/types";
import { relativeDate } from "@/data/seed";
import { Button, Card, Field, Input, Notice, PageHeader, Select, Textarea } from "@/components/ui";

const CHANNELS = ["WhatsApp", "Teléfono", "Correo electrónico", "Visita", "Acuerdo permanente"];

export default function NewOfferPage() {
  const { state: s, dispatch } = useAppState();
  const router = useRouter();
  const [donorId, setDonorId] = useState(s.donors[0]?.id ?? "");
  const donor = s.donors.find((d) => d.id === donorId);
  const [pickupPointId, setPickupPointId] = useState(donor?.pickupPoints[0]?.id ?? "");
  const [productId, setProductId] = useState(s.products[0]?.id ?? "");
  const product = s.products.find((p) => p.id === productId);
  const [description, setDescription] = useState("");
  const [qty, setQty] = useState("");
  const [unit, setUnit] = useState<Unit>(product?.unit ?? "kg");
  const [storage, setStorage] = useState<Storage>(product?.storage ?? "dry");
  const [expiry, setExpiry] = useState("");
  const [date, setDate] = useState(relativeDate(s.today, 1));
  const [from, setFrom] = useState("09:00");
  const [to, setTo] = useState("11:00");
  const [channel, setChannel] = useState(CHANNELS[0]);
  const [reference, setReference] = useState("");
  const [kind, setKind] = useState<"one_off" | "recurring">("one_off");
  const [recurrence, setRecurrence] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (!can(s.role, "registerOffer")) {
    return (
      <>
        <PageHeader title="Registrar oferta" back={{ href: "/ofertas", text: "Ofertas" }} />
        <Notice tone="warning">Tu rol no puede registrar ofertas. Cambiá a Coordinación en el selector de arriba.</Notice>
      </>
    );
  }

  const changeDonor = (id: string) => {
    setDonorId(id);
    setPickupPointId(s.donors.find((d) => d.id === id)?.pickupPoints[0]?.id ?? "");
  };
  const changeProduct = (id: string) => {
    setProductId(id);
    const p = s.products.find((x) => x.id === id);
    if (p) {
      setUnit(p.unit);
      setStorage(p.storage);
    }
  };

  const submit = () => {
    const err = dispatch({
      type: "registerOffer",
      data: {
        donorId,
        pickupPointId,
        productId,
        description,
        offeredQty: Number(qty),
        unit,
        storage,
        expiry: expiry || undefined,
        pickup: { date, from, to },
        channel,
        reference,
        kind,
        recurrence: kind === "recurring" ? recurrence : undefined,
      },
    });
    if (err) return setError(err);
    router.push(`/ofertas/${nextOfferId(s.sequences.OF ?? 0)}`);
  };

  return (
    <>
      <PageHeader title="Registrar una oferta" subtitle="Lo que el oferente anuncia, tal como llegó por el canal que usó. La decisión de aceptarla viene después." back={{ href: "/ofertas", text: "Ofertas" }} />
      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <Card title="Datos de la oferta">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Oferente" required>
              {(id) => (
                <Select id={id} value={donorId} onChange={(ev) => changeDonor(ev.target.value)}>
                  {s.donors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Punto de retiro" required>
              {(id) => (
                <Select id={id} value={pickupPointId} onChange={(ev) => setPickupPointId(ev.target.value)}>
                  {donor?.pickupPoints.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} · {p.neighborhood}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Artículo" required>
              {(id) => (
                <Select id={id} value={productId} onChange={(ev) => changeProduct(ev.target.value)}>
                  {s.products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} · {p.category}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Descripción declarada" hint="Como lo dijo el oferente: presentación, envase, estado.">
              {(id) => <Input id={id} value={description} onChange={(ev) => setDescription(ev.target.value)} placeholder="Ej.: Papa negra en bolsas de 25 kg" />}
            </Field>
            <Field label="Cantidad declarada" required>{(id) => <Input id={id} type="number" inputMode="decimal" min={0} step="any" value={qty} onChange={(ev) => setQty(ev.target.value)} />}</Field>
            <Field label="Unidad" required>
              {(id) => (
                <Select id={id} value={unit} onChange={(ev) => setUnit(ev.target.value as Unit)}>
                  <option value="kg">Kilogramos</option>
                  <option value="units">Unidades</option>
                  <option value="liters">Litros</option>
                </Select>
              )}
            </Field>
            <Field label="Conservación" required>
              {(id) => (
                <Select id={id} value={storage} onChange={(ev) => setStorage(ev.target.value as Storage)}>
                  {Object.entries(STORAGE).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Vencimiento" hint="Si corresponde.">{(id) => <Input id={id} type="date" value={expiry} onChange={(ev) => setExpiry(ev.target.value)} />}</Field>
          </div>
        </Card>
        <div className="flex flex-col gap-4">
          <Card title="Retiro">
            <div className="flex flex-col gap-3">
              <Field label="Fecha de retiro" required>{(id) => <Input id={id} type="date" value={date} onChange={(ev) => setDate(ev.target.value)} />}</Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Desde" required>{(id) => <Input id={id} type="time" value={from} onChange={(ev) => setFrom(ev.target.value)} />}</Field>
                <Field label="Hasta" required>{(id) => <Input id={id} type="time" value={to} onChange={(ev) => setTo(ev.target.value)} />}</Field>
              </div>
              <Field label="Tipo">
                {(id) => (
                  <Select id={id} value={kind} onChange={(ev) => setKind(ev.target.value as "one_off" | "recurring")}>
                    <option value="one_off">Oferta puntual</option>
                    <option value="recurring">Recolección habitual</option>
                  </Select>
                )}
              </Field>
              {kind === "recurring" && <Field label="Frecuencia">{(id) => <Input id={id} value={recurrence} onChange={(ev) => setRecurrence(ev.target.value)} placeholder="Ej.: Martes y viernes" />}</Field>}
            </div>
          </Card>
          <Card title="Canal">
            <div className="flex flex-col gap-3">
              <Field label="Canal por el que llegó" required>
                {(id) => (
                  <Select id={id} value={channel} onChange={(ev) => setChannel(ev.target.value)}>
                    {CHANNELS.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label="Referencia" hint="Mensaje, mail o persona que avisó, para conservar el rastro.">
                {(id) => <Textarea id={id} rows={2} value={reference} onChange={(ev) => setReference(ev.target.value)} />}
              </Field>
            </div>
          </Card>
        </div>
      </div>
      {error && (
        <div className="mt-4">
          <Notice tone="error">{error}</Notice>
        </div>
      )}
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <Button variant="text" onClick={() => router.push("/ofertas")}>
          Cancelar
        </Button>
        <Button onClick={submit}>Registrar oferta</Button>
      </div>
    </>
  );
}

function nextOfferId(current: number) {
  return `OF-${String(current + 1).padStart(4, "0")}`;
}
