import { atlasDimensions, atlasMetrics, formatMetric, type AtlasMetric, type AtlasRow } from "./atlasSchema";
import { paint } from "./atlasView";
import s from "./atlas.module.css";

function scale(values: number[], start: number, end: number) {
  const min = Math.min(...values),
    max = Math.max(...values);
  const step = (max - min) / 4;
  return {
    ticks: step ? Array.from({ length: 5 }, (_, i) => min + i * step) : [min],
    plot: (value: number) => (step ? start + ((end - start) * (value - min)) / (max - min) : (end + start) / 2),
  };
}
export function AtlasCross({
  rows,
  x,
  y,
  change,
  pick,
  selected,
}: {
  rows: AtlasRow[];
  x: AtlasMetric;
  y: AtlasMetric;
  change: (m: AtlasMetric) => void;
  pick: (id: string) => void;
  selected: string | null;
}) {
  const points = rows.flatMap((row) => {
    const a = row.metrics[x.id].value;
    const b = row.metrics[y.id].value;
    return a === null || b === null ? [] : [{ a, b, row }];
  });
  const sx = scale(
    points.map((p) => p.a),
    52,
    586,
  );
  const sy = scale(
    points.map((p) => p.b),
    295,
    22,
  );
  const axis = (m: AtlasMetric) => m.label + (m.unit ? " (" + m.unit + ")" : "");
  return (
    <section className={s.chart}>
      <div>
        <label>
          Variable de contexto
          <select
            aria-label="Variable de contexto"
            value={x.id}
            onChange={(e) => change(atlasMetrics.find((m) => m.id === e.target.value)!)}
          >
            {atlasDimensions.slice(1).map((d) => (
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
        <span>
          {points.length} comedores con ambos datos · {rows.length - points.length} excluidos
        </span>
      </div>
      <b>Y · {axis(y)}</b>
      {points.length === 0 ? (
        <p>Sin comedores con datos para este cruce.</p>
      ) : (
        <svg
          viewBox="0 0 622 331"
          role="img"
          aria-label={"Comparación por comedor de " + axis(y) + " con " + axis(x)}
        >
          {sy.ticks.map((v, i) => (
            <g key={i}>
              <line x1="46" x2="592" y1={sy.plot(v)} y2={sy.plot(v)} />
              <text x="38" y={sy.plot(v) + 5} textAnchor="end">
                {formatMetric({ ...y, unit: "" }, v)}
              </text>
            </g>
          ))}
          {sx.ticks.map((v, i) => (
            <g key={i}>
              <line x1={sx.plot(v)} x2={sx.plot(v)} y1="15" y2="304" />
              <text x={sx.plot(v)} y={325} textAnchor="middle">
                {formatMetric({ ...x, unit: "" }, v)}
              </text>
            </g>
          ))}
          {points
            .sort((a, b) => Number(a.row.id === selected) - Number(b.row.id === selected))
            .map(({ a, b, row }) => (
              <circle
                key={row.id}
                cx={sx.plot(a)}
                cy={sy.plot(b)}
                r={row.id === selected ? 7 : 4.7}
                onClick={() => pick(row.id)}
                data-active={row.id === selected}
                fill={paint(y, b)}
              >
                <title>{row.name + " · " + formatMetric(x, a) + " / " + formatMetric(y, b)}</title>
              </circle>
            ))}
        </svg>
      )}
      <b>X · {axis(x)}</b>
      <p>
        Cada punto es un comedor. Los porcentajes usan las respuestas disponibles en cada variable. Este cruce
        simulado no permite inferir asociaciones individuales ni efectos causales.
      </p>
    </section>
  );
}
