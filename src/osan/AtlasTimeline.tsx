import { useEffect, useState, type CSSProperties } from "react";
import { Icon } from "./Icon";
import { atlasWaves, formatMetric, type AtlasMetric } from "./atlasSchema";
import { type TimeMode, type TimeFrame } from "./atlasTime";
import { count, scaleFor } from "./atlasView";
import { Trend } from "./AtlasPanels";
import s from "./atlas.module.css";
import t from "./atlasTime.module.css";

const modes: [TimeMode, string][] = [
  ["slice", "Por corte"],
  ["delta", "Cambio"],
  ["pool", "Acumulado"],
];
const last = atlasWaves.length - 1;

export function Timeline({
  mode,
  start,
  end,
  onMode,
  onStart,
  onEnd,
  paused,
}: {
  mode: TimeMode;
  start: number;
  end: number;
  onMode: (m: TimeMode) => void;
  onStart: (i: number) => void;
  onEnd: (i: number) => void;
  paused: boolean;
}) {
  const [playing, play] = useState(false);
  useEffect(() => {
    if (!playing || paused) return;
    const timer = setTimeout(() => {
      if (end === last) play(false);
      else onEnd(end + 1);
    }, 1600);
    return () => clearTimeout(timer);
  }, [end, playing, onEnd, paused]);
  const range = mode !== "slice";
  return (
    <div className={t.timeline} role="group" aria-label="Tiempo en el mapa">
      <div className={t.segments}>
        {modes.map(([m, label]) => (
          <button
            key={m}
            aria-pressed={mode === m}
            onClick={() => {
              play(false);
              onMode(m);
              if (m !== "slice" && end <= start) onEnd(last);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <div className={t.rail}>
        {range ? (
          <label>
            Desde
            <select
              aria-label="Corte inicial"
              value={start}
              onChange={(e) => {
                const next = Number(e.target.value);
                onStart(next);
                if (end <= next) onEnd(last);
              }}
            >
              {atlasWaves.slice(0, last).map((date, i) => (
                <option key={i} value={i}>
                  {date}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <button
            className={t.play}
            aria-label={playing ? "Pausar" : "Reproducir cortes"}
            onClick={() => {
              if (!playing && end === last) onEnd(0);
              play(!playing);
            }}
          >
            <Icon name={playing ? "pause" : "play"} size={17} />
          </button>
        )}
        <div>
          {atlasWaves.map((date, i) => (
            <button
              key={date}
              aria-label={(range ? "Hasta " : "Mostrar ") + date}
              disabled={range && i <= start}
              data-path={range && i >= start && i <= end}
              aria-pressed={i === end}
              onClick={() => {
                play(false);
                onEnd(i);
              }}
            >
              <i />
              {date.slice(0, 3)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function DeltaLegend({ metric }: { metric: AtlasMetric }) {
  const { change, hint } = scaleFor(metric);
  return (
    <div className={s.legend}>
      <b>
        {metric.label} · cambio {metric.unit === "%" ? "(pp)" : metric.unit ? "(" + metric.unit + ")" : ""}{" "}
        <small>· {hint}</small>
      </b>
      <div>
        {["Bajó", "Igual", "Subió", "Sin par"].map((v, i) => (
          <span key={v}>
            <i style={{ background: change[i] }} />
            {v}
          </span>
        ))}
      </div>
    </div>
  );
}

export function PeriodCard({
  frame,
  mode,
  start,
  end,
  selection,
  scope,
  clear,
  metric,
  options,
  choose,
  series,
  cut,
}: {
  frame: TimeFrame;
  mode: TimeMode;
  start: number;
  end: number;
  selection: string | null;
  scope: string;
  clear: () => void;
  metric: AtlasMetric;
  options: AtlasMetric[];
  choose: (m: AtlasMetric) => void;
  series: (number | null)[];
  cut: (i: number) => void;
}) {
  const site = frame.items.find((s) => s.row.id === selection);
  const { display, current, before, matched, sites } = site?.stat ?? frame.overall;
  const delta = mode === "delta";
  return (
    <>
      <section className={s.scope}>
        <h2>
          <Icon name={site ? "pin" : "layers"} />
          {site?.row.name || scope}
          {site && (
            <button aria-label="Quitar selección" onClick={clear}>
              <Icon name="close" />
            </button>
          )}
        </h2>
        <strong>
          {atlasWaves[start].slice(0, 3)} → {atlasWaves[end]}
        </strong>
        <p>
          {delta
            ? matched + " de " + sites + " comedores con ambos cortes"
            : sites + " comedores · " + (end - start + 1) + " cortes"}
        </p>
      </section>
      <section className={s.readout} style={{ "--tone": "#076759" } as CSSProperties}>
        <div>
          <label className={s.indicator}>
            <span>{delta ? "Cambio entre cortes" : "Acumulado del período"}</span>
            <select
              aria-label="Indicador"
              value={metric.id}
              onChange={(e) => choose(options.find((m) => m.id === e.target.value)!)}
            >
              {options.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
            <Icon name="down" size={17} />
          </label>
          <strong className={t.big}>{display}</strong>
          {metric.note && <p>{metric.note}</p>}
        </div>
        {delta ? (
          <div>
            <div className={t.pair}>
              {[before, current].map((m, i) => (
                <div key={i}>
                  {atlasWaves[i ? end : start]}
                  <b>{formatMetric(metric, m.value)}</b>
                  {count(m.n)} {metric.base}
                </div>
              ))}
            </div>
            <p>
              Se comparan los mismos comedores. Las personas con dato pueden cambiar.
              {metric.unit === "%" ? " La diferencia se expresa en puntos porcentuales (pp)." : ""}
            </p>
          </div>
        ) : (
          <div>
            <b>
              {count(current.n)} de {count(current.total)} registros
            </b>
            <p>
              {metric.unit === "%" ? "Proporción" : "Media"} del período. Cada{" "}
              {metric.base === "niños" ? "niño" : metric.base === "hogares" ? "hogar" : "comedor"} puede aportar un
              registro en cada corte.
            </p>
          </div>
        )}
        <div>
          <Trend metric={metric} series={series} wave={end} change={cut} />
          <p>La curva incluye todos los comedores con dato en cada fecha. Elegí un mes para ver ese corte.</p>
        </div>
      </section>
    </>
  );
}
