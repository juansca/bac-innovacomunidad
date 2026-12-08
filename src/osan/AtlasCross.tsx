import { useState } from "react";
import { atlasDimensions, atlasMetrics, formatMetric, type AtlasMetric, type AtlasRow } from "./atlasSchema";
import { count, decimal, paint } from "./atlasView";
import { barPosition, crossData, type Bin, type SitePair } from "./crossData";
import s from "./atlasCross.module.css";

const axis = (m: AtlasMetric) => m.label + (m.unit ? " (" + m.unit + ")" : "");
type Axes = { x: AtlasMetric; y: AtlasMetric };
type Selection = { pick: (id: string) => void; selected: string | null };

function scale(values: number[], start: number, end: number) {
  const min = Math.min(...values);
  const step = (Math.max(...values) - min) / 4;
  return {
    ticks: step ? Array.from({ length: 5 }, (_, i) => min + i * step) : [min],
    plot: (value: number) =>
      (step ? start + ((end - start) * (value - min)) / (4 * step) : (end + start) / 2) + "%",
  };
}

function Scatter({ x, y, pairs, pick, selected }: Axes & Selection & { pairs: SitePair[] }) {
  const sx = scale(
      pairs.map((p) => p.a),
      4,
      93,
    ),
    sy = scale(
      pairs.map((p) => p.b),
      90,
      6,
    );
  const dots = selected
    ? [...pairs].sort((a, b) => Number(a.row.id === selected) - Number(b.row.id === selected))
    : pairs;
  return (
    <div className={s.scatter}>
      <b>Y · {axis(y)}</b>
      <svg role="img" aria-label={"Comparación por comedor de " + axis(y) + " con " + axis(x)}>
        {sy.ticks.map((v, i) => (
          <g key={i}>
            <line x1="0%" x2="98%" y1={sy.plot(v)} y2={sy.plot(v)} />
            <text x={-6} y={sy.plot(v)} dy=".32em" textAnchor="end">
              {formatMetric({ ...y, unit: "" }, v)}
            </text>
          </g>
        ))}
        {sx.ticks.map((v, i) => (
          <g key={i}>
            <line x1={sx.plot(v)} x2={sx.plot(v)} y1="3%" y2="92%" />
            <text x={sx.plot(v)} y="98%" textAnchor="middle">
              {formatMetric({ ...x, unit: "" }, v)}
            </text>
          </g>
        ))}
        {dots.map(({ a, b, row }) => (
          <circle
            key={row.id}
            cx={sx.plot(a)}
            cy={sy.plot(b)}
            r={row.id === selected ? 7 : 5}
            onClick={() => pick(row.id)}
            data-active={row.id === selected}
            fill={paint(y, b)}
          >
            <title>{row.name + " · X " + formatMetric(x, a) + " · Y " + formatMetric(y, b)}</title>
          </circle>
        ))}
      </svg>
      <b>X · {axis(x)}</b>
    </div>
  );
}

function Bars({ x, y, bins, active }: Axes & { bins: Bin[]; active?: number }) {
  const plot = barPosition(bins),
    zero = plot(0);
  const [a, b, c] = x.breaks.map(decimal);
  const ranges = ["< " + a, a + " a <" + b, b + " a <" + c, "≥ " + c];
  return (
    <div className={s.bars}>
      <div className={s.rangeTitle}>
        <b>X · {axis(x)}</b>
        <b>Y · {axis(y)}</b>
      </div>
      {bins.map((group, i) => {
        const end = plot(group.value ?? 0);
        const decimals = group.value
          ? Math.max(y.decimals, -Math.floor(Math.log10(Math.abs(group.value))))
          : y.decimals;
        return (
          <div key={i} className={s.bin} data-active={active === i}>
            <div className={s.values}>
              <b>{ranges[i]}</b>
              <strong>{formatMetric({ ...y, decimals }, group.value)}</strong>
            </div>
            <div aria-hidden className={s.track}>
              <span
                style={{
                  left: Math.min(end, zero) + "%",
                  width: Math.abs(end - zero) + "%",
                  backgroundColor: paint(y, group.value),
                }}
              />
              {group.n > 0 && <i style={{ left: zero + "%" }} />}
            </div>
            <small>
              {group.sites === 1 ? "1 comedor" : count(group.sites) + " comedores"}
              {group.n > 0 &&
                " · " + count(group.n) + " de " + count(group.total) + " " + y.base + " elegibles con dato de Y"}
            </small>
          </div>
        );
      })}
    </div>
  );
}

type Props = Axes &
  Selection & {
    rows: AtlasRow[];
    change: (m: AtlasMetric) => void;
    changeY: (m: AtlasMetric) => void;
  };
export function AtlasCross({ rows, x, y, change, changeY, pick, selected }: Props) {
  const [bars, setBars] = useState(false);
  const { pairs, bins, excluded } = crossData(rows, x, y);
  const active = pairs.find((pair) => pair.row.id === selected);
  return (
    <section className={s.chart} aria-label="Cruce por comedor">
      <div className={s.fields}>
        <label>
          <span>X · Variable de contexto</span>
          <select
            aria-label="Variable de contexto"
            value={x.id}
            onChange={(e) => change(atlasMetrics.find((m) => m.id === e.target.value)!)}
          >
            {atlasDimensions
              .slice(1)
              .filter((d) => d !== y.dimension)
              .map((d) => (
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
        </label>
        <label>
          <span>Y · Variable dependiente</span>
          <select
            aria-label="Variable dependiente"
            value={y.id}
            onChange={(e) => changeY(atlasMetrics.find((m) => m.id === e.target.value)!)}
          >
            {[atlasDimensions[0], atlasDimensions[5]].map((d) => (
              <optgroup key={d} label={d}>
                {atlasMetrics
                  .filter((m) => m.dimension === d && m.id !== "coverage")
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </label>
      </div>
      <div className={s.toolbar}>
        <div role="group" aria-label="Tipo de gráfico">
          <button aria-pressed={!bars} onClick={() => setBars(false)}>
            Dispersión
          </button>
          <button aria-pressed={bars} onClick={() => setBars(true)}>
            Barras
          </button>
        </div>
        <span>
          {pairs.length} comedores con ambos datos · {excluded} excluidos
        </span>
      </div>
      {pairs.length === 0 ? (
        <p className={s.empty}>
          Sin comedores con ambos datos en este corte. Probá otro indicador o grupo de edad.
        </p>
      ) : bars ? (
        <Bars bins={bins} active={active?.bin} x={x} y={y} />
      ) : (
        <Scatter pairs={pairs} x={x} y={y} pick={pick} selected={selected} />
      )}
      <div className={s.caption}>
        {selected && (
          <p className={s.selected}>
            {active
              ? active.row.name + " · X " + formatMetric(x, active.a) + " · Y " + formatMetric(y, active.b)
              : "El comedor elegido carece de uno o ambos datos."}
          </p>
        )}
        <p>
          {bars
            ? "Cada barra reúne comedores por rango de X. Y se calcula con los " + y.base + " con dato del grupo."
            : "Cada punto es un comedor. Elegí uno para consultar sus datos."}{" "}
          El color sigue la escala de Y del mapa.
        </p>
        <p>
          Los datos son simulados. Cada variable usa su propia base. El cruce no demuestra efectos causales ni
          relaciones individuales.
        </p>
        <details>
          <summary>¿Cómo se calcula cada variable?</summary>
          <p>
            <b>X · {x.label}.</b> {x.description}
          </p>
          <p>
            <b>Y · {y.label}.</b> {y.description}
          </p>
          {bars && (
            <p>
              Los rangos de X usan el valor sin redondear. La marca vertical indica cero. El largo de las barras se
              ajusta a los valores del corte.
            </p>
          )}
        </details>
      </div>
    </section>
  );
}
