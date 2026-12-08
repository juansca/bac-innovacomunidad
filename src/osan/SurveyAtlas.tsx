"use client";

import { useState, type CSSProperties, useRef } from "react";
import { AtlasMap } from "./AtlasMap";
import { OsanMark, PoweredBy, Partners } from "./AtlasAudience";
import { LayerPicker } from "./AtlasLayers";
import { Icon } from "./Icon";
import {
  coverage,
  anchors,
  themes,
  pct,
  proportions,
  band,
  legend,
  format,
  type Field,
  type Cell,
  type Cube,
  type WindowSlice,
} from "./surveyCube";
import s from "./atlas.module.css";
import q from "./surveyAtlas.module.css";

const sections = ["Situación actual", "Cruces", "Variables"];
const icons = ["map", "scatter", "matrix"] as const;
const windowTitle = (m: Field, w: WindowSlice) => (m.kind === "food" ? w.label + " · 3 meses" : w.label);
const initial = (db: Cube) => db.metrics.find((m) => m.id === "signal-314") ?? db.metrics[0];
function Base({ cell }: { cell: Cell }) {
  if (cell.n == null) return <small>Desglose reservado por confidencialidad.</small>;
  return (
    <small>
      {cell.k !== null && <b>{cell.k} de </b>}
      {cell.n} entrevistas con dato{cell.missing != null && " · " + cell.missing + " sin dato utilizable"}
    </small>
  );
}
function Definition({ db, m, w }: { db: Cube; m: Field; w: WindowSlice }) {
  return (
    <>
      <h2>{m.label}</h2>
      <p>
        {m.dimension} · {windowTitle(m, w)}
      </p>
      <h3>Qué se preguntó</h3>
      <p>{m.question}</p>
      <h3>Cómo se calcula</h3>
      <p>
        {m.rule} {w.rule}
      </p>
      <p>{db.source.measurement}</p>
      <h3>Unidad y origen</h3>
      <p>
        {db.source.unit}. Se informa el porcentaje entre las entrevistas con respuesta utilizable.{" "}
        {db.source.label}. Exportación en español del 5 de diciembre de 2026, columnas {w.sourceColumns.join(", ")}
        .
      </p>
      <p>{db.source.privacy} «Reservado» no equivale a cero.</p>
    </>
  );
}
export function SurveyAtlas({
  db,
  connected = false,
  review,
}: {
  db: Cube;
  connected?: boolean;
  review?: import("react").ReactNode;
}) {
  const [page, navigate] = useState(0);
  const [field, pick] = useState(initial(db));
  const [windowId, recall] = useState("annual");
  const [zone, select] = useState("");
  const [large, expand] = useState(false);
  const [hidden, hide] = useState<number[]>([]);
  const [dialog, setDialog] = useState("ethics");
  const [search, query] = useState("");
  const [minimum, setMinimum] = useState(0);
  const modal = useRef<HTMLDialogElement>(null);
  const w = field.windows.find((s) => s.id === windowId) ?? field.windows[0];
  const metricTheme = themes.find((t) => t.dimension === field.dimension)!;
  const adverse = field.direction === "adverse";
  const colors = legend(adverse);
  const study = db.study[0];
  const matched = db.areas.reduce((sum, a) => sum + a.total, 0);
  const cell = zone ? w.areas[zone] : w.total;
  const area = db.areas.find((a) => a.id === zone);
  const show = (name: string) => {
    setDialog(name);
    modal.current?.showModal();
  };
  function choose(m: Field) {
    pick(m);
    recall(m.windows.find((j) => j.id === windowId)?.id ?? m.windows[0].id);
    hide([]);
    navigate(0);
  }
  const zones = Object.fromEntries(
    db.areas.map((a) => {
      const c = w.areas[a.id];
      const group = band(c, adverse);
      return [
        a.id,
        {
          group,
          title: a.label,
          anchor: anchors[a.id],
          value: pct(c),
          color: colors[group].color,
          visible: !hidden.includes(group),
        },
      ];
    }),
  );
  function setVisibility(inactive: number[]) {
    hide(inactive);
    if (zone && inactive.includes(zones[zone].group)) select("");
  }
  function go(index: number) {
    navigate(index);
    expand(false);
  }
  const terms = (v: string) =>
    v
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  const fields = db.metrics.filter(
    (m) => coverage(m) >= minimum && terms([m.dimension, m.label, m.question].join(" ")).includes(terms(search)),
  );
  return (
    <div
      className={s.atlas + " " + q.page}
      onKeyDown={(e) => {
        if (e.key === "Escape") expand(false);
      }}
    >
      <header className={s.top}>
        <div className={s.brand}>
          <OsanMark />
          OSAN
        </div>
        <Partners />
        <nav aria-label="Observatorio">
          {sections.map((title, index) => (
            <button key={title} onClick={() => go(index)} aria-current={index === page ? "page" : undefined}>
              <Icon name={icons[index]} />
              {title}
            </button>
          ))}
        </nav>
        <button className={s.audience} onClick={() => show("ethics")}>
          <Icon name="quality" />
          <span>
            Ética<span className={q.wide}> del estudio</span>
          </span>
        </button>
      </header>
      <main className={s.main}>
        <header className={s.tools}>
          <div>
            <div className={s.location}>Provincia de Córdoba · Encuesta en adultos</div>
            <h1>
              {["Situación actual", "Cruce de indicadores", "Diccionario de variables"][page]}
              <span>KoBo · Datos reales</span>
            </h1>
          </div>
          <div className={q.buttons}>
            {review}
            <button onClick={() => show("source")}>
              <Icon name="database" />
              Corte 5 dic 2026
            </button>
            {!page && (
              <label>
                <Icon name="pin" />
                <select
                  aria-label="Área de la muestra"
                  value={zone}
                  onChange={(e) => {
                    hide([]);
                    select(e.target.value);
                  }}
                >
                  <option value="">Muestra completa</option>
                  {db.areas.map((a) => (
                    <option value={a.id} key={a.id}>
                      {a.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        </header>
        {page === 0 && (
          <div className={s.grid} data-large={large}>
            <section className={s.panel}>
              <LayerPicker
                metric={field}
                change={choose}
                themes={themes}
                atlasMetrics={[...db.metrics].sort((a, b) => coverage(b) - coverage(a))}
              />
              <div className={q.period}>
                <b>{field.label}</b>
                <div>
                  {field.windows.map((x) => (
                    <button
                      key={x.id}
                      onClick={() => {
                        recall(x.id);
                        hide([]);
                      }}
                      aria-pressed={x === w}
                    >
                      {x.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className={s.canvas}>
                <AtlasMap
                  points={[]}
                  extent={[]}
                  selectedId={zone}
                  onSelect={(id) => select(zone === id ? "" : id)}
                  regional={{ geometry: db.geometry, zones, connected }}
                />
                <button
                  className={s.enlarge}
                  aria-label={large ? "Restaurar tamaño del mapa" : "Ampliar mapa"}
                  onClick={() => expand(!large)}
                >
                  <Icon name={large ? "back" : "expand"} />
                </button>
                <div className={q.folio} data-network={connected}>
                  <em>Áreas de análisis</em>
                  {db.areas.map((a) => (
                    <button
                      key={a.id}
                      onClick={() => {
                        select(a.id === zone ? "" : a.id);
                        hide([]);
                      }}
                      aria-pressed={zone === a.id}
                    >
                      <i style={{ background: zones[a.id].color }} />
                      {a.label}
                      <b>{zones[a.id].visible ? zones[a.id].value : "Oculta"}</b>
                    </button>
                  ))}
                  <button onClick={() => show("source")}>
                    Cómo se agruparon <Icon name="right" size={13} />
                  </button>
                </div>
              </div>
              <div className={q.legend}>
                <div>
                  <b>Entrevistas (%)</b> · {adverse ? "De menor a mayor frecuencia" : "Escala descriptiva"} ·{" "}
                  {Object.values(zones).filter((z) => z.visible).length}/3 áreas visibles{" "}
                  <button onClick={() => hide([])}>Mostrar todas</button>
                </div>
                <div>
                  {colors.map((c, i) => (
                    <div key={c.label}>
                      <button
                        aria-pressed={!hidden.includes(i)}
                        onClick={() =>
                          setVisibility(hidden.includes(i) ? hidden.filter((k) => k !== i) : [...hidden, i])
                        }
                      >
                        <i style={{ background: hidden.includes(i) ? "white" : c.color, borderColor: c.color }} />
                        {c.label}
                      </button>
                      <button
                        aria-label={"Solo " + c.label}
                        onClick={() => setVisibility(colors.map((_, idx) => idx).filter((v) => v !== i))}
                      >
                        Solo
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </section>
            <aside className={s.side} hidden={large}>
              <div className={s.scope}>
                <h2>
                  <Icon name="layers" />
                  Cobertura territorial
                </h2>
                <div>
                  <div>
                    <strong>{study.n}</strong>Entrevistas
                  </div>
                  <div>
                    <strong>{matched}</strong>Con área
                  </div>
                  <div>
                    <strong>{study.n - matched}</strong>Sin ubicar
                  </div>
                </div>
              </div>
              <section className={s.readout} style={{ "--tone": metricTheme.tone } as CSSProperties}>
                <div>
                  <em>
                    {area?.label ?? "Muestra completa"} · {field.dimension}
                  </em>
                  <select
                    aria-label="Indicador"
                    value={field.id}
                    onChange={(e) => choose(db.metrics.find((m) => m.id === e.target.value)!)}
                  >
                    {db.metrics
                      .filter((m) => m.dimension === field.dimension)
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                  </select>
                  <div aria-live="polite">
                    <strong className={q.value}>{pct(cell)}</strong>
                    <Base cell={cell} />
                  </div>
                </div>
                <div className={q.areas}>
                  {[{ id: "", label: "Muestra completa" }, ...db.areas].map((a) => {
                    const item = a.id ? w.areas[a.id] : w.total;
                    return (
                      <button
                        key={a.id}
                        aria-pressed={a.id === zone}
                        onClick={() => {
                          select(a.id);
                          hide([]);
                        }}
                      >
                        <span>{a.label}</span>
                        <b>{pct(item)}</b>
                        <i>
                          <span
                            style={{
                              background: a.id ? zones[a.id].color : "#16665e",
                              width: (proportions(item) ?? 0) + "%",
                            }}
                          />
                        </i>
                      </button>
                    );
                  })}
                </div>
                <p className={q.note}>
                  El mapa muestra valores agrupados por localidad declarada. Los intervalos de color son
                  descriptivos.{" "}
                  {field.kind === "food"
                    ? "Consumo declarado en los últimos tres meses."
                    : "Muestra por conveniencia."}
                </p>
                <button className={q.link} onClick={() => show("definition")}>
                  Pregunta y cálculo <Icon name="right" />
                </button>
              </section>
            </aside>
          </div>
        )}
        {page === 1 && <Comparisons db={db} field={field} period={w.id} />}
        {page === 2 && (
          <section className={q.sheet}>
            <h2>
              {db.metrics.length} indicadores · {themes.length} dimensiones
            </h2>
            <p>Elegí un indicador para verlo en el mapa. Cada uno conserva su pregunta, unidad y período.</p>
            <div className={q.search}>
              <select
                aria-label="Cobertura del mapa"
                value={minimum}
                onChange={(e) => setMinimum(+e.target.value)}
              >
                <option value={0}>Cualquier cobertura</option>
                <option value={1}>Al menos un área</option>
                <option value={3}>Las tres áreas</option>
              </select>
              <input
                aria-label="Buscar variable"
                placeholder="Buscar por variable, dimensión o pregunta"
                value={search}
                onChange={(e) => query(e.target.value)}
              />
            </div>
            <small>
              El número junto al indicador muestra cuántas áreas tienen resultado en la ventana de mayor cobertura.
            </small>
            {fields.length === 0 && <p>Sin coincidencias. Probá con otro término.</p>}
            <div className={q.catalog}>
              {themes.map((t) => {
                const group = fields.filter((m) => m.dimension === t.dimension);
                return !group.length ? null : (
                  <section key={t.dimension}>
                    <em>{t.label}</em>
                    {group.map((m) => (
                      <button
                        key={m.id}
                        onClick={() => {
                          choose(m);
                          select("");
                          recall(
                            m.windows.find(
                              (v) => Object.values(v.areas).filter((c) => c.k != null).length === coverage(m),
                            )!.id,
                          );
                        }}
                      >
                        {m.label}
                        <small>{coverage(m)}/3</small>
                        <Icon name="right" size={15} />
                      </button>
                    ))}
                  </section>
                );
              })}
            </div>
          </section>
        )}
        <footer>
          <span>Estudio en adultos · Equipo investigador de la UNC</span>
          <button onClick={() => show("source")}>
            <Icon name="info" />
            Método y fuentes
          </button>
          <PoweredBy />
        </footer>
      </main>
      <dialog className={q.modal} ref={modal} aria-label="Información del estudio">
        <button onClick={() => modal.current?.close()} aria-label="Cerrar">
          <Icon name="close" />
        </button>
        {dialog === "definition" ? (
          <Definition db={db} m={field} w={w} />
        ) : dialog === "ethics" ? (
          <>
            <em>Ética del estudio</em>
            <h2>Resolución n.º 155-19102026</h2>
            <p>
              El Comité Institucional de Ética de las Investigaciones en Salud del Hospital Nacional de Clínicas
              (CIEIS-HNC) aprobó el protocolo y el consentimiento del estudio en adultos de Córdoba, versión 2 del
              6 de octubre de 2026.
            </p>
            <h3>Alcance</h3>
            <p>
              El dictamen corresponde al estudio de inseguridad alimentaria y su asociación con determinantes
              socioeconómicos y factores ambientales. La aprobación no se extiende a la plataforma ni a registros
              infantiles del Banco.
            </p>
            <p>
              La custodia individual corresponde al equipo investigador de la Universidad Nacional de Córdoba. El
              GPS requiere aceptación específica y está reservado para obtener variables ambientales. Las
              ubicaciones domiciliarias son identificadores indirectos y no se muestran.
            </p>
          </>
        ) : (
          <>
            <em>Fuente del mapa</em>
            <h2>{db.source.label}</h2>
            <p>
              {db.source.design} El archivo tiene {study.total} envíos. Se seleccionaron {study.consent} con
              aceptación expresa, {study.adult} con edad de 18 a 120 años y {study.n} con Argentina y Córdoba
              declaradas. El límite superior es un control de plausibilidad.
            </p>
            <h3>Asignación territorial</h3>
            <p>
              {db.source.geography} Se cotejó el nombre completo normalizado con Georef Argentina (IGN e INDEC),
              sin usar GPS ni completar coincidencias dudosas. Las etiquetas del mapa identifican áreas, nunca
              domicilios.
            </p>
            <p>
              {db.areas.map((a) => a.label + " · " + a.total).join(" / ")}. Hay {study.n - matched} entrevistas sin
              asignación.
            </p>
            <h3>Cómo leer los resultados</h3>
            <p>
              {db.source.measurement} {db.source.privacy} Los filtros de color cambian únicamente el mapa. Los
              porcentajes no son estimaciones provinciales.
            </p>
            <p>
              Los 30 días están incluidos en los 12 meses. Son períodos de recuerdo de una entrevista. La
              repregunta sobre acostarse con hambre no ofrece «nunca» y se excluyó.
            </p>
            <h3>Otras fuentes</h3>
            <p>
              Este corte no tiene seguimiento, mediciones infantiles vinculadas ni comedores identificados. No se
              muestran proyecciones ni puntajes FIES. Los datos del Banco requerirán su propio diccionario,
              permisos y reglas de vinculación.
            </p>
          </>
        )}
      </dialog>
    </div>
  );
}
function Comparisons({ db, field, period }: { db: Cube; field: Field; period: string }) {
  const [mode, setMode] = useState(period === "annual" ? "annual" : "recent");
  const [result, setResult] = useState(field.kind === "signal" ? field.sourceId : 0);
  const [context, setContext] = useState(field.kind !== "signal" ? field.sourceId : 232);
  const data = db.pairs.filter((p) => p.period === mode);
  if (!data.length) return <div className={q.sheet}>No hay cruces disponibles.</div>;
  const outcomes = db.metrics.filter((m) => m.kind === "signal" && data.some((p) => p.y === m.sourceId));
  const y = outcomes.find((m) => m.sourceId === result) ?? outcomes[0];
  const entries = data.filter((p) => p.y === y.sourceId);
  const comparison = entries.find((p) => p.x === context) ?? entries[0];
  const x = db.contexts.find((c) => c.id === comparison.x)!;
  const [a, b] = comparison.groups;
  const n = a.n! + b.n!;
  const difference = proportions(a)! - proportions(b)!;
  return (
    <section className={q.sheet}>
      <em>Muestra completa · sin filtro territorial</em>
      <div className={q.options}>
        <label>
          Recuerdo
          <select value={mode} onChange={(e) => setMode(e.target.value)}>
            <option value="annual">Últimos 12 meses</option>
            <option value="recent">Últimos 30 días</option>
          </select>
        </label>
        <label>
          Experiencia alimentaria
          <select value={y.sourceId} onChange={(e) => setResult(+e.target.value)}>
            {outcomes.map((m) => (
              <option key={m.id} value={m.sourceId}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Variable de contexto
          <select value={x.id} onChange={(e) => setContext(+e.target.value)}>
            {entries.map((p) => (
              <option key={p.x} value={p.x}>
                {db.contexts.find((c) => c.id === p.x)!.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p>
        Los selectores muestran únicamente pares que cumplen las reglas de resguardo. Hay {db.pairs.length} cruces
        disponibles entre las dos ventanas.
      </p>
      <h2>{y.label}</h2>
      <div className={q.compare}>
        {comparison.groups.map((g, i) => (
          <div key={i}>
            <h3>{x.groups[i]}</h3>
            <strong>{pct(g)}</strong>
            <div>
              <i style={{ width: proportions(g) + "%" }} />
            </div>
            <Base cell={g} />
          </div>
        ))}
      </div>
      <h3>
        {difference > 0 ? "+" : ""}
        {format(difference)} puntos porcentuales
      </h3>
      <p>
        Diferencia del primer grupo respecto del segundo. {n} entrevistas con datos utilizables en ambas variables
        y {db.study[0].n - n} fuera del cruce. Es una asociación descriptiva, sin interpretación causal.
      </p>
      <details>
        <summary>Preguntas y criterios</summary>
        <Definition db={db} m={y} w={y.windows.find((v) => v.id === mode)!} />
        <h3>{x.label}</h3>
        <p>{x.question}</p>
      </details>
    </section>
  );
}
