"use client";

import { useCallback, useMemo, useState, type CSSProperties } from "react";
import { atlasAges, atlasDimensions, atlasMetrics, atlasWaves, type AtlasMetric } from "./atlasSchema";
import { atlasRows, atlasLocalities, summarize } from "./atlasData";
import { AtlasModel } from "./AtlasModel";
import {
  path,
  sections,
  views,
  Partners,
  LocalitySeries,
  ViewDetail,
  ViewPicker,
  type Area,
  type Audience,
} from "./AtlasAudience";
import { Timeline, PeriodCard, DeltaLegend } from "./AtlasTimeline";
import { timeFrame, type TimeMode } from "./atlasTime";
import t from "./atlasTime.module.css";
import { downloadCut } from "./atlasView";
import { AtlasMap } from "./AtlasMap";
import { AtlasCross } from "./AtlasCross";
import { AtlasChildren } from "./AtlasChildren";
import { ScopeCard, MeasureCard, Legend } from "./AtlasPanels";
import { Dialog, Method, Directory, Profile } from "./AtlasDetails";
import { Icon, type SymbolName } from "./Icon";
import s from "./atlas.module.css";

const themes: [string, SymbolName, string][] = [
  ["Nutrición", "measure", "#087564"],
  ["Hogares", "households", "#7550aa"],
  ["Ambiente", "leaf", "#547722"],
  ["Políticas", "policy", "#2465a1"],
  ["Entorno alimentario", "sites", "#a44d25"],
];
type Overlay = "series" | "view" | "guide" | "method" | "profile" | "find" | "children" | null;

function Filter({
  name,
  label,
  icon,
  options,
  value,
  change,
}: {
  name: string;
  label?: string;
  icon: SymbolName;
  options: string[];
  value: string;
  change: (v: string) => void;
}) {
  return (
    <label className={s.filter}>
      <Icon name={icon} size={17} />
      <select aria-label={name} value={value} onChange={(e) => change(e.target.value)}>
        {label && <option value="">{label}</option>}
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
      <Icon name="down" size={14} />
    </label>
  );
}

const latest = atlasWaves.length - 1;

export function Atlas({ view, area }: { view: Audience; area: Area }) {
  const bank = view === "banco-demo";
  const history = area === "historia";
  const cross = area === "cruces";
  const model = area === "modelado";
  const [period, setPeriod] = useState<TimeMode>("slice");
  const [start, setStart] = useState(0);
  const [cut, setCut] = useState(latest);
  const wave = area === "actual" ? latest : cut;
  const mode = history && wave > start ? period : "slice";
  const composite = mode !== "slice";
  function setWave(i: number) {
    if (area === "actual" || composite) {
      location.hash = path(view, "historia");
    }
    setPeriod("slice");
    setCut(i);
  }
  const [age, setAge] = useState("");
  const [locality, setLocality] = useState("");
  const [mapMetric, setMetric] = useState(atlasMetrics[0]);
  const [x, setX] = useState(atlasMetrics.find((m) => m.id === "income")!);
  const [y, setY] = useState(atlasMetrics[0]);

  const [selected, pick] = useState<string | null>(null);
  const [overlay, open] = useState<Overlay>(null);
  const [maximized, expand] = useState(false);
  const large = maximized && !cross && !model;
  const metric = cross ? y : mapMetric;
  const index = atlasDimensions.indexOf(metric.dimension);
  const options = atlasMetrics.filter((m) => m.dimension === metric.dimension && (!cross || m.id !== "coverage"));
  const band = model ? "" : age;
  const cuts = useMemo(() => atlasWaves.map((_, i) => atlasRows(i, { age: band, locality })), [band, locality]);
  const rows = cuts[wave];
  const row = rows.find((r) => r.id === selected);
  const frame = useMemo(() => timeFrame(cuts, metric, mode, start, wave), [cuts, metric, mode, start, wave]);
  const active = frame.items.find((s) => s.point.id === selected)?.point.id;
  const sums = useMemo(
    () => cuts.map((list) => summarize(active ? list.filter((item) => item.id === active) : list)),
    [cuts, active],
  );
  const summary = sums[wave];
  const scope = locality || (age ? "Red filtrada" : "Red completa");
  const select = useCallback((id: string) => {
    pick(id);
    expand(false);
    open(null);
    if (window.matchMedia("(max-width: 900px)").matches)
      requestAnimationFrame(() => document.getElementById("atlas-summary")?.scrollIntoView());
  }, []);
  function onMap(m: AtlasMetric) {
    setMetric(m);
    if (cross) {
      setPeriod("slice");
      location.hash = path(view, wave === latest ? "actual" : "historia");
    }
    open(null);
  }
  const date = atlasWaves[wave];
  const cap = [row?.name || scope, age || "Todas las edades", date, "Datos simulados"].join(" · ");
  const series = sums.map((sum) => sum.metrics[metric.id].value);
  return (
    <div
      className={s.atlas}
      onKeyDown={(e) => {
        if (e.key === "Escape") expand(false);
      }}
    >
      <a
        href="#atlas-main"
        className="sr-only"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("atlas-main")?.focus();
        }}
      >
        Ir al contenido
      </a>
      <header className={s.top}>
        <div className={s.brand}>
          <svg viewBox="0 0 48 48" width="46" height="46" fill="none" aria-hidden="true">
            <circle cx="24" cy="24" r="21" stroke="#73E5C5" strokeWidth="2" />
            <circle cx="24" cy="24" r="13" stroke="#b0fae0" strokeWidth="2.5" />
            <circle cx="24" cy="24" r="5" fill="#fff" />
            <circle cx="39" cy="9" r="5" fill="#ffc76a" stroke="#113e48" strokeWidth="1.6" />
          </svg>
          OSAN
        </div>
        <Partners />
        <nav aria-label="Observatorio">
          {(Object.keys(sections) as Area[]).map((tab) => (
            <a
              key={tab}
              href={path(view, tab)}
              aria-current={area === tab ? "page" : undefined}
              onClick={() => {
                expand(false);
                open(null);
              }}
            >
              <Icon name={sections[tab][1]} />
              {sections[tab][0]}
            </a>
          ))}
        </nav>
        <button className={s.audience} aria-label="Elegir perfil de consulta" onClick={() => open("view")}>
          {views[view][0]} <Icon name="down" size={15} />
        </button>
      </header>
      <main id="atlas-main" tabIndex={-1} className={s.main}>
        <header className={s.tools}>
          <div>
            <div className={s.location}>Gran Córdoba · Argentina {bank && " / Banco · prueba abierta"}</div>
            <h1>
              {
                {
                  actual: "Situación actual",
                  historia: "Historia territorial",
                  cruces: "Cruce de indicadores",
                  modelado: "Modelado",
                }[area]
              }
              <span>Datos simulados</span>
            </h1>
          </div>
          <div className={s.filters}>
            {area === "actual" ? (
              <a
                href={path(view, "historia")}
                className={t.stamp}
                title="Último corte · Ver historia"
                onClick={() => {
                  setCut(latest);
                  setPeriod("slice");
                }}
              >
                <Icon name="calendar" size={17} />
                {date}
              </a>
            ) : history ? (
              <span className={t.stamp}>{composite ? atlasWaves[start].slice(0, 3) + " → " + date : date}</span>
            ) : (
              <Filter
                name="Corte"
                icon="calendar"
                value={date}
                options={atlasWaves}
                change={(v) => setWave(atlasWaves.indexOf(v))}
              />
            )}
            <Filter
              name="Localidad"
              icon="pin"
              value={locality}
              label="Gran Córdoba"
              options={atlasLocalities}
              change={(v) => {
                setLocality(v);
                pick(null);
              }}
            />
            {model ? (
              <span className={t.stamp}>2–17 años</span>
            ) : (
              <Filter
                name="Edad"
                icon="children"
                value={age}
                label="2–17 años"
                options={atlasAges}
                change={(v) => {
                  setAge(v);
                  pick(null);
                }}
              />
            )}
            {model ? (
              <button aria-label="Método y fuentes" onClick={() => open("method")}>
                <Icon name="info" />
              </button>
            ) : (
              <button aria-label="Buscar comedor" title="Buscar comedor" onClick={() => open("find")}>
                <Icon name="search" />
              </button>
            )}
          </div>
        </header>
        {model ? (
          <AtlasModel rows={rows} age="" wave={wave} />
        ) : (
          <div className={s.grid} data-large={large}>
            {cross ? (
              <AtlasCross rows={rows} x={x} y={y} changeY={setY} change={setX} pick={select} selected={selected} />
            ) : (
              <section className={s.panel} aria-label="Mapa de comedores">
                <div className={s.tabs} aria-label="Dimensiones">
                  {themes.map(([title, icon, tone], i) => (
                    <button
                      key={title}
                      aria-pressed={index === i}
                      onClick={() => onMap(atlasMetrics.find((m) => m.dimension === atlasDimensions[i])!)}
                      style={{ "--tone": tone } as CSSProperties}
                      title={atlasDimensions[i]}
                    >
                      <Icon name={icon} size={18} />
                      {title}
                    </button>
                  ))}
                </div>
                <label className={s.compactLayers} style={{ "--tone": themes[index][2] } as CSSProperties}>
                  <Icon name={themes[index][1]} />
                  <select
                    value={metric.id}
                    aria-label="Indicador del mapa"
                    onChange={(e) => onMap(atlasMetrics.find((m) => m.id === e.target.value)!)}
                  >
                    {atlasDimensions.map((d) => (
                      <optgroup key={d} label={d}>
                        {atlasMetrics
                          .filter((m) => m.dimension === d)
                          .map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.label}
                            </option>
                          ))}
                      </optgroup>
                    ))}
                  </select>
                  <Icon name="down" size={16} />
                  <b>{frame.items.length} comedores</b>
                </label>
                {history && (
                  <Timeline
                    mode={mode}
                    start={start}
                    end={wave}
                    onStart={setStart}
                    onEnd={setCut}
                    onMode={setPeriod}
                    paused={!!overlay}
                  />
                )}
                <div className={s.canvas}>
                  <AtlasMap
                    colors={frame.colors}
                    points={frame.points}
                    selectedId={active ?? null}
                    onSelect={select}
                  />
                  <button
                    className={s.enlarge}
                    aria-label={large ? "Reducir mapa" : "Ampliar mapa"}
                    aria-pressed={large}
                    title={large ? "Reducir mapa" : "Ampliar mapa"}
                    onClick={() => expand(!large)}
                  >
                    <Icon name={large ? "close" : "expand"} />
                  </button>
                </div>
                {mode === "delta" ? <DeltaLegend metric={metric} /> : <Legend metric={metric} />}
              </section>
            )}
            <aside className={s.side} id="atlas-summary" hidden={large}>
              {composite ? (
                <PeriodCard
                  frame={frame}
                  mode={mode}
                  start={start}
                  end={wave}
                  selection={selected}
                  scope={scope}
                  clear={() => pick(null)}
                  metric={metric}
                  options={options}
                  choose={setMetric}
                  series={series}
                  cut={setWave}
                />
              ) : (
                <>
                  <ScopeCard
                    row={row}
                    name={scope}
                    sites={row ? 1 : rows.length}
                    summary={summary}
                    clear={() => pick(null)}
                  />
                  <MeasureCard
                    metric={metric}
                    options={options}
                    summary={summary}
                    wave={wave}
                    setWave={setWave}
                    series={series}
                    changeMetric={cross ? setY : setMetric}
                    color={themes[index][2]}
                    open={open}
                    bank={bank}
                    site={!!row}
                    guide={views[view][4]}
                    onGuide={() => open("guide")}
                  />
                </>
              )}
            </aside>
          </div>
        )}
        <footer>
          <span>Observatorio de Seguridad Alimentaria y Nutricional</span>
          <button onClick={() => open("method")}>
            <Icon name="info" size={16} />
            Método y fuentes
          </button>
          {history && (
            <button onClick={() => open("series")}>
              <Icon name="trends" size={16} />
              Serie por localidad
            </button>
          )}
          {bank && <a href="#carga">Carga de prueba</a>}
          {!model && (
            <button onClick={() => open("find")}>
              <Icon name="matrix" size={16} />
              Ver comedores en tabla
            </button>
          )}
        </footer>
      </main>
      {overlay === "view" && (
        <Dialog
          title="Perfil de consulta"
          caption="Elegí una perspectiva para explorar la demo"
          close={() => open(null)}
        >
          <ViewPicker view={view} area={area} close={() => open(null)} method={() => open("method")} />
        </Dialog>
      )}
      {overlay === "guide" && (
        <Dialog
          title={views[view][4]}
          caption={
            view === "publico" ? cap : scope + " · " + date + " · " + (age || "2–17 años") + " · Datos simulados"
          }
          close={() => open(null)}
        >
          {view === "ministerio" && (
            <button className={s.download} onClick={() => open("series")}>
              <Icon name="trends" size={16} />
              Comparar los cuatro cortes
            </button>
          )}
          <ViewDetail
            view={view}
            metric={metric}
            rows={row && view === "publico" ? [row] : rows}
            pick={select}
            locality={!!locality}
            reset={() => {
              pick(null);
              setLocality("");
            }}
          />
        </Dialog>
      )}
      {overlay === "series" && (
        <Dialog
          title="Serie por localidad"
          caption={"Gran Córdoba · " + (age || "2–17 años") + " · Datos simulados"}
          close={() => open(null)}
        >
          <LocalitySeries
            metric={metric}
            cuts={atlasWaves.map((_, i) => atlasRows(i, { age }))}
            activate={(place, i) => {
              open(null);
              setPeriod("slice");
              setCut(i);
              setLocality(place);
              pick(null);
              setMetric(metric);
              expand(false);
              location.hash = path(view, "historia");
              window.scrollTo(0, 0);
            }}
          />
        </Dialog>
      )}
      {overlay === "method" && (
        <Dialog title="Método y fuentes" caption="Atlas territorial · OSAN" close={() => open(null)}>
          <Method />
        </Dialog>
      )}
      {overlay === "profile" && (
        <Dialog title="Indicadores del corte" caption={cap} close={() => open(null)}>
          <Profile data={summary} choose={onMap} download={() => downloadCut(row ? [row] : rows, date, age)} />
        </Dialog>
      )}
      {overlay === "find" && (
        <Dialog
          title="Buscar comedor"
          caption={
            scope +
            " · " +
            (composite ? (mode === "delta" ? "Cambio" : "Acumulado") + " · " + atlasWaves[start] + " → " : "") +
            date +
            " · Datos simulados"
          }
          close={() => open(null)}
        >
          <Directory
            history={composite ? frame : undefined}
            rows={composite ? frame.items.map((item) => item.row) : rows}
            columns={cross ? [y, x] : [metric]}
            pick={select}
          />
        </Dialog>
      )}
      {bank && row && overlay === "children" && (
        <Dialog title="Niños del comedor" caption={cap + " · Prueba abierta"} close={() => open(null)}>
          <AtlasChildren row={row} wave={wave} age={age} />
        </Dialog>
      )}
    </div>
  );
}
