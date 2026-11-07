"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useAppState } from "@/state/provider";
import type { LinkStatus } from "@/domain/types";
import { Card, Empty, PageHeader } from "@/components/ui";

// Leaflet touches `window` on import, so the map only loads in the browser.
const MapView = dynamic(() => import("@/components/MapView"), {
  ssr: false,
  loading: () => (
    <div role="status" className="flex h-[60vh] min-h-[360px] w-full items-center justify-center rounded-lg border border-crema-200 bg-crema-100 text-tinta-500">
      Cargando el mapa…
    </div>
  ),
});

type Filter = LinkStatus | "pickups" | "route";

const FILTERS: { key: Filter; label: string }[] = [
  { key: "active", label: "Organizaciones activas" },
  { key: "waiting", label: "En espera" },
  { key: "inactive", label: "Baja" },
  { key: "pickups", label: "Puntos de retiro" },
  { key: "route", label: "Ruta de hoy" },
];

export default function MapPage() {
  const { state: s } = useAppState();
  const params = useSearchParams();
  const focusId = params.get("organizacion") ?? params.get("punto") ?? undefined;
  const [show, setShow] = useState<Record<Filter, boolean>>({ active: true, waiting: true, inactive: true, pickups: true, route: true });

  const organizations = s.organizations.filter((o) => show[o.linkStatus]);
  const pickupPoints = show.pickups ? s.donors.flatMap((d) => d.pickupPoints.map((p) => ({ ...p, donorId: d.id, donorName: d.name }))) : [];
  const route = show.route ? s.routes.find((r) => r.date === s.today) : undefined;

  return (
    <>
      <PageHeader title="Mapa" subtitle="Organizaciones y puntos de retiro con coordenadas disponibles. Las paradas de hoy se muestran en el orden que armó el equipo." />

      <fieldset className="mb-3 flex flex-wrap gap-x-5">
        <legend className="mb-1 font-semibold text-tinta-700">Mostrar</legend>
        {FILTERS.map((f) => (
          <label key={f.key} className="flex min-h-11 items-center gap-2">
            <input type="checkbox" className="h-5 w-5" checked={show[f.key]} onChange={(ev) => setShow({ ...show, [f.key]: ev.target.checked })} /> {f.label}
          </label>
        ))}
      </fieldset>

      <MapView organizations={organizations} pickupPoints={pickupPoints} route={route} focusId={focusId} />

      <p className="mt-3 text-sm text-tinta-500">
        El orden de paradas lo arma el equipo. La propuesta no incluye optimización de rutas ni rastreo GPS.
        {show.route && !route && " Hoy no hay una ruta armada."}
      </p>

      <Card title="Listado" className="mt-5">
        {organizations.length === 0 ? (
          <Empty>No hay organizaciones para mostrar con estos filtros.</Empty>
        ) : (
          <ul className="flex flex-col gap-1">
            {organizations.map((o) => (
              <li key={o.id}>
                <Link href={`/organizaciones/${o.id}`} className="inline-block min-h-11 py-2 font-semibold text-verde-900 underline">
                  {o.name}
                </Link>
                <span className="text-tinta-500"> · {o.neighborhood}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
