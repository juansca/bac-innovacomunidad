import type { CSSProperties } from "react";
import { atlasWaves, formatMetric, type AtlasMetric, type AtlasRow, type AtlasSummary } from "./atlasSchema";
import { count, decimal, scaleFor } from "./atlasView";
import { Icon } from "./Icon";
import s from "./atlas.module.css";

export function Legend({ metric }: { metric: AtlasMetric }) {
  const [a, b, c] = metric.breaks.map(decimal);
  const { levels, hint } = scaleFor(metric);
  return (
    <div className={s.legend}>
      <b>
        {metric.label} {metric.unit && "(" + metric.unit + ")"} <small>· {hint}</small>
      </b>
      <div>
        {[
          "< " + a,
          a + " a <" + b,
          b + " a <" + c,
          "≥ " + c,
          metric.id === "weightAge" ? "Sin dato / no aplica" : "Sin dato",
        ].map((label, i) => (
          <span key={label}>
            <i style={{ background: levels[i] }} />
            {label}
          </span>
        ))}
      </div>
    </div>
  );
}

export function Trend({
  metric,
  series,
  wave,
  change,
}: {
  metric: AtlasMetric;
  series: (number | null)[];
  wave: number;
  change: (n: number) => void;
}) {
  const known = series.filter((v) => v !== null);
  const min = Math.min(...known);
  const max = Math.max(...known);
  const mid = (min + max) / 2;
  const span = Math.max(max - min, metric.unit === "%" ? 8 : metric.unit ? 2 : 0.15);
  const y = (v: number) => 39 - ((v - mid) * 48) / span;
  const x = (i: number) => 35 + i * 70;
  const route = series
    .map((v, i) => (v === null ? "" : (i === 0 || series[i - 1] === null ? "M" : "L") + x(i) + " " + y(v)))
    .join(" ");
  return (
    <div className={s.trend}>
      <span>Valor por corte · 2026</span>
      <svg viewBox="0 0 280 76" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="osan-trend" x1="0" y1="0" x2="0" y2="1" gradientUnits="objectBoundingBox">
            <stop stopColor="currentColor" stopOpacity=".27" />
            <stop offset="1" stopColor="currentColor" stopOpacity=".01" />
          </linearGradient>
        </defs>
        {[15, 39, 63].map((t) => (
          <path key={t} d={"M0 " + t + "H280"} stroke="#bed1d2" strokeDasharray="3 4" />
        ))}
        {known.length === series.length && <path d={route + "V76 H35 Z"} fill="url(#osan-trend)" />}
        <path d={route} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" />
        {series.map(
          (v, i) =>
            v !== null && (
              <circle
                key={i}
                cx={x(i)}
                cy={y(v)}
                r={wave === i ? 6 : 3.8}
                fill={wave === i ? "currentColor" : "white"}
                stroke="currentColor"
                strokeWidth="2"
              />
            ),
        )}
      </svg>
      <div>
        {series.map((v, i) => (
          <button
            key={i}
            aria-pressed={wave === i}
            onClick={() => change(i)}
            title={atlasWaves[i] + " · " + formatMetric(metric, v)}
          >
            {atlasWaves[i].slice(0, 3)}
            <b>{v === null ? "—" : formatMetric({ ...metric, unit: "" }, v)}</b>
          </button>
        ))}
      </div>
    </div>
  );
}

function StateBar({ summary }: { summary: AtlasSummary }) {
  const { assessed, states } = summary;
  if (!assessed) return null;
  const values = [states.reference, states.low, states.high];
  const labels = ["En referencia", "Por debajo", "Por encima"];
  const colors = ["#158c82", "#7969b0", "#d37c48"];
  return (
    <div className={s.state}>
      <span>Estado nutricional simulado</span>
      <div>
        {values.map((n, i) => (
          <span key={i} style={{ width: (100 * n) / assessed + "%", background: colors[i] }} />
        ))}
      </div>
      <ul>
        {values.map((n, i) => (
          <li key={i} title={count(n) + " de " + count(assessed)}>
            <b>
              <i style={{ background: colors[i] }} />
              {((100 * n) / assessed).toFixed(1).replace(".", ",")} %
            </b>
            {labels[i]}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ScopeCard({
  row,
  name,
  sites,
  summary,
  clear,
}: {
  row?: AtlasRow;
  name: string;
  sites: number;
  summary: AtlasSummary;
  clear: () => void;
}) {
  return (
    <section className={s.scope} aria-label="Población simulada">
      <svg className={s.contours} viewBox="0 0 320 160" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
        {Array.from({ length: 15 }, (_, i) => (
          <path
            key={i}
            d="M60 -40 C 290 30, 90 120, 240 189"
            transform={"translate(" + i * 13 + ",0)"}
            fill="none"
            stroke="#90ffdc"
            strokeWidth="1"
          />
        ))}
      </svg>
      <h2>
        <Icon name={row ? "pin" : "layers"} size={18} />
        {row ? row.name : name}
        {row && (
          <button onClick={clear} aria-label="Quitar selección">
            <Icon name="close" size={18} />
          </button>
        )}
      </h2>
      {row && (
        <p>
          {row.locality} · {row.id}
        </p>
      )}
      <div>
        {[sites, summary.children, summary.households].map((n, i) => (
          <div key={i}>
            <strong>{count(n)}</strong>
            {[sites === 1 ? "Comedor" : "Comedores", "Niños", "Hogares"][i]}
          </div>
        ))}
      </div>
    </section>
  );
}

export function MeasureCard({
  metric,
  options,
  changeMetric,
  summary,
  wave,
  setWave,
  series,
  color,
  open,
  bank,
  site,
  guide,
  onGuide,
}: {
  metric: AtlasMetric;
  options: AtlasMetric[];
  changeMetric: (m: AtlasMetric) => void;
  summary: AtlasSummary;
  wave: number;
  setWave: (n: number) => void;
  series: (number | null)[];
  color: string;
  open: (v: "profile" | "children" | "find") => void;
  bank: boolean;
  site: boolean;
  guide: string;
  onGuide: () => void;
}) {
  const { value, n, total, sum } = summary.metrics[metric.id];
  return (
    <section className={s.readout} style={{ "--tone": color } as CSSProperties}>
      <div>
        <label className={s.indicator}>
          <span>{metric.dimension}</span>
          <select
            aria-label="Indicador"
            value={metric.id}
            onChange={(e) => changeMetric(options.find((m) => m.id === e.target.value)!)}
          >
            {options.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
          <Icon name="down" size={17} />
        </label>
        <div className={s.metric}>
          <strong>
            {value === null ? (total ? "Sin dato" : "No aplica") : formatMetric({ ...metric, unit: "" }, value)}
          </strong>
          {value !== null && metric.unit}
        </div>
        <p>
          {n > 0 && metric.unit === "%" ? count(sum) + " de " : ""}
          {count(n)} {metric.base} {metric.id === "coverage" ? "en el corte" : "con dato"}
          {total > n ? " · " + count(total - n) + " sin dato" : ""}
        </p>
        {metric.note && <p>{metric.note}</p>}
      </div>
      <Trend metric={metric} series={series} wave={wave} change={setWave} />
      <StateBar summary={summary} />
      <div className={s.actions}>
        <button onClick={onGuide}>
          {guide}
          <Icon name="right" size={17} />
        </button>
        <button onClick={() => open("profile")}>
          Ver todos los indicadores
          <Icon name="arrow" size={17} />
        </button>
        {bank && (
          <button onClick={() => open(site ? "children" : "find")}>
            {site ? "Ver niños del comedor" : "Elegir comedor para ver niños"}
            <Icon name="children" size={17} />
          </button>
        )}
      </div>
    </section>
  );
}
