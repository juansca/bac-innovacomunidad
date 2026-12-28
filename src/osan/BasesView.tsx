"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AtlasMap } from "./AtlasMap";
import { StudyOverlay } from "./StudyOverlay";
import type { Variable } from "./bases";
import { api, send, useSession } from "./session";
import a from "./atlas.module.css";
import s from "./bases.module.css";

// The real study data: reading the bases and, with permission, loading them. Signing in
// and managing access live elsewhere (session.tsx, UsersView.tsx).

type Base = { id: number; name: string; at: string; total: number; located: number; variables: Variable[]; published: number[] };
type Value = string | number | null;
type Row = { n: number; lat: number; lng: number; value: Value };
type Fact = { label: string; dimension: string; value: Value };

const scale = ["#91cee0", "#51adca", "#3f7aa9", "#473d8c"];
const palette = ["#087564", "#a13654", "#7550aa", "#e6a019", "#29689e", "#547722", "#975128"];
const OTHER = "#5b6b78";
const EMPTY = "#c5ccd4";
const show = (x: number) => x.toLocaleString("es-AR", { maximumFractionDigits: 2 });

// Quartiles for numbers. The seven most frequent answers for closed lists.
export function paint(kind: Variable["kind"], rows: readonly Row[]) {
  const filled = rows.filter((r) => r.value !== null);
  const count = (color: string, of: (v: Value) => string) => rows.filter((r) => of(r.value) === color).length;
  // Nothing to cut into quartiles while the layer loads.
  if (!filled.length) return { of: () => EMPTY, legend: [] };
  if (kind === "number") {
    const sorted = filled.map((r) => Number(r.value)).sort((x, y) => x - y);
    const cuts = [0.25, 0.5, 0.75].map((q) => sorted[Math.floor(q * sorted.length)]);
    const of = (v: Value) => (v === null ? EMPTY : scale[cuts.filter((c) => Number(v) >= c).length]);
    const labels = [`< ${show(cuts[0])}`, `${show(cuts[0])} a < ${show(cuts[1])}`, `${show(cuts[1])} a < ${show(cuts[2])}`, `≥ ${show(cuts[2])}`];
    return { of, legend: [...scale.map((color, i) => ({ color, label: labels[i] })), { color: EMPTY, label: "Sin dato" }].map((l) => ({ ...l, n: count(l.color, of) })) };
  }
  const tally = new Map<string, number>();
  for (const r of filled) tally.set(String(r.value), (tally.get(String(r.value)) ?? 0) + 1);
  const top = [...tally].sort((x, y) => y[1] - x[1]).slice(0, palette.length).map(([v]) => v);
  const of = (v: Value) => (v === null ? EMPTY : (palette[top.indexOf(String(v))] ?? OTHER));
  return {
    of,
    legend: [
      ...top.map((label, i) => ({ color: palette[i], label })),
      { color: OTHER, label: "Otras respuestas" },
      { color: EMPTY, label: "Sin dato" },
    ].map((l) => ({ ...l, n: count(l.color, of) })),
  };
}

// The admin marks, one by one, the variables the open view shows. Nothing is public until saved here.
function Publish({ base, onSaved }: { base: Base; onSaved: () => void }) {
  const [chosen, setChosen] = useState(base.published);
  const [state, setState] = useState("");
  const changed = chosen.length !== base.published.length || chosen.some((id) => !base.published.includes(id));
  async function save() {
    const ask = chosen.length
      ? `¿Publicar ${chosen.length} variables de «${base.name}»? Cualquier persona podrá verlas sin iniciar sesión.`
      : `¿Dejar de publicar «${base.name}»?`;
    if (!confirm(ask)) return;
    setState("Guardando…");
    try {
      await api("/bases?base=" + base.id, send("PUT", chosen));
      setState("");
      onSaved();
    } catch (e) {
      setState((e as Error).message);
    }
  }
  return (
    <details className={s.controls}>
      <summary>
        Vista pública · {base.name} ·{" "}
        {base.published.length ? `${base.published.length} de ${base.variables.length} variables publicadas` : "sin publicar"}
      </summary>
      <p className={s.note}>
        Solo las variables marcadas se ven en la vista pública, sin iniciar sesión y con cada punto corrido de su
        ubicación, más lejos donde hay menos registros. Sin ninguna marcada, la base no se publica.
      </p>
      {[...new Set(base.variables.map((v) => v.dimension))].map((d) => (
        <fieldset key={d}>
          <legend>{d}</legend>
          {base.variables.filter((v) => v.dimension === d).map((v) => (
            <label key={v.id} style={{ display: "block" }}>
              <input
                type="checkbox"
                checked={chosen.includes(v.id)}
                onChange={() => setChosen(chosen.includes(v.id) ? chosen.filter((id) => id !== v.id) : [...chosen, v.id])}
              />{" "}
              {v.label}
            </label>
          ))}
        </fieldset>
      ))}
      <div className={s.row}>
        <button className={s.upload} disabled={!changed} onClick={save}>Guardar publicación</button>
        {state && <span className={s.note} role="status">{state}</span>}
      </div>
    </details>
  );
}

// Whether the open view also draws the simulated Atlas. Off leaves only the published bases.
function AtlasSwitch() {
  const [on, setOn] = useState<boolean>();
  const [error, setError] = useState("");
  useEffect(() => {
    api("/public-study")
      .then((d) => setOn(d.atlas !== false))
      .catch((e) => setError(e.message));
  }, []);
  async function change() {
    const ask = on
      ? "¿Quitar los datos simulados del Atlas de la vista pública? Quedarán solo las bases publicadas."
      : "¿Mostrar también los datos simulados del Atlas en la vista pública?";
    if (!confirm(ask)) return;
    try {
      setOn((await api("/bases?atlas=" + (on ? 0 : 1), { method: "PUT" })).atlas);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <label className={s.note}>
      <input type="checkbox" checked={on ?? true} disabled={on === undefined} onChange={change} /> Mostrar también los
      datos simulados del Atlas en la vista pública {error && <span className={s.error} role="alert">{error}</span>}
    </label>
  );
}

export function Bases({ signIn }: { signIn: () => void }) { const { me, ready } = useSession(); return <BasesContent key={ready ? (me?.email ?? "anonymous") : "locked"} signIn={signIn} />; }
function BasesContent({ signIn }: { signIn: () => void }) {
  const { me, ready, may } = useSession();
  const load = may("cargar");
  const [bases, setBases] = useState<Base[]>();
  const [error, setError] = useState("");
  const [overlay, setOverlay] = useState(true);
  const [busy, setBusy] = useState(false);
  const [baseId, setBaseId] = useState<number>();
  const [variableId, setVariableId] = useState(0);
  const [hidden, setHidden] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [facts, setFacts] = useState<Fact[]>([]);

  const base = bases?.find((b) => b.id === baseId) ?? bases?.[0];
  const dims = useMemo(() => [...new Set(base?.variables.map((v) => v.dimension))], [base]);
  const options = useMemo(
    () =>
      (base?.variables ?? []).filter(
        (v) => !hidden.includes(v.dimension) && v.label.toLowerCase().includes(search.toLowerCase()),
      ),
    [base, hidden, search],
  );
  const variable = options.find((v) => v.id === variableId) ?? options[0];

  const refresh = useCallback(
    () =>
      api("/bases")
        .then(setBases)
        .catch((e) => setError(e.message)),
    [],
  );
  useEffect(() => {
    if (ready) refresh();
  }, [ready, refresh]);
  useEffect(() => {
    if (overlay || !base || !variable) return;
    let stale = false;
    api(`/bases?base=${base.id}&variable=${variable.id}`)
      .then((data) => stale || setRows(data))
      .catch((e) => setError(e.message));
    return () => {
      stale = true;
    };
  }, [base, variable, overlay]);
  useEffect(() => {
    if (overlay || !base || selected === null) return;
    let stale = false;
    api(`/bases?base=${base.id}&point=${selected}`)
      .then((data) => stale || setFacts(data))
      .catch((e) => setError(e.message));
    return () => {
      stale = true;
    };
  }, [base, selected, overlay]);

  const { points, legend, colors } = useMemo(() => {
    const { of, legend } = paint(variable?.kind ?? "category", variable ? rows : []);
    return {
      legend: legend.filter((l) => l.n),
      colors: legend.map((l) => l.color),
      points: (variable ? rows : []).map((r) => ({
        id: String(r.n),
        name: "Registro " + (r.n + 1),
        lat: r.lat,
        lng: r.lng,
        color: of(r.value),
        label: r.value === null ? "Sin dato" : String(r.value),
      })),
    };
  }, [rows, variable]);
  // Frame the central 96 % so one mistyped coordinate cannot zoom the map out to the ocean.
  const extent = useMemo(() => {
    const range = (xs: number[]) => {
      const sorted = [...xs].sort((x, y) => x - y);
      return [sorted[Math.floor(sorted.length * 0.02)], sorted[Math.ceil(sorted.length * 0.98) - 1]];
    };
    const [south, north] = range(points.map((p) => p.lat));
    const [west, east] = range(points.map((p) => p.lng));
    return points.filter((p) => p.lat >= south && p.lat <= north && p.lng >= west && p.lng <= east);
  }, [points]);
  const select = useCallback((id: string) => setSelected((now) => (now === id ? null : id)), []);

  async function upload(file?: File) {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const made = await api("/bases?name=" + encodeURIComponent(file.name), {
        method: "POST",
        headers: { "Content-Type": "text/csv" },
        body: file,
      });
      await refresh();
      setBaseId(made.id);
      setSelected(null);
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  }
  async function remove(b: Base) {
    if (!confirm(`¿Quitar «${b.name}»? No se puede deshacer.`)) return;
    await api("/bases?base=" + b.id, { method: "DELETE" }).catch((e) => setError(e.message));
    setSelected(null);
    refresh();
  }

  return (
    <>
      <header className={a.tools}>
        <div>
          <div className={a.location}>Gran Córdoba · Argentina</div>
          <h1>
            Bases del estudio
            <span>Datos reales · acceso restringido</span>
          </h1>
        </div>
        {load && (
          <label className={s.upload}>
            {busy ? "Procesando…" : "Subir base (CSV)"}
            <input type="file" accept=".csv,text/csv" disabled={busy} onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} />
          </label>
        )}
      </header>
      <section className={a.panel + " " + s.body} aria-label="Bases del estudio">
      <p className={s.note}>
        Al ingresar un archivo se descartan identificadores y texto libre, y cada vivienda se desplaza entre 200 y
        300 m. El archivo original no se guarda y no hay exportación.
      </p>
      {!ready && me !== undefined && (
        <div className={s.row}>
          <span className={s.note}>Estos datos se ven con la sesión iniciada. El resto del Observatorio es abierto.</span>
          <button className={s.upload} onClick={signIn}>Ingresar</button>
        </div>
      )}
      {error && <p className={s.error} role="alert">{error}</p>}
      {ready && bases && !bases.length && <p className={s.note}>Todavía no hay bases cargadas.</p>}
      {may("publicar") && <AtlasSwitch />}
      {may("publicar") && bases?.map((b) => <Publish key={b.id} base={b} onSaved={refresh} />)}
        {ready && me && bases && bases.length > 0 && <input type="button" className={s.upload} onClick={() => setOverlay((v) => !v)} value={overlay ? "Vista individual" : "Vista de capas"} />}
        {ready && me && bases && bases.length > 0 && overlay && <StudyOverlay owner={me.email} bases={bases} />}
        {ready && base && !overlay && (
        <>
          <div className={s.row} role="group" aria-label="Bases cargadas">
            {bases!.map((b) => (
              <button key={b.id} className={s.chip} aria-pressed={b.id === base.id} onClick={() => { setBaseId(b.id); setSelected(null); }}>
                {b.name}
              </button>
            ))}
            <span className={s.note}>
              {base.located} de {base.total} registros con ubicación · {base.variables.length} variables
            </span>
            {load && <button className={s.chip} onClick={() => remove(base)}>Quitar esta base</button>}
          </div>
          <div className={s.controls}>
            <div className={s.row} role="group" aria-label="Dimensiones visibles">
              {dims.map((d) => (
                <button
                  key={d}
                  className={s.chip}
                  aria-pressed={!hidden.includes(d)}
                  onClick={() => setHidden(hidden.includes(d) ? hidden.filter((x) => x !== d) : [...hidden, d])}
                >
                  {d} · {base.variables.filter((v) => v.dimension === d).length}
                </button>
              ))}
            </div>
            <div className={s.row}>
              <input type="search" placeholder="Buscar variable" aria-label="Buscar variable" value={search} onChange={(e) => setSearch(e.target.value)} />
              <select aria-label="Variable del mapa" value={variable?.id ?? ""} onChange={(e) => setVariableId(Number(e.target.value))}>
                {dims.filter((d) => options.some((v) => v.dimension === d)).map((d) => (
                  <optgroup key={d} label={d}>
                    {options.filter((v) => v.dimension === d).map((v) => (
                      <option key={v.id} value={v.id}>{v.label}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
          </div>
          <div className={s.grid}>
            <div className={s.canvas}>
              <AtlasMap wide noun="registros" points={points} extent={extent} colors={colors} selectedId={selected} onSelect={select} />
            </div>
            <aside className={s.side}>
              <h2>{variable?.label ?? "Sin variables visibles"}</h2>
              <ul className={s.legend}>
                {legend.map((l) => (
                  <li key={l.color}>
                    <i style={{ background: l.color }} /> {l.label} <span>{l.n}</span>
                  </li>
                ))}
              </ul>
              {selected !== null && (
                <>
                  <h2>Registro {Number(selected) + 1}</h2>
                  {dims.filter((d) => !hidden.includes(d)).map((d) => {
                    const own = facts.filter((f) => f.dimension === d);
                    return own.length ? (
                      <section key={d}>
                        <h2>{d}</h2>
                        <dl>
                          {own.map((f, i) => (
                            <div key={i}>
                              <dt>{f.label}</dt>
                              <dd>{String(f.value)}</dd>
                            </div>
                          ))}
                        </dl>
                      </section>
                    ) : null;
                  })}
                </>
              )}
            </aside>
          </div>
        </>
      )}
      </section>
    </>
  );
}
