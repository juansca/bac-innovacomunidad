"use client";
import { createElement, useEffect, useState } from "react";
import { StudyOverlay } from "@/osan/StudyOverlay";
import type { StudyBase } from "@/osan/studyLayers";
async function publicSource(path: string): Promise<unknown> { const query = path.includes("?") ? path.slice(path.indexOf("?")) : ""; const response = await fetch(`/api/osan/public-study${query}`, { cache: "no-store" }); if (!response.ok) throw new Error("Vista pública no disponible"); return response.json(); }
export default function VistaPublica() {
  const [bases, setBases] = useState<StudyBase[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { let cancelled = false; publicSource("/bases").then((data) => { if (!Array.isArray(data)) throw new Error("Respuesta inválida"); if (!cancelled) setBases(data as StudyBase[]); }).catch(() => { if (!cancelled) setError("Vista pública no disponible"); }); return () => { cancelled = true; }; }, []);
  return createElement("main", { style: { padding: 24, maxWidth: 1200, margin: "0 auto" } }, createElement("h1", { style: { fontSize: "1.75rem", fontWeight: 700, marginBottom: 16 } }, "OSAN · Vista pública de estudios"), error ? createElement("p", { role: "status" }, error) : bases === null ? createElement("p", null, "Cargando...") : bases.length === 0 ? createElement("p", null, "No hay bases publicadas.") : createElement(StudyOverlay, { bases, owner: "publico", source: publicSource, storageKey: "osan-vista-publica-v1" }));
}
