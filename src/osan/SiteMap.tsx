import { useState, useRef, useId } from "react";
import { environmentAt, type Row, type Tables, type Site } from "./model";
import { count, pct, num, when } from "./analysis";
import { tones } from "./atlasView";
import { Icon } from "./Icon";

const locations: Record<string, [number, number]> = {
  "DEMO-C01": [29, 37],
  "DEMO-C02": [58, 70],
  "DEMO-C03": [77, 30],
};
const coverageColors = [tones.green, tones.yellow, tones.red, tones.gray];
const roads = [
  "M-30 290L250 210L368 148L487 108L600 -30",
  "M76 -40L188 186L279 362",
  "M465 -40L468 95L562 360",
  "M-20 95L248 12L368 148L410 270L390 370",
  "M-30 192L154 132L336 125L535 190L835 130",
  "M148 360L255 288L350 265L566 260L820 326",
  "M570 345L605 244L645 160L752 -30",
  "M343 -20L320 85L330 124L304 255L280 347",
  "M-30 7Q35 185 100 266T292 330",
  "M361 35L514 42Q635 50 820 125",
];
const river =
  "M-20 58C65 5 112 185 168 160S235 134 285 166S342 225 388 189S459 122 497 165S554 251 610 207S716 236 810 176";
function Basemap() {
  const id = useId();
  return (
    <svg className="basemap" viewBox="0 0 800 330" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        {[-19, 23, 8].map((angle, i) => (
          <pattern
            key={i}
            id={id + i}
            width={105}
            height={72}
            patternUnits="userSpaceOnUse"
            patternTransform={`rotate(${angle})`}
          >
            <rect width="105" height="72" fill="#fcfcf8" />
            {Array.from({ length: 30 }, (_, n) => (
              <rect
                key={n}
                x={(n % 6) * 17.5 + 1}
                y={Math.floor(n / 6) * 14.4 + 1}
                width={15.6}
                height={12.5}
                rx={1}
                fill={
                  ["#e3e8df", "#eaece4", "#ecebe2", "#e4e9e1", "#efece3", "#d7e6cd", "#eae9e1"][
                    ((n * n + n * 19 + i) % 17) % 7
                  ]
                }
              />
            ))}
          </pattern>
        ))}
      </defs>
      <rect width="800" height="330" fill={`url(#${id}0)`} />
      <path d="M257 0H800V330H392L410 270L368 148Z" fill={`url(#${id}1)`} />
      <path d="M343 0H465L468 95L526 258L350 265L304 272L330 124L320 85Z" fill={`url(#${id}2)`} />
      <g fill="#c9e0be" stroke="#f8f9f0" strokeWidth="3">
        <path d="M70 0H15L34 60L110 38Z M428 200l57 6-8 47-59-5Z M636 0h69l-29 57-58-26Z M130 275l66-18 14 39-61 27Z M669 221l71 34-11 19-70-29Z M280 106l21-7 8 23-24 3Z" />
        <path fill="none" strokeWidth="1.3" d="M430 201l46 52M417 248l69-42M429 232L461 215L473 239Z M147 318l46-60" />
      </g>
      <g fill="none">
        <path d={river} stroke="#cde3cb" strokeWidth="24" />
        <path d={river} stroke="#a5d6e1" strokeWidth="12" />
        {["#d8d6c8", "#fffef9"].map((color, k) => (
          <g key={color} stroke={color} strokeLinejoin="round">
            {roads.map((path, i) => (
              <path key={i} d={path} strokeWidth={(i < 3 ? 9 : 6) - k * 2} />
            ))}
          </g>
        ))}
        <path d={roads[0]} stroke="#f3dfae" strokeWidth="4" />
      </g>
    </svg>
  );
}

export function SiteMap({
  tables,
  rows,
  sites,
  date,
  large,
  expand,
  open,
}: {
  tables: Tables;
  rows: Row[];
  sites: Site[];
  date: string;
  large: boolean;
  expand: () => void;
  open: (id: string) => void;
}) {
  const [layer, setLayer] = useState("coverage");
  const [selected, pick] = useState("");
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState([0, 0]);
  const drag = useRef<number[] | null>(null);
  const clamp = (p: number, z: number) => Math.max(-50 * (z - 1), Math.min(50 * (z - 1), p));
  function scale(z: number) {
    setZoom(z);
    setPan(pan.map((p) => clamp(p, z)));
  }
  const active = sites.find((s) => s.dining_site_id === selected);
  const stat = (id: string) => count(rows.filter((r) => r.site.dining_site_id === id));
  const env = (id: string) => environmentAt(tables, id, date).find((e) => e.indicator_code === layer);
  const environmental = layer === "NDVI_MEAN" || layer === "LST_MEAN_C";
  const c = stat(selected);
  const windows = [
    ...new Set(
      sites
        .map((s) => env(s.dining_site_id))
        .flatMap((e) => (e ? [when(e.period_start) + " – " + when(e.period_end)] : [])),
    ),
  ];
  return (
    <section className="panel omap">
      <div className="boxhead">
        <h2>Mapa de comedores</h2>
        <select aria-label="Capa del mapa" value={layer} onChange={(e) => setLayer(e.target.value)}>
          <option value="coverage">Cobertura de evaluación</option>
          <option value="survey">Cobertura de encuesta</option>
          <option value="NDVI_MEAN">Verdor · NDVI</option>
          <option value="LST_MEAN_C">Temperatura superficial</option>
        </select>
      </div>
      <div
        className={"canvasMap" + (large ? " largeMap" : "")}
        style={{ touchAction: zoom > 1 ? "none" : "pan-y", cursor: zoom > 1 ? "grab" : "default" }}
        onPointerDown={(e) => {
          if (zoom <= 1 || (e.target as Element).closest("button")) return;
          drag.current = [e.clientX, e.clientY, ...pan];
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          const [x, y, px, py] = drag.current;
          setPan([
            clamp(px + (100 * (e.clientX - x)) / e.currentTarget.clientWidth, zoom),
            clamp(py + (100 * (e.clientY - y)) / e.currentTarget.clientHeight, zoom),
          ]);
        }}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
      >
        <div className="mapScene" style={{ transform: `translate(${pan[0]}%,${pan[1]}%) scale(${zoom})` }}>
          <Basemap />
          {sites.map((site) => {
            const id = site.dining_site_id,
              xy = locations[id];
            if (!xy) return null;
            const m = stat(id),
              [n, d] = layer === "coverage" ? [m.assessed, m.n] : [m.surveyed, m.h];
            const e = env(id);
            const color = environmental
              ? e?.value == null
                ? tones.gray
                : tones.blue
              : coverageColors[!d ? 3 : n === d ? 0 : n ? 1 : 2];
            const label = environmental ? num(e?.value) : pct(n, d);
            return (
              <button
                key={id}
                aria-label={site.site_name + " · " + label}
                aria-pressed={id === selected}
                className="pinmark"
                style={{ left: xy[0] + "%", top: xy[1] + "%", transform: `translate(-50%,-50%) scale(${1 / zoom})` }}
                onClick={() => pick(id === selected ? "" : id)}
              >
                <strong
                  style={{
                    background: color,
                    color: color === tones.yellow ? "#102f39" : "#fff",
                    boxShadow: "0 0 0 8px " + color + "29, 0 2px 5px #15394938",
                  }}
                >
                  {label}
                </strong>
                <span>Comedor {id.slice(-2)}</span>
              </button>
            );
          })}
        </div>
        <span className="mapLabel">
          <Icon name="layers" size={15} /> Ubicaciones ficticias
        </span>
        <div className="mapControls">
          {!large && (
            <button aria-label="Ampliar mapa" onClick={expand}>
              <Icon name="expand" size={16} />
            </button>
          )}
          <button aria-label="Acercar mapa" disabled={zoom >= 2.5} onClick={() => scale(zoom + 0.5)}>
            <Icon name="plus" />
          </button>
          <button aria-label="Alejar mapa" disabled={zoom <= 1} onClick={() => scale(zoom - 0.5)}>
            <Icon name="minus" />
          </button>
          {zoom > 1 && (
            <button aria-label="Centrar mapa" onClick={() => scale(1)}>
              <Icon name="target" />
            </button>
          )}
        </div>
      </div>
      <div className="mapKey">
        {environmental ? (
          <span>
            {layer === "NDVI_MEAN" ? "NDVI sin unidad" : "Superficie en °C"} · 1 km ·{" "}
            {windows.length === 1 ? windows[0] : windows.length ? "Períodos por sede" : "Sin período disponible"}.
            El azul indica dato disponible y el gris, sin datos.
          </span>
        ) : (
          <>
            {["Completa", "Parcial", "Nula", "Sin datos"].map((label, i) => (
              <span key={label}>
                <i style={{ background: coverageColors[i], boxShadow: "0 0 0 1px #102f397f" }} />
                {label}
              </span>
            ))}
            <span className="mapBase">
              {layer === "coverage" ? rows.length + " niños · 90 días" : count(rows).h + " hogares · 180 días"}
            </span>
          </>
        )}
      </div>
      {active && (
        <div className="mapPopup">
          <div>
            <strong>{active.site_name}</strong>
            <p>
              {c.assessed}/{c.n} niños con evaluación vigente · {c.surveyed}/{c.h} hogares con encuesta vigente
            </p>
            {environmental && (
              <p>
                {env(selected)
                  ? when(env(selected)?.period_start) + " – " + when(env(selected)?.period_end)
                  : "Sin dato ambiental disponible"}
              </p>
            )}
          </div>
          <button className="textLink" onClick={() => open(selected)}>
            Ver ficha <Icon name="arrow" size={16} />
          </button>
          <button aria-label="Cerrar detalle" onClick={() => pick("")}>
            <Icon name="close" />
          </button>
        </div>
      )}
      {large && (
        <p className="footNote">
          Esquema ilustrativo sin escala. {sites.length} sedes sin coordenadas verificadas. Los puntos representan
          comedores, nunca domicilios. Los filtros de niños no modifican el contexto ambiental de cada sede.
        </p>
      )}
    </section>
  );
}
