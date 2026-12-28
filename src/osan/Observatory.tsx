"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { snapshot, type Row, type Tables } from "./model";
import { Matrix } from "./Matrix";
import { Icon } from "./Icon";
import { Records } from "./Records";
import { Quality } from "./Quality";
import { Metrics, Ring, SiteDetail, SiteList, Trends } from "./Panels";
import { SiteMap } from "./SiteMap";
import { blank, filterRows, labels, statuses, startDate, exportRows, when, type Filters } from "./analysis";
import { browserMode } from "./mode";
import { readDemo, resetBrowser } from "./browser";
import seed from "./seed.json";
import { Atlas } from "./Atlas";
import { route, Partners, OsanMark, PoweredBy } from "./AtlasAudience";
import { PublicStudy, usePublicView } from "./PublicStudy";

const nav = {
  overview: ["Resumen", "Panorama de la red"],
  map: ["Mapa territorial", "Mapa territorial"],
  trends: ["Seguimiento", "Seguimiento en el tiempo"],
  matrix: ["Base individual", "Base individual al corte"],
  sites: ["Comedores", "Comedores"],
  children: ["Niños", "Niños"],
  households: ["Hogares", "Hogares"],
  entry: ["Carga de datos", "Nuevo registro simulado"],
  quality: ["Método y calidad", "Metodología y calidad"],
} as const;
type Tab = keyof typeof nav;
type Payload = {
  tables: Tables;
  rows: Row[];
  audit: { at: string; action: string; entity: string; reason: string }[];
};

function Brand() {
  return (
    <span className="brand">
      <OsanMark />
      OSAN
    </span>
  );
}
const publicTabs: Tab[] = ["overview", "map", "trends", "sites", "quality"];
function subscribeView(notify: () => void) {
  window.addEventListener("hashchange", notify);
  return () => window.removeEventListener("hashchange", notify);
}

export default function Observatory({ study }: { study?: import("./StudyOverlay").StudyMapState } = {}) {
  const mode = useSyncExternalStore(
    subscribeView,
    () => location.hash,
    () => "",
  );
  // Drawn under the open study page (`study`), the admin's choice is already known there.
  const { view, source } = usePublicView(study ? null : "/api/osan/public-study");
  // Wait for the choice, so simulated data never shows where an admin turned it off.
  if (!study && view === undefined) return null;
  if (view && !view.atlas)
    return <Atlas {...route(mode)} published={<PublicStudy view={view} source={source} storageKey="osan-vista-publica-v1" />} />;
  // Both experiences are demonstrations. Hash navigation is not authentication.
  if (mode === "#carga") return <Workspace publicOnly={false} />;
  if (mode === "#muestra") return <Workspace key="sample" publicOnly />;
  return <Atlas {...route(mode)} study={study} />;
}

async function load(date: string, publicOnly: boolean): Promise<Payload> {
  if (publicOnly) return { tables: seed.tables, rows: snapshot(seed.tables, date), audit: [] };
  if (browserMode) return readDemo(date);
  const res = await fetch("/api/osan?date=" + date, { cache: "no-store" });
  if (!res.ok) throw new Error("No se pudo abrir la base local.");
  return res.json();
}

function Workspace({ publicOnly }: { publicOnly: boolean }) {
  const [tab, setTab] = useState<Tab>("overview");
  const [selected, select] = useState("");
  const [date, setDate] = useState(startDate);
  const [tick, refresh] = useState(0);
  const [result, setResult] = useState<{ key: string; payload?: Payload; error?: string }>();
  const [filters, setFilters] = useState(blank);
  const [expanded, show] = useState(false);
  const [drawer, menu] = useState(false);
  const [notice, setNotice] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);
  const key = date + "-" + tick;
  useEffect(() => {
    let cancelled = false;
    load(date, publicOnly)
      .then((payload) => {
        if (!cancelled) setResult({ key, payload });
      })
      .catch(() => {
        if (!cancelled)
          setResult({
            key,
            error: browserMode
              ? "No se pudo abrir la muestra. Recargá la página."
              : "No se pudo consultar la base. Verificá que la demo esté iniciada en esta computadora.",
          });
      });
    return () => {
      cancelled = true;
    };
  }, [key, date, publicOnly]);
  // Keep map layer and comparison settings while a different cut is loading.
  const data =
    result?.key === key
      ? result.payload
      : result?.payload && ["map", "trends", "matrix", "overview"].includes(tab)
        ? { ...result.payload, rows: snapshot(result.payload.tables, date) }
        : undefined;
  const rows = filterRows(data?.rows ?? [], filters);
  const sites = (data?.tables.dining_sites ?? []).filter(
    (s) => !filters.site || filters.site === s.dining_site_id,
  );
  const current = tab === "sites" ? sites.find((s) => s.dining_site_id === selected) : undefined;
  const visibleRows = current ? rows.filter((r) => r.site.dining_site_id === current.dining_site_id) : rows;
  function go(next: Tab, id = "") {
    if (publicOnly && !publicTabs.includes(next)) return;
    setConfirmReset(false);
    setTab(next);
    select(id);
    menu(false);
    setNotice("");
    window.scrollTo(0, 0);
  }
  function field(name: keyof Filters, value: string) {
    setFilters({ ...filters, [name]: value });
    select("");
    setNotice("");
  }
  function save(cut: string, next: Tab, id: string) {
    setDate(cut);
    setFilters(blank);
    show(false);
    refresh((n) => n + 1);
    go(next, id);
    setNotice(
      "Registro simulado guardado " +
        (browserMode ? "solo en esta pestaña" : "en esta computadora") +
        ". Corte del " +
        when(cut) +
        ".",
    );
  }
  function restore() {
    try {
      resetBrowser();
      setDate(startDate);
      setFilters(blank);
      show(false);
      go("overview");
      refresh((n) => n + 1);
      setNotice("Se restauró la muestra original en esta pestaña.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "No se pudo restaurar la muestra.");
      setConfirmReset(false);
    }
  }
  function download() {
    if (!data || publicOnly) return;
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([exportRows(data.tables, visibleRows, date)], { type: "text/csv;charset=utf-8" }),
    );
    link.download = "OSAN-DEMO-corte-" + date + ".csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  const extraCount = [filters.age, filters.sex, filters.status].filter(Boolean).length;
  const open = (id: string) => go("sites", id);
  return (
    <div
      className="osan"
      onKeyDown={(e) => {
        if (e.key === "Escape") menu(false);
      }}
    >
      <a href="#obs-main" className="sr-only focus:not-sr-only">
        Saltar al contenido
      </a>
      {drawer && <button aria-label="Cerrar navegación" className="overlay" onClick={() => menu(false)} />}
      <aside className={"obsSide" + (drawer ? " visibleMenu" : "")}>
        <div className="identity">
          <Brand />
          <p>
            Observatorio de Seguridad
            <br /> Alimentaria y Nutricional
          </p>
        </div>
        <nav aria-label="Observatorio">
          {(publicOnly ? publicTabs : (Object.keys(nav) as Tab[])).map((k) => (
            <div key={k}>
              {k === "overview" && <p>Análisis</p>}
              {k === "sites" && <p>{publicOnly ? "Red y método" : "Registros"}</p>}
              {k === "entry" && <p>Gestión de datos</p>}
              <button aria-current={tab === k ? "page" : undefined} onClick={() => go(k)}>
                <Icon name={k} />
                {nav[k][0]}
              </button>
            </div>
          ))}
        </nav>
        <div className="partner">
          <p>Banco de Alimentos Córdoba</p>
          <p>Fundación InnovaComunidad</p>
          {!browserMode && (
            <Link href="/" prefetch={false}>
              <Icon name="back" size={15} /> Plataforma de gestión
            </Link>
          )}
        </div>
      </aside>
      <div className="obsContent">
        <header className="top">
          <button
            className="hamburger"
            onClick={() => menu(!drawer)}
            aria-expanded={drawer}
            aria-label="Menú del Observatorio"
          >
            <Icon name="menu" />
          </button>
          <span className="crumb">
            Observatorio <Icon name="right" size={14} /> <b>{nav[tab][0]}</b>
          </span>
          <span className="demoTag">
            <i />
            Datos simulados
          </span>
          {!browserMode && (
            <span className="local">
              <Icon name="database" size={16} /> Demo local
            </span>
          )}
          {
            <a
              className="viewLink"
              href={publicOnly ? "#publico" : "#banco-demo"}
              onClick={() => window.scrollTo(0, 0)}
            >
              Volver al atlas <Icon name="arrow" size={16} />
            </a>
          }
        </header>
        <main className="workspace" id="obs-main">
          <p className="labNote">
            <strong>Muestra de prueba independiente</strong> · Parte de 6 niños y 3 comedores. La carga en esta
            muestra no modifica el atlas de 480 comedores.
          </p>
          {browserMode && tab === "overview" && (
            <div className="mobileTitle">
              <strong>Observatorio de Seguridad Alimentaria y Nutricional</strong>
              <span>Banco de Alimentos Córdoba · Fundación InnovaComunidad</span>
            </div>
          )}
          <div className="pageTitle">
            <h1>{nav[tab][1]}</h1>
            {!publicOnly && tab !== "entry" && (
              <div className="cmds">
                <button
                  className="btn"
                  onClick={download}
                  disabled={!visibleRows.length || result?.key !== key}
                  title="CSV del padrón filtrado al corte, una fila por niño"
                >
                  <Icon name="download" size={17} />
                  Exportar corte
                </button>
                <button className="btn primary" onClick={() => go("entry")}>
                  <Icon name="plus" size={17} />
                  Nuevo registro
                </button>
              </div>
            )}
          </div>
          {browserMode && (
            <div className="audience">
              <p>
                {publicOnly ? (
                  <>
                    <strong>Vista pública</strong> · Explorá la cobertura de la red con datos ficticios. Esta vista
                    muestra solo resultados agrupados.
                  </>
                ) : (
                  <>
                    <strong>Vista Banco · prueba abierta</strong> · Usá solo datos ficticios. Los cambios quedan en
                    esta pestaña y no afectan la vista pública.
                  </>
                )}
              </p>
              {!publicOnly && (
                <button
                  className="textLink"
                  onClick={() => setConfirmReset(!confirmReset)}
                  aria-expanded={confirmReset}
                >
                  <Icon name="reset" size={15} /> Restaurar muestra
                </button>
              )}
            </div>
          )}
          {confirmReset && (
            <div className="panel resetCheck" role="group" aria-label="Confirmar restauración">
              <p>¿Querés descartar los cambios de prueba de esta pestaña?</p>
              <button className="btn" onClick={() => setConfirmReset(false)}>
                Cancelar
              </button>
              <button className="btn primary" onClick={restore}>
                Sí, restaurar
              </button>
            </div>
          )}
          <div className="tools">
            <label className="dateCtrl">
              Corte{" "}
              <input
                aria-label="Fecha de corte"
                type="date"
                min="1900-01-01"
                max="2100-12-31"
                value={date}
                onChange={(e) => {
                  if (e.target.value && e.target.validity.valid) {
                    setDate(e.target.value);
                    setNotice("");
                  }
                }}
              />
            </label>
            {tab !== "entry" && (
              <>
                <label className="siteFilter">
                  <Icon name="sites" size={16} />
                  <select
                    aria-label="Comedor"
                    value={filters.site}
                    onChange={(e) => field("site", e.target.value)}
                  >
                    <option value="">Todos los comedores</option>
                    {result?.payload?.tables.dining_sites.map((s) => (
                      <option key={s.dining_site_id} value={s.dining_site_id}>
                        {s.site_name}
                      </option>
                    ))}
                  </select>
                </label>
                <button className="btn" aria-expanded={expanded} onClick={() => show(!expanded)}>
                  <Icon name="filter" size={16} />
                  Filtros {extraCount || ""}
                  <Icon name="down" size={14} />
                </button>
                {(extraCount > 0 || filters.site || date !== startDate) && (
                  <button
                    className="textLink"
                    onClick={() => {
                      setFilters(blank);
                      setDate(startDate);
                      select("");
                      setNotice("");
                    }}
                  >
                    <Icon name="reset" size={15} />
                    Restablecer
                  </button>
                )}
              </>
            )}
            {!browserMode && (
              <button
                className="sync"
                title="Volver a consultar la base local"
                aria-label="Actualizar datos"
                onClick={() => refresh((n) => n + 1)}
              >
                <Icon name="reset" size={17} />
              </button>
            )}
          </div>
          {tab !== "entry" && expanded && (
            <div className="panel moreFilters">
              <label>
                Edad al medir
                <select value={filters.age} onChange={(e) => field("age", e.target.value)}>
                  <option value="">Todas</option>
                  <option value="young">0–4 años</option>
                  <option value="school">5–11 años</option>
                  <option value="teen">12–17 años</option>
                  <option value="adult">18 años o más</option>
                  <option value="unknown">Sin edad exacta</option>
                </select>
              </label>
              <label>
                Sexo de referencia
                <select value={filters.sex} onChange={(e) => field("sex", e.target.value)}>
                  <option value="">Todos</option>
                  <option value="FEMALE">Femenino</option>
                  <option value="MALE">Masculino</option>
                  <option value="UNKNOWN">Sin dato</option>
                </select>
              </label>
              <label>
                Evaluación
                <select value={filters.status} onChange={(e) => field("status", e.target.value)}>
                  <option value="">Todos los estados</option>
                  {statuses.map((s) => (
                    <option key={s} value={s}>
                      {labels[s]}
                    </option>
                  ))}
                </select>
              </label>
              <p>
                Los filtros seleccionan niños y sus hogares. La edad corresponde a la última evaluación
                seleccionada.
                {!publicOnly && " El CSV incluye una fila por niño del corte."}
              </p>
            </div>
          )}
          {notice && (
            <div role="status" className="success">
              <Icon name="check" />
              {notice}
              <button aria-label="Cerrar aviso" onClick={() => setNotice("")}>
                <Icon name="close" size={15} />
              </button>
            </div>
          )}
          {!data ? (
            <div role="status" className="panel empty">
              {result?.key === key ? result.error : "Consultando la muestra…"}
            </div>
          ) : (
            <>
              {(tab === "overview" || tab === "map") && (
                <>
                  {tab === "overview" && <Metrics rows={rows} />}
                  <div className={tab === "overview" ? "obsGrid" : "mapOnly"}>
                    <SiteMap
                      tables={data.tables}
                      sites={sites}
                      rows={rows}
                      date={date}
                      large={tab === "map"}
                      expand={() => go("map")}
                      open={open}
                    />
                    {tab === "overview" && (
                      <Ring
                        publicOnly={publicOnly}
                        rows={rows}
                        open={(status) => {
                          field("status", status);
                          show(true);
                          go("children");
                        }}
                      />
                    )}
                  </div>
                </>
              )}
              {(tab === "overview" || tab === "map" || (tab === "sites" && !current)) && (
                <SiteList rows={rows} sites={sites} open={open} />
              )}
              {current && (
                <SiteDetail
                  publicOnly={publicOnly}
                  tables={data.tables}
                  site={current}
                  rows={rows}
                  date={date}
                  close={() => select("")}
                  child={(id) => go("children", id)}
                />
              )}
              {tab === "trends" && (
                <Trends publicOnly={publicOnly} tables={data.tables} date={date} rows={rows} filters={filters} />
              )}
              {tab === "matrix" && (
                <Matrix tables={data.tables} date={date} rows={rows} open={(id) => go("children", id)} />
              )}
              {(tab === "children" || tab === "households" || tab === "entry") && (
                <Records
                  key={tab}
                  tables={data.tables}
                  rows={tab === "entry" ? data.rows : rows}
                  date={date}
                  tab={tab}
                  selected={selected}
                  select={select}
                  saved={save}
                />
              )}
              {tab === "quality" && (
                <Quality publicOnly={publicOnly} tables={data.tables} rows={rows} date={date} audit={data.audit} />
              )}
            </>
          )}
          <footer className="obsFoot">
            <Partners /> <PoweredBy /> <span>Uso exclusivo con datos ficticios</span>
          </footer>
        </main>
      </div>
    </div>
  );
}
