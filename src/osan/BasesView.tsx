"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AtlasMap } from "./AtlasMap";
import type { Member, Variable } from "./bases";
import a from "./atlas.module.css";
import s from "./bases.module.css";

type Base = { id: number; name: string; at: string; total: number; located: number; variables: Variable[] };
type Value = string | number | null;
type Row = { n: number; lat: number; lng: number; value: Value };
type Fact = { label: string; dimension: string; value: Value };

const scale = ["#91cee0", "#51adca", "#3f7aa9", "#473d8c"];
const palette = ["#087564", "#a13654", "#7550aa", "#e6a019", "#29689e", "#547722", "#975128"];
const OTHER = "#5b6b78";
const EMPTY = "#c5ccd4";
const show = (x: number) => x.toLocaleString("es-AR", { maximumFractionDigits: 2 });

async function api(query = "", init?: RequestInit) {
  const response = await fetch("/api/osan/bases" + query, { cache: "no-store", ...init });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Error(data.error ?? "No se pudo completar la operación.");
  return data;
}

const send = (method: string, body: object): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

// Signs in, or sets the password when the page was opened from an access link.
function Access({ onDone }: { onDone: () => void }) {
  const [link] = useState(() => location.hash.match(/^#acceso=(invite|recovery)\.(\w+)$/));
  const [error, setError] = useState("");
  return (
    <form
      className={s.controls}
      onSubmit={(e) => {
        e.preventDefault();
        const form = Object.fromEntries(new FormData(e.currentTarget));
        api("/session", send("POST", link ? { ...form, type: link[1], token: link[2] } : form))
          .then(() => {
            history.replaceState(null, "", location.pathname);
            onDone();
          })
          .catch((x) => setError(x.message));
      }}
    >
      <p className={s.note}>
        {link
          ? "Elegí una contraseña de al menos 10 caracteres para activar tu acceso."
          : "El acceso es por invitación. Ingresá con el correo y la contraseña de tu cuenta."}
      </p>
      <div className={s.row}>
        {!link && <input name="email" type="email" required autoComplete="username" placeholder="Correo" aria-label="Correo" />}
        <input name="password" type="password" required minLength={10} autoComplete={link ? "new-password" : "current-password"} placeholder="Contraseña" aria-label="Contraseña" />
        <button className={s.upload}>{link ? "Guardar contraseña y entrar" : "Ingresar"}</button>
      </div>
      {error && <p className={s.error} role="alert">{error}</p>}
    </form>
  );
}

// Second step of every sign-in. The first time it shows the QR to enrol an authenticator app.
function SecondFactor({ enroll, onDone }: { enroll: boolean; onDone: () => void }) {
  const [setup, setSetup] = useState<{ qr: string; secret: string }>();
  const [error, setError] = useState("");
  useEffect(() => {
    if (enroll)
      api("/session", send("POST", { enroll: true }))
        .then(setSetup)
        .catch((x) => setError(x.message));
  }, [enroll]);
  return (
    <form
      className={s.controls}
      onSubmit={(e) => {
        e.preventDefault();
        api("/session", send("POST", { code: new FormData(e.currentTarget).get("code") }))
          .then(onDone)
          .catch((x) => setError(x.message));
      }}
    >
      <p className={s.note}>
        {enroll
          ? "Para terminar, escaneá el código con una app de autenticación (Google Authenticator, Authy, 1Password u otra) e ingresá los 6 dígitos que muestra. Se piden en cada ingreso."
          : "Ingresá los 6 dígitos de tu app de autenticación."}
      </p>
      {setup && (
        <div className={s.row}>
          {/* eslint-disable-next-line @next/next/no-img-element -- inline QR from the server */}
          <img src={setup.qr} alt="Código QR para la app de autenticación" width={180} height={180} />
          <span className={s.note}>Si no podés escanear, cargá esta clave a mano: <code>{setup.secret}</code></span>
        </div>
      )}
      <div className={s.row}>
        <input name="code" required inputMode="numeric" pattern="[0-9 ]{6,7}" autoComplete="one-time-code" placeholder="Código de 6 dígitos" aria-label="Código de 6 dígitos" />
        <button className={s.upload}>Verificar</button>
      </div>
      {error && <p className={s.error} role="alert">{error}</p>}
    </form>
  );
}

type Entry = { at: string; email: string; action: string; base: number | null; detail: string };

function AccessLog() {
  const [log, setLog] = useState<Entry[]>();
  return (
    <details className={s.controls} onToggle={(e) => e.currentTarget.open && api("/log").then(setLog).catch(() => setLog([]))}>
      <summary>Registro de accesos</summary>
      <ul className={s.note}>
        {log?.map((l, i) => (
          <li key={i}>
            {new Date(l.at).toLocaleString("es-AR")} · {l.email} · {l.action}
            {l.base === null ? "" : ` · base ${l.base}`} {l.detail}
          </li>
        ))}
      </ul>
    </details>
  );
}

function Invite({ me }: { me: string }) {
  const [made, setMade] = useState<{ email: string; link: string }>();
  const [error, setError] = useState("");
  const [users, setUsers] = useState<{ id: string; email: string; role: string }[]>([]);
  const list = useCallback(
    () =>
      api("/users")
        .then(setUsers)
        .catch((x) => setError(x.message)),
    [],
  );
  useEffect(() => {
    list();
  }, [list]);
  return (
    <form
      className={s.controls}
      onSubmit={(e) => {
        e.preventDefault();
        setError("");
        api("/users", send("POST", Object.fromEntries(new FormData(e.currentTarget))))
          .then(setMade)
          .then(list)
          .catch((x) => setError(x.message));
      }}
    >
      <div className={s.row}>
        <strong>Dar acceso</strong>
        <input name="email" type="email" required placeholder="Correo de la persona" aria-label="Correo de la persona" />
        <select name="role" aria-label="Rol">
          <option value="lector">Lector: solo consulta</option>
          <option value="admin">Admin: sube, quita y da acceso</option>
        </select>
        <button className={s.chip}>Generar enlace</button>
      </div>
      {made && (
        <div className={s.row}>
          <input readOnly aria-label={"Enlace de acceso para " + made.email} value={made.link} onFocus={(e) => e.target.select()} style={{ flex: "1 1 320px" }} />
          <span className={s.note}>Enviá este enlace a {made.email} por un canal privado. Sirve una sola vez y vence pronto. Si la persona ya tenía acceso, deberá elegir contraseña y enrolar de nuevo su segundo factor.</span>
        </div>
      )}
      {error && <p className={s.error} role="alert">{error}</p>}
      <ul className={s.note}>
        {users.map((u) => (
          <li key={u.id} className={s.row}>
            {u.email} · {u.role}
            {u.email !== me && (
              <button
                type="button"
                className={s.chip}
                onClick={() =>
                  confirm(`¿Quitar el acceso de ${u.email}? Se borra su cuenta.`) &&
                  api("/users?user=" + u.id, { method: "DELETE" })
                    .then(list)
                    .catch((x) => setError(x.message))
                }
              >
                Quitar acceso
              </button>
            )}
          </li>
        ))}
      </ul>
    </form>
  );
}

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

export function Bases() {
  // undefined while asking, null without a session.
  const [me, setMe] = useState<Pick<Member, "email" | "role"> & { mfa: "ok" | "verify" | "enroll" } | null>();
  const [bases, setBases] = useState<Base[]>();
  const [error, setError] = useState("");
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
      api()
        .then(setBases)
        .catch((e) => setError(e.message)),
    [],
  );
  const enter = useCallback(
    () =>
      api("/session")
        .then(setMe)
        .catch(() => setMe(null)),
    [],
  );
  useEffect(() => {
    enter();
  }, [enter]);
  const ready = me?.mfa === "ok";
  useEffect(() => {
    if (ready) refresh();
  }, [ready, refresh]);
  const admin = ready && me.role === "admin";
  useEffect(() => {
    if (!base || !variable) return;
    let stale = false;
    api(`?base=${base.id}&variable=${variable.id}`)
      .then((data) => stale || setRows(data))
      .catch((e) => setError(e.message));
    return () => {
      stale = true;
    };
  }, [base, variable]);
  useEffect(() => {
    if (!base || selected === null) return;
    let stale = false;
    api(`?base=${base.id}&point=${selected}`)
      .then((data) => stale || setFacts(data))
      .catch((e) => setError(e.message));
    return () => {
      stale = true;
    };
  }, [base, selected]);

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
      const made = await api("?name=" + encodeURIComponent(file.name), {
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
    await api("?base=" + b.id, { method: "DELETE" }).catch((e) => setError(e.message));
    setSelected(null);
    refresh();
  }

  return (
    <main className={a.atlas + " " + s.page}>
      <div className={s.head}>
        <div>
          <h1>Bases del estudio</h1>
          <p className={s.note}>
            Datos reales, con acceso por invitación. Al ingresar un archivo se descartan identificadores y texto libre, y
            cada vivienda se desplaza entre 200 y 300 m. El archivo original no se guarda y no hay exportación.
          </p>
        </div>
        {me && (
          <div className={s.row}>
            <span className={s.note}>{me.email} · {me.role}</span>
            {admin && (
              <label className={s.upload}>
                {busy ? "Procesando…" : "Subir base (CSV)"}
                <input type="file" accept=".csv,text/csv" disabled={busy} onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} />
              </label>
            )}
            <button className={s.chip} onClick={() => api("/session", { method: "DELETE" }).finally(() => { setBases(undefined); setMe(null); })}>
              Salir
            </button>
          </div>
        )}
      </div>
      {me === null && <Access onDone={enter} />}
      {me && !ready && <SecondFactor enroll={me.mfa === "enroll"} onDone={enter} />}
      {admin && <Invite me={me.email} />}
      {admin && <AccessLog />}
      {error && <p className={s.error} role="alert">{error}</p>}
      {ready && bases && !bases.length && <p className={s.note}>Todavía no hay bases cargadas.</p>}
      {ready && base && (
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
            {admin && <button className={s.chip} onClick={() => remove(base)}>Quitar esta base</button>}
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
    </main>
  );
}
