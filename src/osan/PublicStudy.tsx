"use client";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { StudyOverlay, type StudyMapState } from "./StudyOverlay";
import type { StudyBase } from "./studyLayers";

// What the open endpoint publishes: the bases an admin chose, and whether the simulated
// Atlas is shown too.
export type PublicView = { bases: StudyBase[]; atlas: boolean };

// `view` is undefined while asking and null when the endpoint does not answer. No endpoint, no request.
export function usePublicView(endpoint: string | null) {
  const source = useMemo(
    () => async (path: string): Promise<unknown> => {
      const query = path.includes("?") ? path.slice(path.indexOf("?")) : "";
      const response = await fetch(`${endpoint}${query}`, { cache: "no-store" });
      if (!response.ok) throw new Error("Vista pública no disponible");
      return response.json();
    },
    [endpoint],
  );
  const [view, setView] = useState<PublicView | null>();
  useEffect(() => {
    if (!endpoint) return;
    let cancelled = false;
    source("/bases")
      .then((data) => {
        const d = data as { bases?: unknown; atlas?: unknown } | null;
        if (!Array.isArray(d?.bases)) throw new Error("Respuesta inválida");
        if (!cancelled) setView({ bases: d.bases as StudyBase[], atlas: d.atlas !== false });
      })
      .catch(() => {
        if (!cancelled) setView(null);
      });
    return () => {
      cancelled = true;
    };
  }, [endpoint, source]);
  return { view, source };
}

// The notice and the published layers. Without `renderMap` the layers get a map of their own.
export function PublicStudy({
  view,
  source,
  storageKey,
  renderMap,
}: {
  view: PublicView | null | undefined;
  source: (path: string) => Promise<unknown>;
  storageKey: string;
  renderMap?: (state: StudyMapState) => ReactNode;
}) {
  return (
    <>
      <p role="note" style={{ border: "1px solid #c9d6db", borderRadius: 10, background: "#f3f7f8", padding: "10px 14px", maxWidth: "80ch", margin: "0 0 16px" }}>
        <strong>Datos ofuscados.</strong> Para proteger a los hogares, cada punto está corrido de su ubicación real, más
        lejos donde hay menos registros, y el círculo marca la zona dentro de la cual está el hogar. Solo se muestran
        algunas variables. Los datos completos se pueden solicitar al equipo del Observatorio.
      </p>
      {view === null ? (
        <p role="status">Vista pública no disponible</p>
      ) : !view ? (
        <p>Cargando...</p>
      ) : view.bases.length === 0 ? (
        <p>No hay bases publicadas.</p>
      ) : (
        <StudyOverlay bases={view.bases} owner="publico" source={source} storageKey={storageKey} renderMap={renderMap} />
      )}
    </>
  );
}
