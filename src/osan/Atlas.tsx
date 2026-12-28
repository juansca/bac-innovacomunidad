"use client";

import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { atlasAges, atlasMetrics, atlasWaves, type AtlasMetric } from "./atlasSchema";
import { atlasRows, atlasLocalities, summarize } from "./atlasData";
import { AtlasModel } from "./AtlasModel";
import {
  path,
  sections,
  views,
  Partners,
  OsanMark,
  PoweredBy,
  LocalitySeries,
  ViewDetail,
  ViewPicker,
  type Area,
  type Audience,
} from "./AtlasAudience";
import { Timeline, PeriodCard } from "./AtlasTimeline";
import { timeFrame, type TimeMode } from "./atlasTime";
import t from "./atlasTime.module.css";
import { downloadCut } from "./atlasView";
import { AtlasMap } from "./AtlasMap";
import { AtlasCross } from "./AtlasCross";
import { AtlasChildren } from "./AtlasChildren";
import { ScopeCard, MeasureCard } from "./AtlasPanels";
import { Dialog, Method, Directory, Profile } from "./AtlasDetails";
import { Icon, type SymbolName } from "./Icon";
import s from "./atlas.module.css";

import { themes, AtlasLayers } from "./AtlasLayers";
import { AtlasCategories } from "./AtlasCategories";
import { Bases } from "./BasesView";
import { Users } from "./UsersView";
import { SignIn, signOut, useSession } from "./session";
import b from "./bases.module.css";
type Overlay = "series" | "view" | "guide" | "method" | "profile" | "find" | "children" | "signin" | "session" | null;

// An access link carries its token in the hash and opens the sign-in dialog.
const watchHash = (notify: () => void) => {
  window.addEventListener("hashchange", notify);
  return () => window.removeEventListener("hashchange", notify);
};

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

// `published` replaces the simulated Atlas: the page keeps the header, the study bases and
// the access management, and shows that content in place of every simulated section.
export function Atlas({ view, area: asked, study, published }: { view: Audience; area: Area; study?: import("./StudyOverlay").StudyMapState; published?: import("react").ReactNode }) {
  const area: Area = published && asked !== "bases" && asked !== "usuarios" ? "actual" : asked;
  const bank = !published && view === "banco-demo";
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
  const [chosen, open] = useState<Overlay>(null);
  const session = useSession();
  const invited = useSyncExternalStore(
    watchHash,
    () => location.hash.startsWith("#acceso="),
    () => false,
  );
  // The sign-in dialog closes itself once the person is in.
  const overlay: Overlay = session.ready
    ? chosen === "signin"
      ? null
      : chosen
    : invited || chosen === "session"
      ? "signin"
      : chosen;
  const [maximized, expand] = useState(false);
  const large = maximized && !cross && !model;
  const metric = cross ? y : mapMetric;
  const theme = themes.find((item) => item.dimension === metric.dimension)!;
  const options = atlasMetrics.filter((m) => m.dimension === metric.dimension && (!cross || m.id !== "coverage"));
  const band = model ? "" : age;
  const cuts = useMemo(() => atlasWaves.map((_, i) => atlasRows(i, { age: band, locality })), [band, locality]);
  const rows = cuts[wave];
  const frame = useMemo(() => timeFrame(cuts, metric, mode, start, wave), [cuts, metric, mode, start, wave]);

  // Category switches affect only the displayed markers. Keep the extent and analytic denominator fixed.
  const [filter, setFilter] = useState<{ key: string; colors: string[] }>();
  const scale = metric.id + (mode === "delta" ? ":change" : ":level");
  const colors: readonly string[] = !cross && filter?.key === scale ? filter.colors : frame.colors;
  const points = useMemo(() => frame.points.filter((p) => colors.includes(p.color)), [colors, frame]);
  const active = points.find((p) => p.id === selected)?.id;
  const row = rows.find((r) => r.id === active);
  function visible(next: string[]) {
    setFilter({ key: scale, colors: next });
    if (selected && !frame.points.some((p) => selected === p.id && next.includes(p.color))) pick(null);
  }
  function selectFromTable(id: string) {
    const point = frame.points.find((p) => p.id === id);
    if (point && !colors.includes(point.color)) setFilter({ key: scale, colors: [...colors, point.color] });
    select(id);
  }
  function changeY(m: AtlasMetric) {
    if (m.dimension === x.dimension) setX(atlasMetrics.find((option) => option.id === "income")!);
    setY(m);
  }
  const sums = useMemo(
    () => cuts.map((list) => summarize(active ? list.filter((item) => item.id === active) : list)),
    [cuts, active],
  );
  const summary = sums[wave];
  const scope = locality || (age ? "Red filtrada" : "Red completa");
  const select = useCallback((id: string) => {
    study?.clearSelection();
    pick(id);
    expand(false);
    open(null);
    if (window.matchMedia("(max-width: 900px)").matches)
      requestAnimationFrame(() => document.getElementById("atlas-summary")?.scrollIntoView());
  }, [study]);
  function onMap(m: AtlasMetric) {
    if (m.id !== mapMetric.id) setFilter(undefined);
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
          <OsanMark />
          OSAN
        </div>
        <Partners />
        <nav aria-label="Observatorio">
          {(Object.keys(sections) as (keyof typeof sections)[]).filter((tab) => !published || tab === "actual" || tab === "bases").map((tab) => (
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
              {published && tab === "actual" ? "Mapa público" : sections[tab][0]}
            </a>
          ))}
        </nav>
        {!published && (
          <button className={s.audience} aria-label="Elegir perfil de consulta" onClick={() => open("view")}>
            {views[view][0]} <Icon name="down" size={15} />
          </button>
        )}
        {session.may("administrar") && (
          <a className={s.audience} href={path(view, "usuarios")} aria-current={area === "usuarios" ? "page" : undefined}>
            Usuarios
          </a>
        )}
        <button className={s.audience} onClick={() => open(session.ready ? "session" : "signin")}>
          {session.ready ? session.me!.email.split("@")[0] : "Ingresar"}
        </button>
      </header>
      <main id="atlas-main" tabIndex={-1} className={s.main}>
        {area === "bases" ? (
          <Bases signIn={() => open("signin")} />
        ) : area === "usuarios" ? (
          <Users />
        ) : published ? (
          <>
            <header className={s.tools}>
              <div>
                <div className={s.location}>Gran Córdoba · Argentina</div>
                <h1>
                  Estudio
                  <span>Datos reales · posiciones corridas</span>
                </h1>
              </div>
            </header>
            <section className={s.panel + " " + b.body} aria-label="Estudio publicado">
              {published}
            </section>
          </>
        ) : (
          <>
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
              <span>{study ? "Atlas simulado · Estudio real" : "Datos simulados"}</span>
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
              <AtlasCross
                rows={rows}
                x={x}
                y={y}
                changeY={changeY}
                change={setX}
                pick={select}
                selected={selected}
              />
            ) : (
              <section className={s.panel} aria-label={study ? "Mapa de comedores y estudios" : "Mapa de comedores"}>
                <AtlasLayers metric={metric} change={onMap} />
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
                    colors={study ? [...frame.colors, ...study.colors] : frame.colors}
                    extent={study ? [...frame.points.map((p) => ({ ...p, id: `atlas:${p.id}` })), ...study.extent.map((p) => ({ ...p, id: `study:${p.id}` }))] : frame.points}
                    points={study ? [...points.map((p) => ({ ...p, id: `atlas:${p.id}`, name: `Atlas · ${p.name}` })), ...study.points.map((p) => ({ ...p, id: `study:${p.id}`, name: `Estudio · ${p.name}` }))] : points}
                    selectedId={study?.selectedId ? `study:${study.selectedId}` : active ? (study ? `atlas:${active}` : active) : null}
                    onSelect={(id) => { if (!study) select(id); else if (id.startsWith("study:")) { pick(null); study.onSelect(id.slice(6)); } else if (id.startsWith("atlas:")) { study.clearSelection(); select(id.slice(6)); } }}
                    mixedSources={!!study}
                    />
                  {!points.length && !study?.points.length && (
                    <button className={s.noPoints} onClick={() => setFilter(undefined)}>
                      Sin puntos visibles · Mostrar todos
                    </button>
                  )}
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
                <AtlasCategories
                  frame={frame}
                  metric={metric}
                  delta={mode === "delta"}
                  enabled={colors}
                  change={visible}
                />
              </section>
            )}
            <aside className={s.side} id="atlas-summary" hidden={large}>
              {composite ? (
                <PeriodCard
                  frame={frame}
                  mode={mode}
                  start={start}
                  end={wave}
                  selection={active ?? null}
                  scope={scope}
                  clear={() => pick(null)}
                  metric={metric}
                  options={options}
                  choose={onMap}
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
                    changeMetric={cross ? changeY : onMap}
                    color={theme.tone}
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
          </>
        )}
        <footer>
          <span>Observatorio de Seguridad Alimentaria y Nutricional</span>
          {!published && (
            <button onClick={() => open("method")}>
              <Icon name="info" size={16} />
              Método y fuentes
            </button>
          )}
          {history && (
            <button onClick={() => open("series")}>
              <Icon name="trends" size={16} />
              Serie por localidad
            </button>
          )}
          {bank && <a href="#carga">Carga de prueba</a>}
          {!model && !published && area !== "bases" && area !== "usuarios" && (
            <button onClick={() => open("find")}>
              <Icon name="matrix" size={16} />
              Ver comedores en tabla
            </button>
          )}
          <PoweredBy />
        </footer>
      </main>
      {overlay === "signin" && (
        <Dialog
          title="Ingresar"
          caption={"El acceso es por invitación. Los datos " + (published ? "publicados" : "ficticios") + " del Observatorio no lo necesitan."}
          close={() => {
            if (invited) location.hash = path(view, "actual");
            open(null);
          }}
        >
          <SignIn />
        </Dialog>
      )}
      {overlay === "session" && (
        <Dialog title="Tu sesión" caption={session.me!.email + " · " + session.me!.role} close={() => open(null)}>
          <button
            className={b.chip}
            onClick={() => {
              signOut();
              open(null);
            }}
          >
            Cerrar sesión
          </button>
        </Dialog>
      )}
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
            pick={selectFromTable}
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
              setFilter(undefined);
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
            pick={selectFromTable}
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
