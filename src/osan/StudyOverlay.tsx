"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AtlasMap } from "./AtlasMap";
import { api } from "./session";
import { layerKey, mapLayer, parsePointKey } from "./studyLayers";
import type { LayerSpec, StudyBase, StudyRow } from "./studyLayers";
import s from "./bases.module.css";
export type StudyMapState = { points: readonly import("./mapGroups").AtlasPoint[]; extent: readonly import("./mapGroups").AtlasPoint[]; colors: readonly string[]; selectedId: string | null; onSelect: (id: string) => void; clearSelection: () => void };
type Choice = { search: string; hidden: string[]; variableId: number | null };
type Prefs = { owner: string; choices: Record<string, Choice>; layers: LayerSpec[]; next: number };
type Result = { rows: StudyRow[]; error?: string };
type Fact = { label: string; dimension: string; value: string | number | null };
const defaultStorageKey = "osan-study-overlay-v1";
const blankChoice = (): Choice => ({ search: "", hidden: [], variableId: null });
const blankPrefs = (owner: string): Prefs => ({ owner, choices: {}, layers: [], next: 1 });
function readPrefs(owner: string, bases: StudyBase[], storageKey: string): Prefs {
  try {
    const raw = JSON.parse(sessionStorage.getItem(storageKey) ?? "null");
    if (!raw || raw.owner !== owner) return blankPrefs(owner);
    const choices: Record<string, Choice> = {};
    for (const b of bases) {
      const c = raw.choices?.[b.id];
      choices[b.id] = { search: typeof c?.search === "string" ? c.search.slice(0, 200) : "", hidden: Array.isArray(c?.hidden) ? c.hidden.filter((d: unknown) => typeof d === "string" && b.variables.some((v) => v.dimension === d)) : [], variableId: b.variables.some((v) => v.id === c?.variableId) ? c.variableId : null };
    }
    const layers: LayerSpec[] = [];
    const seen = new Set<string>();
    for (const l of Array.isArray(raw.layers) ? raw.layers : []) {
      const b = bases.find((item) => item.id === l?.baseId);
      if (!b || !b.variables.some((v) => v.id === l.variableId) || !Number.isSafeInteger(l.number) || l.number < 1 || l.number > 999 || typeof l.visible !== "boolean") continue;
      const key = layerKey(l.baseId, l.variableId);
      if (seen.has(key) || layers.some((item) => item.number === l.number) || layers.length >= 8) continue;
      seen.add(key);
      layers.push({ baseId: b.id, variableId: l.variableId, number: l.number, visible: l.visible });
    }
    return { owner, choices, layers, next: Math.max(1, ...layers.map((l) => l.number + 1)) };
  } catch { return blankPrefs(owner); }
}
export function StudyOverlay({ bases, owner, source = api, storageKey = defaultStorageKey, renderMap }: { bases: StudyBase[]; owner: string; source?: (path: string) => Promise<unknown>; storageKey?: string; renderMap?: (state: StudyMapState) => import("react").ReactNode }) {
  const [prefs, setPrefs] = useState<Prefs>(() => blankPrefs(owner));
  const [loadedFor, setLoadedFor] = useState<{ owner: string; storageKey: string; bases: StudyBase[] } | null>(null); const loaded = loadedFor?.owner === owner && loadedFor?.storageKey === storageKey && loadedFor?.bases === bases;
  const [selected, setSelected] = useState<string | null>(null);
  const [batch, setBatch] = useState<{ key: string; results: Record<string, Result> }>({ key: "", results: {} });
  const [details, setDetails] = useState<{ id: string; facts: Fact[]; error?: string }>({ id: "", facts: [] });
  useEffect(() => { setPrefs(readPrefs(owner, bases, storageKey)); setLoadedFor({ owner, storageKey, bases }); setSelected(null); }, [owner, bases, storageKey]);
  useEffect(() => { if (loaded && prefs.owner === owner) { try { sessionStorage.setItem(storageKey, JSON.stringify(prefs)); } catch {} } }, [loaded, owner, prefs, storageKey]);
  const valid = useMemo(() => prefs.layers.flatMap((layer) => { const base = bases.find((b) => b.id === layer.baseId); const variable = base?.variables.find((v) => v.id === layer.variableId); return base && variable ? [{ layer, base, variable }] : []; }), [bases, prefs.layers]);
  const batchKey = JSON.stringify([owner, valid.filter(({ layer }) => layer.visible).map(({ layer }) => [layer.baseId, layer.variableId, layer.number])]);
  useEffect(() => {
    if (!loaded || prefs.owner !== owner) return;
    let stale = false;
    const active = valid.filter(({ layer }) => layer.visible);
    Promise.all(active.map(async ({ layer }) => {
      const key = layerKey(layer.baseId, layer.variableId);
      try {
        const data: unknown = await source(`/bases?base=${layer.baseId}&variable=${layer.variableId}`);
        if (!Array.isArray(data)) throw new Error("Respuesta inválida");
        const rows: StudyRow[] = data.filter((r) => r && typeof r === "object");
        return [key, { rows }] as const;
      } catch (e) { return [key, { rows: [], error: e instanceof Error ? e.message : "No se pudo cargar" }] as const; }
    })).then((entries) => { if (!stale) setBatch({ key: batchKey, results: Object.fromEntries(entries) }); });
    return () => { stale = true; };
  }, [batchKey, loaded, owner, prefs.owner, valid, source]);
  const maps = useMemo(() => valid.map(({ layer, base, variable }) => { const result = loaded && prefs.owner === owner && batch.key === batchKey && layer.visible ? batch.results[layerKey(layer.baseId, layer.variableId)] : undefined; return { layer, base, variable, result, ...mapLayer(base, variable, layer, result?.rows ?? []) }; }), [valid, loaded, prefs.owner, owner, batch, batchKey]);
  const points = useMemo(() => maps.flatMap((m) => m.layer.visible ? m.points : []), [maps]);
  const colors = useMemo(() => [...new Set(maps.flatMap((m) => m.layer.visible ? m.legend.map((item) => item.color) : []))], [maps]);
  const extent = useMemo(() => {
    if (!points.length) return [];
    const range = (xs: number[]) => { const sorted = [...xs].sort((a, b) => a - b); return [sorted[Math.floor(sorted.length * 0.02)], sorted[Math.ceil(sorted.length * 0.98) - 1]]; };
    const [south, north] = range(points.map((p) => p.lat)); const [west, east] = range(points.map((p) => p.lng));
    return points.filter((p) => p.lat >= south && p.lat <= north && p.lng >= west && p.lng <= east);
  }, [points]);
  const detailToken = selected && points.some((p) => p.id === selected) ? selected : null;
  useEffect(() => {
    if (!detailToken) return;
    const parsed = parsePointKey(detailToken); if (!parsed) return;
    let stale = false;
    source(`/bases?base=${parsed.baseId}&point=${parsed.row}`).then((data) => { if (!stale) setDetails({ id: detailToken, facts: Array.isArray(data) ? data : [], error: Array.isArray(data) ? undefined : "Respuesta inválida" }); }).catch((e) => { if (!stale) setDetails({ id: detailToken, facts: [], error: e instanceof Error ? e.message : "No se pudo cargar" }); });
    return () => { stale = true; };
  }, [detailToken, source]);
  const select = useCallback((id: string) => { setDetails({ id: "", facts: [] }); setSelected((now) => now === id ? null : id); }, []);
  const changeChoice = (baseId: number, patch: Partial<Choice>) => setPrefs((p) => ({ ...p, choices: { ...p.choices, [baseId]: { ...(p.choices[baseId] ?? blankChoice()), ...patch } } }));
  const toggleDimension = (baseId: number, dimension: string) => setPrefs((p) => { const c = p.choices[baseId] ?? blankChoice(); const hidden = c.hidden.includes(dimension) ? c.hidden.filter((d) => d !== dimension) : [...c.hidden, dimension]; return { ...p, choices: { ...p.choices, [baseId]: { ...c, hidden } } }; });
  const addLayer = (base: StudyBase) => setPrefs((p) => {
    const variableId = p.choices[base.id]?.variableId;
    if (variableId == null || !base.variables.some((v) => v.id === variableId) || p.layers.length >= 8 || p.layers.some((l) => l.baseId === base.id && l.variableId === variableId)) return p;
    const number = p.next <= 999 && !p.layers.some((l) => l.number === p.next) ? p.next : Array.from({ length: 999 }, (_, i) => i + 1).find((n) => !p.layers.some((l) => l.number === n)) ?? 1;
    return { ...p, layers: [...p.layers, { baseId: base.id, variableId, number, visible: true }], next: number + 1 };
  });
  const setVisibility = (key: string, visible: boolean) => { setSelected(null); setPrefs((p) => ({ ...p, layers: p.layers.map((l) => layerKey(l.baseId, l.variableId) === key ? { ...l, visible } : l) })); };
  const removeLayer = (key: string) => { setSelected(null); setPrefs((p) => ({ ...p, layers: p.layers.filter((l) => layerKey(l.baseId, l.variableId) !== key) })); };
  const parsed = detailToken ? parsePointKey(detailToken) : null;
  const selectedMap = parsed ? maps.find((m) => m.layer.baseId === parsed.baseId && m.layer.variableId === parsed.variableId) : undefined;
  if (!loaded || prefs.owner !== owner) return <p>Cargando preferencias…</p>;
  return (
    <section>
    <h2>Superposición de capas</h2>
    <p>Seleccione una variable por base y agréguela al mapa. Puede encender o apagar cada capa sin perder la selección. Las preferencias se conservan durante esta sesión.</p>
    <div style={{ display: "flex", flexWrap: "wrap", gap: "1rem", marginBottom: "1rem" }}>
      {bases.map((base) => {
      const choice = prefs.choices[base.id] ?? blankChoice();
      const dimensions = [...new Set(base.variables.map((v) => v.dimension))];
      const options = base.variables.filter((v) => !choice.hidden.includes(v.dimension) && v.label.toLocaleLowerCase().includes(choice.search.toLocaleLowerCase()));
      const chosen = base.variables.find((v) => v.id === choice.variableId);
      const already = chosen && prefs.layers.some((l) => l.baseId === base.id && l.variableId === chosen.id);
      return (
        <fieldset key={base.id} className={s.controls} style={{ flex: "1 1 280px", minWidth: 0 }}>
        <legend style={{ fontWeight: 700, maxWidth: "100%", overflowWrap: "anywhere" }}>{base.name}</legend>
        <input type="search" aria-label={`Buscar variable en ${base.name}`} placeholder="Buscar variable" value={choice.search} onChange={(e) => changeChoice(base.id, { search: e.target.value })} />
        <details>
        <summary>Dimensiones del catálogo y la ficha</summary>
          {dimensions.map((d) => <label key={d} style={{ display: "block" }}><input type="checkbox" checked={!choice.hidden.includes(d)} onChange={() => toggleDimension(base.id, d)} /> {d}</label>)}
        </details>
        <select aria-label={`Variable de ${base.name}`} value={choice.variableId ?? ""} onChange={(e) => changeChoice(base.id, { variableId: e.target.value === "" ? null : Number(e.target.value) })}>
        <option value="">Seleccione una variable</option>
          {chosen && !options.some((v) => v.id === chosen.id) && <option value={chosen.id}>{chosen.label} (fuera del filtro)</option>}
          {options.map((v) => <option key={v.id} value={v.id}>{v.dimension} · {v.label}</option>)}
        </select>
        <button type="button" className={s.upload} style={{ opacity: !chosen || !!already || prefs.layers.length >= 8 ? 0.5 : 1 }} disabled={!chosen || !!already || prefs.layers.length >= 8} onClick={() => addLayer(base)}>Agregar al mapa</button>
        </fieldset>
        );
    })}
    </div>
    <div className={renderMap ? undefined : s.grid}>
    <div className={renderMap ? undefined : s.canvas}>
      {renderMap ? renderMap({ points, extent, colors, selectedId: detailToken, onSelect: select, clearSelection: () => setSelected(null) }) : <AtlasMap wide noun="registros" points={points} extent={extent} colors={colors} selectedId={detailToken} onSelect={select} />}
<p>Al acercar el mapa, el número de un punto de estudio identifica la capa. {renderMap ? "En los grupos, los números son comedores Atlas / marcas de estudio; una misma ficha puede aportar una marca por cada capa en la que aparece. Los registros no son hogares únicos y pueden combinar capas." : "Los grupos cuentan registros, no hogares únicos; pueden combinar capas."} Consulte cada leyenda por separado.</p>
    </div>
    <aside className={s.side}>
    <h2>Capas</h2>
      {!maps.length && <p>Agregue una o más variables para verlas juntas.</p>}
      {maps.map((m) => {
      const key = layerKey(m.layer.baseId, m.layer.variableId);
      return (
        <section key={key}>
        <h3><label><input type="checkbox" checked={m.layer.visible} onChange={(e) => setVisibility(key, e.target.checked)} /> Capa {m.layer.number}: {m.base.name} · {m.variable.label}</label></h3>
        <button type="button" className={s.chip} onClick={() => removeLayer(key)}>Quitar capa</button>
          {m.layer.visible && batch.key !== batchKey && <p>Cargando capa…</p>}
          {m.layer.visible && m.result?.error && <p role="alert">{m.result.error}</p>}
          {m.layer.visible && m.result && !m.result.error && <>
          <p>{m.points.length} registros geolocalizados en esta capa</p>
          <ul className={s.legend}>{m.legend.filter((item) => item.n > 0).map((item) => <li key={item.label}><i style={{ background: item.color }} /> {item.label} <span>{item.n}</span></li>)}</ul>
          </>}
        </section>
        );
    })}
      {selectedMap && parsed && <>
      <h2>Capa {selectedMap.layer.number} · {selectedMap.base.name} · Registro {parsed.row + 1}</h2>
        {details.id !== detailToken ? <p>Cargando ficha…</p> : details.error ? <p role="alert">{details.error}</p> : <ul>{details.facts.filter((f) => !((prefs.choices[selectedMap.base.id] ?? blankChoice()).hidden.includes(f.dimension))).map((f, i) => <li key={i}><strong>{f.label}:</strong> {f.value == null ? "Sin dato" : String(f.value)}</li>)}</ul>}
      </>}
    </aside>
    </div>
    </section>
    );
}

