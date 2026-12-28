"use client";
import { createElement, useEffect, useMemo, useState } from "react";
import { StudyOverlay } from "./StudyOverlay";
import Observatory from "./Observatory";
import type { StudyBase } from "./studyLayers";
export function PublicStudyView({ endpoint, storageKey, note }: { endpoint: string; storageKey: string; note?: string }) {
  const source = useMemo(() => async (path: string): Promise<unknown> => { const query = path.includes("?") ? path.slice(path.indexOf("?")) : ""; const response = await fetch(`${endpoint}${query}`, { cache: "no-store" }); if (!response.ok) throw new Error("Vista pública no disponible"); return response.json(); }, [endpoint]);
  const [bases, setBases] = useState<StudyBase[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { let cancelled = false; setBases(null); setError(""); source("/bases").then((data) => { if (!Array.isArray(data)) throw new Error("Respuesta inválida"); if (!cancelled) setBases(data as StudyBase[]); }).catch(() => { if (!cancelled) setError("Vista pública no disponible"); }); return () => { cancelled = true; }; }, [source]);
  return createElement("main", { style: { padding: 24, maxWidth: "none", margin: "0 auto" } }, createElement("h1", { style: { fontSize: "1.75rem", fontWeight: 700, marginBottom: 16 } }, "OSAN · Vista pública de estudios"), note ? createElement("p", null, note) : null, <p role="note" style={{ border: "1px solid #c9d6db", borderRadius: 10, background: "#f3f7f8", padding: "10px 14px", maxWidth: "80ch", margin: "0 0 16px" }}><strong>Datos ofuscados.</strong> Para proteger a los hogares, cada punto está corrido de su ubicación real, más lejos donde hay menos registros, y el círculo marca la zona dentro de la cual está el hogar. Solo se muestran algunas variables. Los datos completos se pueden solicitar al equipo del Observatorio.</p>, error ? createElement("p", { role: "status" }, error) : bases === null ? createElement("p", null, "Cargando...") : bases.length === 0 ? createElement("p", null, "No hay bases publicadas.") : createElement(StudyOverlay, { bases, owner: "publico", source, storageKey, renderMap: (state: import("./StudyOverlay").StudyMapState) => <Observatory study={state} /> }), (error || !bases || bases.length === 0) ? <Observatory /> : null);
}
