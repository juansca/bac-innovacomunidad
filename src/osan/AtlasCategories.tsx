import type { CSSProperties } from "react";
import type { AtlasMetric } from "./atlasSchema";
import type { TimeFrame } from "./atlasTime";
import { count, scaleFor } from "./atlasView";
import { mapBands, toggleBand } from "./categoryFilter";
import s from "./atlasCategories.module.css";

export function AtlasCategories({
  frame,
  metric,
  delta,
  enabled,
  change,
}: {
  frame: TimeFrame;
  metric: AtlasMetric;
  delta: boolean;
  enabled: readonly string[];
  change: (colors: string[]) => void;
}) {
  const bands = mapBands(frame, metric, delta);
  const visible = bands.reduce((sum, b) => sum + (enabled.includes(b.color) ? b.n : 0), 0);
  const all = frame.colors.every((c) => enabled.includes(c));
  const unit = delta && metric.unit === "%" ? "pp" : metric.unit;
  return (
    <div className={s.bar} role="group" aria-label="Categorías visibles en el mapa">
      <div className={s.summary}>
        <div>
          <b>
            {metric.label}
            {unit && " (" + unit + ")"}
          </b>
          <span>{scaleFor(metric).hint}</span>
        </div>
        <div>
          <span
            role="status"
            aria-label="Comedores visibles"
            title="Cantidad de comedores visibles sobre el total. Los indicadores del panel conservan todos los colores."
          >
            Filtra solo el mapa ·{" "}
            <b>
              {count(visible)}/{count(frame.points.length)}
            </b>
          </span>
          <button
            type="button"
            aria-label="Mostrar todos los colores"
            disabled={all}
            onClick={() => change([...frame.colors])}
          >
            Mostrar todos
          </button>
        </div>
      </div>
      <div className={s.bands} data-delta={delta}>
        {bands.map(({ color, label, name, n }) => {
          const on = enabled.includes(color);
          const info = name + " · " + label + " · " + count(n) + (n === 1 ? " comedor" : " comedores");
          return (
            <div key={color} className={s.pill} style={{ "--color": color } as CSSProperties}>
              <button
                type="button"
                aria-pressed={on}
                aria-label={info}
                title={(on ? "Ocultar " : "Mostrar ") + info}
                onClick={() => change(toggleBand(frame.colors, enabled, color))}
              >
                <i data-light={["amarillo", "ámbar", "celeste", "azul claro"].includes(name)} aria-hidden="true" />
                <span>{label}</span>
                <small>{count(n)}</small>
              </button>
              <button
                type="button"
                aria-label={"Solo " + name}
                title={"Mostrar solo " + info}
                onClick={() => change([color])}
              >
                Solo
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
