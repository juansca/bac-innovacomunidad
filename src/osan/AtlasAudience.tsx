import { useState } from "react";
import Image from "next/image";
import { Icon, type SymbolName } from "./Icon";
import { atlasWaves, formatMetric, type AtlasMetric, type AtlasRow } from "./atlasSchema";
import { summarize } from "./atlasData";
import { count, paint } from "./atlasView";
import s from "./atlasTime.module.css";

export const views = {
  publico: [
    "Público",
    "Lectura general",
    "Qué significa el indicador y cuántos casos tienen dato.",
    "info",
    "Entender el indicador",
  ],
  "banco-demo": [
    "Banco",
    "Equipo del Banco",
    "Fichas individuales, registros pendientes por comedor y carga de prueba.",
    "sites",
    "Revisar faltantes",
  ],
  ministerio: [
    "Ministerio",
    "Gestión pública",
    "Comparación de localidades con sus denominadores para equipos de planificación.",
    "policy",
    "Comparar localidades",
  ],
} as const;
export type Audience = keyof typeof views;
export const sections = {
  actual: ["Situación actual", "map"],
  historia: ["Historia", "clock"],
  cruces: ["Cruces", "scatter"],
  modelado: ["Modelado", "model"],
  // Real study data. This section asks for sign-in; the others are open and synthetic.
  bases: ["Estudio", "database"],
} as const satisfies Record<string, [string, SymbolName]>;
// "usuarios" has its own header button, shown only with the permission.
export type Area = keyof typeof sections | "usuarios";
export function path(view: Audience, area: Area) {
  if (area === "actual") return "#" + view;
  return "#" + (view === "publico" ? "" : view + "/") + area;
}
export function route(hash: string) {
  const [first, second] = hash.slice(1).split("/");
  const view: Audience = first === "banco-demo" || first === "ministerio" ? first : "publico";
  const part = second || first;
  const area: Area =
    part === "historia" || part === "modelado" || part === "cruces" || part === "bases" || part === "usuarios" ? part : "actual";
  return { view, area };
}

export function OsanMark() {
  return <Image unoptimized src="/osan.svg" alt="" width={50} height={50} />;
}
export function PoweredBy() {
  return (
    <a className={s.powered} href="https://innovacomunidad.com/" target="_blank" rel="noreferrer">
      Powered by <strong>InnovaComunidad</strong>
    </a>
  );
}
export function Partners() {
  return (
    <div className={s.partners}>
      <span>Un proyecto de</span>
      <a href="https://bancodealimentoscba.org.ar/" target="_blank" rel="noreferrer">
        <Image unoptimized src="/banco.png" width={108} height={28} alt="Banco de Alimentos Córdoba" />
      </a>
      <b>e</b>
      <a href="https://innovacomunidad.com/" target="_blank" rel="noreferrer">
        <span>
          <Image unoptimized src="/innova.png" width={20} height={20} alt="" />
          <Image unoptimized src="/innova-name.png" width={119} height={12} alt="InnovaComunidad" />
        </span>
      </a>
    </div>
  );
}

export function ViewPicker({
  view,
  area,
  close,
  method,
}: {
  view: Audience;
  area: Area;
  close: () => void;
  method: () => void;
}) {
  return (
    <div className={s.viewPicker}>
      {(Object.keys(views) as Audience[]).map((v) => (
        <a key={v} href={path(v, area)} onClick={close} aria-current={v === view}>
          <Icon name={views[v][3]} size={21} />
          <div>
            <b>{views[v][1]}</b>
            <p>{views[v][2]}</p>
          </div>
          <Icon name={v === view ? "check" : "right"} />
        </a>
      ))}
      <p>
        Los tres perfiles de esta demo son abiertos. La situación actual, la historia, los cruces y el modelado se
        pueden consultar desde cualquiera de ellos.
      </p>
      <button onClick={method}>Método y fuentes</button>
      {view === "banco-demo" && <a href="#carga">Ir a la carga de prueba</a>}
    </div>
  );
}

export function ViewDetail({
  view,
  rows,
  metric,
  pick,
  reset,
  locality,
}: {
  view: Audience;
  rows: AtlasRow[];
  metric: AtlasMetric;
  pick: (id: string) => void;
  reset: () => void;
  locality: boolean;
}) {
  const [pending, setPending] = useState(true);
  const id = metric.id;
  if (view === "publico") {
    const r = summarize(rows).metrics[id];
    return (
      <div className={s.help}>
        <h3>{metric.label}</h3>
        <p>{metric.description}</p>
        <strong>{r.total ? formatMetric(metric, r.value) : "No aplica"}</strong>
        <p>
          {metric.unit === "%" && r.n > 0 ? count(r.sum) + " de " + count(r.n) : count(r.n)} {metric.base}{" "}
          incluidos. {count(r.total - r.n)} sin dato para este cálculo.
        </p>
        <p>
          El color del punto ubica al comedor en la escala de la leyenda. Los círculos con números agrupan puntos
          cercanos. Elegí uno para acercar el mapa.
        </p>
      </div>
    );
  }
  if (view === "ministerio") {
    const places = Array.from(new Set(rows.map((r) => r.locality)));
    return (
      <div className={s.help}>
        <h3>{metric.label} · por localidad</h3>
        <p>{metric.description}</p>
        <div className={s.scroller}>
          <table>
            <thead>
              <tr>
                <th>Localidad</th>
                <th>Comedores</th>
                <th>Valor</th>
                <th>Base · {metric.base}</th>
                <th>Sin dato</th>
              </tr>
            </thead>
            <tbody>
              {places.map((place) => {
                const group = rows.filter((r) => r.locality === place);
                const { n, total, value } = summarize(group).metrics[id];
                return (
                  <tr key={place}>
                    <th>{place}</th>
                    <td>{group.length}</td>
                    <td>
                      <b>{total ? formatMetric(metric, value) : "No aplica"}</b>
                    </td>
                    <td>
                      {count(n)} / {count(total)}
                    </td>
                    <td>{count(total - n)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {locality && <button onClick={reset}>Quitar filtro de localidad</button>}
        <p>
          La base muestra cuántos casos entran en el cálculo sobre el total elegible. Revisá las diferencias de
          cobertura antes de comparar territorios. Estos resultados ficticios no justifican asignar recursos.
        </p>
      </div>
    );
  }
  const target = id === "coverage" ? "outside" : id;
  const list = rows
    .map((row) => ({ row, ...row.metrics[target] }))
    .filter(({ total, n }) => !pending || total > n)
    .sort((a, b) => b.total - b.n - (a.total - a.n));
  return (
    <div className={s.help}>
      <h3>{target !== id ? "Estado nutricional" : metric.label} · calidad del registro</h3>
      <p>
        Comedores ordenados por cantidad de {metric.base} sin dato en el corte. Elegí un comedor para revisarlo en
        el atlas.
      </p>
      <label>
        <input type="checkbox" checked={pending} onChange={(e) => setPending(e.target.checked)} /> Solo con
        faltantes · {list.length} comedores visibles
      </label>
      <div className={s.scroller}>
        <table>
          <thead>
            <tr>
              <th>Comedor</th>
              <th>Localidad</th>
              <th>Con dato</th>
              <th>Sin dato</th>
            </tr>
          </thead>
          <tbody>
            {list.map(({ row, total, n }) => (
              <tr key={row.id}>
                <th>
                  <button onClick={() => pick(row.id)}>{row.name}</button>
                </th>
                <td>{row.locality}</td>
                <td>{total ? n + " / " + total : "No aplica"}</td>
                <td>{total - n}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <a href="#carga">Ir a la carga de prueba · muestra independiente</a>
    </div>
  );
}

export function LocalitySeries({
  cuts,
  metric,
  activate,
}: {
  cuts: AtlasRow[][];
  metric: AtlasMetric;
  activate: (locality: string, index: number) => void;
}) {
  const places = [...new Set(cuts.flat().map((row) => row.locality))];
  return (
    <section className={s.help}>
      <h3>{metric.label}</h3>
      <p>{metric.description}</p>
      <p>
        Cada celda muestra el valor y la base incluida sobre el total de {metric.base} elegibles. El color usa la
        escala del mapa por corte. Elegí una celda para ver esa localidad y fecha.
      </p>
      <div className={s.scroller}>
        <table>
          <thead>
            <tr>
              <th>Localidad</th>
              {atlasWaves.map((date) => (
                <th key={date}>{date}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {["", ...places].map((place) => (
              <tr key={place}>
                <th>{place || "Gran Córdoba"}</th>
                {cuts.map((rows, i) => {
                  const { n, value, total } = summarize(rows.filter((row) => !place || row.locality === place))
                    .metrics[metric.id];
                  const label = total ? formatMetric(metric, value) : "No aplica";
                  return (
                    <td key={i}>
                      <button
                        className={s.cell}
                        aria-label={[place || "Gran Córdoba", atlasWaves[i], label, n + " de " + total].join(
                          " · ",
                        )}
                        style={{ background: paint(metric, value) + "19", borderColor: paint(metric, value) }}
                        onClick={() => activate(place, i)}
                      >
                        {label}
                        <small>
                          {count(n)} / {count(total)}
                        </small>
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        Incluye todas las localidades y conserva el filtro de edad. La población con dato puede variar entre
        fechas.
      </p>
    </section>
  );
}
