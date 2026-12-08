import { useState } from "react";
import { Icon, type SymbolName } from "./Icon";
import { environmentAt, snapshot, type Site, type Row, type Tables } from "./model";
import { count, pct, labels, colors, statuses, when, num, filterRows, paired, type Filters } from "./analysis";

export function Metrics({ rows }: { rows: Row[] }) {
  const c = count(rows);
  function card(name: SymbolName, label: string, v: string | number, caption: string, ratio?: number) {
    return (
      <article className={"panel metric " + name}>
        <span className="metricIcon">
          <Icon name={name} size={21} />
        </span>
        <h2>{label}</h2>
        <strong>{v}</strong>
        {ratio != null && (
          <span className="smallBar" aria-hidden>
            <i style={{ width: ratio * 100 + "%" }} />
          </span>
        )}
        <p>{caption}</p>
      </article>
    );
  }
  return (
    <div className="metrics">
      {card(
        "children",
        "Niños vinculados",
        c.n,
        `${c.sites} ${c.sites === 1 ? "comedor" : "comedores"} con niños al corte`,
      )}
      {card("households", "Hogares vinculados", c.h, "Contados una sola vez")}
      {card(
        "measure",
        "Evaluación vigente",
        pct(c.assessed, c.n),
        `${c.assessed} de ${c.n} niños · 90 días`,
        c.n ? c.assessed / c.n : 0,
      )}
      {card(
        "survey",
        "Encuesta vigente",
        pct(c.surveyed, c.h),
        `${c.surveyed} de ${c.h} hogares · 180 días`,
        c.h ? c.surveyed / c.h : 0,
      )}
    </div>
  );
}

export function Ring({
  rows,
  open,
  publicOnly,
}: {
  rows: Row[];
  open?: (status: string) => void;
  publicOnly?: boolean;
}) {
  const items = statuses
    .map((status) => ({ status, n: rows.filter((r) => r.assessmentStatus === status).length }))
    .filter((x) => x.n);
  const follow = rows.length - count(rows).assessed;
  return (
    <section className="panel ringPanel">
      <div className="boxhead">
        <h2>Evaluación antropométrica</h2>
        <span className="subTag">90 días</span>
      </div>
      <div className="ringBody">
        <svg viewBox="0 0 152 152" aria-hidden="true" className="obsDonut">
          <circle r="62" cx="76" cy="76" fill="none" stroke="#e4ebeb" strokeWidth="17" />
          {items.map(({ n, status }, i) => {
            const start = (items.slice(0, i).reduce((t, x) => t + x.n, 0) * 100) / rows.length;
            const size = (100 * n) / rows.length;
            return (
              <circle
                key={status}
                cx="76"
                cy="76"
                r="62"
                pathLength="100"
                strokeDasharray={`${Math.max(size * 0.7, size - (items.length > 1 ? 0.9 : 0))} 100`}
                strokeDashoffset={-start}
                transform="rotate(-90 76 76)"
                fill="none"
                strokeWidth="17"
                stroke={colors[status]}
              />
            );
          })}
          <text x="76" y="79" textAnchor="middle" fill="#173b43" fontSize="37" fontWeight="700">
            {rows.length}
          </text>
          <text x="76" y="99" textAnchor="middle" fontSize="15" fill="#516973">
            {rows.length === 1 ? "niño" : "niños"}
          </text>
        </svg>
        <div className="legend">
          {items.map(({ n, status }) => {
            const label = (
              <>
                <i style={{ background: colors[status] }} />
                <span>{labels[status]}</span>
                <b>{n}</b>
              </>
            );
            return publicOnly || !open ? (
              <div key={status} style={{ display: "flex", alignItems: "center", gap: 11, padding: 4, fontSize: 15 }}>
                {label}
              </div>
            ) : (
              <button key={status} onClick={() => open(status)}>
                {label}
                <Icon name="right" size={13} />
              </button>
            );
          })}
        </div>
      </div>
      <div className="ringFooter">
        <Icon name="info" size={17} />
        <span>
          {rows.length
            ? follow
              ? `${follow} de ${rows.length} sin evaluación vigente en su comedor actual.`
              : "Todos tienen una evaluación vigente en su comedor."
            : "No hay niños vinculados en esta selección."}
        </span>
      </div>
    </section>
  );
}

function Bar({ n, d, purple = false }: { n: number; d: number; purple?: boolean }) {
  return (
    <div className={"barCell" + (purple ? " purple" : "")}>
      <span className="track">
        <i style={{ width: (d ? (n / d) * 100 : 0) + "%" }} />
      </span>
      <strong>{pct(n, d)}</strong>{" "}
      <span className="muted">
        {n}/{d}
      </span>
    </div>
  );
}

export function SiteList({ sites, rows, open }: { sites: Site[]; rows: Row[]; open: (id: string) => void }) {
  return (
    <section className="panel">
      <div className="boxhead">
        <h2>Cobertura por comedor</h2>
        <span className="muted">
          {sites.length} {sites.length === 1 ? "sede" : "sedes"}
        </span>
      </div>
      <div className="tableWrap">
        <table className="dataTable">
          <thead>
            <tr>
              <th>Comedor</th>
              <th>Niños</th>
              <th>Hogares</th>
              <th>Evaluación · 90 días</th>
              <th>Encuesta · 180 días</th>
              <th>
                <span className="sr-only">Ficha</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {sites.map((s) => {
              const c = count(rows.filter((r) => r.site.dining_site_id === s.dining_site_id));
              return (
                <tr key={s.dining_site_id}>
                  <td>
                    <button className="textLink" onClick={() => open(s.dining_site_id)}>
                      {s.site_name}
                    </button>
                  </td>
                  <td>{c.n}</td>
                  <td>{c.h}</td>
                  <td>
                    <Bar n={c.assessed} d={c.n} />
                  </td>
                  <td>
                    <Bar n={c.surveyed} d={c.h} purple />
                  </td>
                  <td>
                    <button onClick={() => open(s.dining_site_id)} aria-label={"Abrir ficha de " + s.site_name}>
                      <Icon name="right" size={16} />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="footNote">
        Cada hogar cuenta una vez en cada sede y una sola vez en el total de la red. El guion indica que no hay
        población para calcular el porcentaje.
      </p>
    </section>
  );
}

function SiteCoverage({ rows, date }: { rows: Row[]; date: string }) {
  const totals = count(rows);
  return (
    <section className="panel">
      <div className="boxhead">
        <h2>Cobertura al {when(date)}</h2>
      </div>
      <div className="envGrid">
        {[
          { label: "Evaluación vigente · 90 días", unit: "niños", n: totals.assessed, d: totals.n, color: "#0b8978" },
          { label: "Encuesta vigente · 180 días", unit: "hogares", n: totals.surveyed, d: totals.h, color: "#756abb" },
        ].map(({ label, unit, n, d, color }) => (
          <div key={unit}>
            <h3>{label}</h3>
            <strong>{pct(n, d)}</strong>
            <p>
              {d ? `${n} de ${d} ${d === 1 ? (unit === "niños" ? "niño" : "hogar") : unit}` : `Sin ${unit} vinculados`}
            </p>
            {d > 0 && (
              <div className="barCell" aria-hidden="true" style={{ marginTop: 10 }}>
                <span className="track" style={{ width: "100%", height: 9, background: "#dce5e5" }}>
                  <i style={{ width: (n / d) * 100 + "%", background: color }} />
                </span>
              </div>
            )}
          </div>
        ))}
      </div>
      <p className="footNote">Los totales corresponden a los filtros elegidos. Cada hogar se cuenta una sola vez.</p>
    </section>
  );
}

export function SiteDetail({
  tables,
  site,
  rows,
  date,
  child,
  close,
  publicOnly,
}: {
  tables: Tables;
  site: Site;
  rows: Row[];
  date: string;
  child?: (id: string) => void;
  close: () => void;
  publicOnly?: boolean;
}) {
  const id = site.dining_site_id,
    current = rows.filter((r) => r.site.dining_site_id === id);
  const env = environmentAt(tables, id, date);
  return (
    <>
      <section className="panel">
        <div className="boxhead">
          <h2>{site.site_name}</h2>
          <button className="textLink" onClick={close}>
            <Icon name="back" size={17} /> Listado de comedores
          </button>
        </div>
        {publicOnly ? (
          <p className="footNote">Sede ficticia · Sin coordenadas verificadas</p>
        ) : (
          <p className="footNote">
            Sede {id} · Organización {site.organization_id ?? "sin identificar"} · Sin coordenadas verificadas · CRM sin
            conexión
          </p>
        )}
      </section>
      {publicOnly ? <SiteCoverage rows={current} date={date} /> : <Metrics rows={current} />}
      {!publicOnly && (
        <section className="panel">
          <div className="boxhead">
            <h2>Padrón al {when(date)}</h2>
          </div>
          {!current.length ? (
            <p className="footNote">No hay niños vinculados para esta selección.</p>
          ) : (
            <div className="tableWrap">
              <table className="dataTable">
                <thead>
                  <tr>
                    <th>Ficha</th>
                    <th>Hogar</th>
                    <th>Última evaluación</th>
                    <th>Estado al corte</th>
                  </tr>
                </thead>
                <tbody>
                  {current.map((r) => (
                    <tr key={r.child.child_id}>
                      <td>
                        <button className="textLink" onClick={() => child?.(r.child.child_id)}>
                          {r.child.child_id}
                        </button>
                      </td>
                      <td>{r.householdId ?? "—"}</td>
                      <td>{when(r.assessment?.assessment_date_raw)}</td>
                      <td>{labels[r.assessmentStatus]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
      <section className="panel">
        <div className="boxhead">
          <h2>Entorno del comedor</h2>
          <span className="subTag">Radio de 1 km</span>
        </div>
        <div className="envGrid">
          {env.map((e) => (
            <div key={e.environment_record_id}>
              <h3>
                {e.indicator_code === "NDVI_MEAN" ? "Índice de vegetación (NDVI)" : "Temperatura de la superficie"}
              </h3>
              <strong>
                {num(e.value)} {e.indicator_code === "LST_MEAN_C" ? "°C" : ""}
              </strong>
              <p>
                {when(e.period_start)} – {when(e.period_end)} · disponible desde {when(e.available_at?.slice(0, 10))}
              </p>
              {!publicOnly && (
                <small>
                  {e.source_dataset} · {e.source_version} · {e.spatial_support_id}
                </small>
              )}
            </div>
          ))}
        </div>
        <p className="footNote">
          {!env.length ? "Sin indicadores ambientales elegibles. " : ""}Datos sintéticos del entorno de la sede. No
          describen el domicilio de los niños ni la temperatura del aire.
        </p>
      </section>
    </>
  );
}

export function Trends({
  tables,
  rows,
  date,
  filters,
  publicOnly,
}: {
  tables: Tables;
  rows: Row[];
  date: string;
  filters: Filters;
  publicOnly?: boolean;
}) {
  const [first, setFirst] = useState("2026-05-19");
  const [selection, setMode] = useState<"cuts" | "children" | "households">("cuts");
  const mode = publicOnly ? "cuts" : selection;
  const start = first < date ? first : new Date(Date.parse(date) - 180 * 86400000).toISOString().slice(0, 10);
  const pairs = mode === "cuts" ? [] : paired(filterRows(snapshot(tables, start), filters), rows, mode);
  const children = mode === "children",
    unit = children ? "niños" : "hogares";
  const dates = [start];
  for (let m = 1; m <= 6; m++) {
    const midpoint = new Date(
      Math.round((Date.parse(start) + ((Date.parse(date) - Date.parse(start)) * m) / 6) / 86400000) * 86400000,
    )
      .toISOString()
      .slice(0, 10);
    if (!dates.includes(midpoint)) dates.push(midpoint);
  }
  return (
    <section className="panel">
      <div className="boxhead">
        <h2>{publicOnly ? "Cortes sucesivos" : "Comparación temporal"}</h2>
        <label className="dateCtrl">
          Desde{" "}
          <input
            type="date"
            value={start}
            max={new Date(Date.parse(date) - 86400000).toISOString().slice(0, 10)}
            onChange={(e) => {
              if (e.target.value && e.target.validity.valid) setFirst(e.target.value);
            }}
          />
        </label>
      </div>
      {!publicOnly && (
        <div className="switches">
          {(["cuts", "children", "households"] as const).map((k, i) => (
            <button key={k} aria-pressed={mode === k} onClick={() => setMode(k)}>
              {["Cortes sucesivos", "Mismos niños", "Mismos hogares"][i]}
            </button>
          ))}
        </div>
      )}
      <p className="footNote">
        {when(start)} – {when(date)} · Los filtros se aplican en cada corte.{" "}
        {mode === "cuts"
          ? "La población puede cambiar. Cada barra muestra cobertura al corte, sin interpolar mediciones."
          : "Se comparan solo IDs con dos eventos distintos, vigentes en sus respectivos cortes. Se exige el mismo protocolo y posición de medición, o la misma versión de encuesta."}
      </p>
      {mode === "cuts" ? (
        <div className="tableWrap">
          <table className="dataTable">
            <thead>
              <tr>
                <th>Corte</th>
                <th>Niños</th>
                <th>Hogares</th>
                <th>Evaluación · 90 días</th>
                <th>Encuesta · 180 días</th>
              </tr>
            </thead>
            <tbody>
              {dates.map((day) => {
                const c = count(filterRows(snapshot(tables, day), filters));
                return (
                  <tr key={day}>
                    <td>{when(day)}</td>
                    <td>{c.n}</td>
                    <td>{c.h}</td>
                    <td>
                      <Bar n={c.assessed} d={c.n} />
                    </td>
                    <td>
                      <Bar n={c.surveyed} d={c.h} purple />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          <p className="pairSummary">
            <strong>{pairs.length}</strong> de {children ? rows.length : count(rows).h} {unit} del último corte con dos
            observaciones comparables.
          </p>
          {pairs.length > 0 && (
            <div className="tableWrap">
              <table className="dataTable">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Primer evento</th>
                    <th>Segundo evento</th>
                    <th>Días</th>
                    <th>{children ? "Peso (kg)" : "Integrantes"}</th>
                    <th>{children ? "Talla (cm)" : "Habitaciones para dormir"}</th>
                  </tr>
                </thead>
                <tbody>
                  {pairs.map(({ id, a, b, from, to, days }) => (
                    <tr key={id}>
                      <td>{id}</td>
                      <td>{when(from)}</td>
                      <td>{when(to)}</td>
                      <td>{days}</td>
                      <td>
                        {[a, b]
                          .map((r) => num(children ? r.assessment?.weight_kg : r.survey?.household_size))
                          .join(" → ")}
                      </td>
                      <td>
                        {[a, b]
                          .map((r) => num(children ? r.assessment?.length_height_cm : r.survey?.sleeping_rooms_count))
                          .join(" → ")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
      <p className="footNote">
        Comparación descriptiva. Estas diferencias no permiten inferir un efecto de las entregas ni una mejora
        nutricional.
      </p>
    </section>
  );
}
