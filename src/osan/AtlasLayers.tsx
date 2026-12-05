import { useState, useEffect, useRef, type CSSProperties } from "react";
import { atlasDimensions, atlasMetrics, type AtlasMetric } from "./atlasSchema";
import { Icon, type SymbolName } from "./Icon";
import s from "./atlasLayers.module.css";

export type Theme = { label: string; icon: SymbolName; tone: string; dimension: string };
export const themes: Theme[] = [
  { label: "Nutrición", icon: "measure", tone: "#087564", dimension: atlasDimensions[0] },
  { label: "Inseguridad alimentaria", icon: "bowl", tone: "#a13654", dimension: atlasDimensions[5] },
  { label: "Hogares", icon: "households", tone: "#7550aa", dimension: atlasDimensions[1] },
  { label: "Ambiente", icon: "leaf", tone: "#547722", dimension: atlasDimensions[2] },
  { label: "Políticas", icon: "policy", tone: "#2465a1", dimension: atlasDimensions[3] },
  { label: "Entorno alimentario", icon: "sites", tone: "#a44d25", dimension: atlasDimensions[4] },
];

export function AtlasLayers({ metric, change }: { metric: AtlasMetric; change: (metric: AtlasMetric) => void }) {
  return <LayerPicker metric={metric} change={change} themes={themes} atlasMetrics={atlasMetrics} />;
}

export function LayerPicker<T extends { id: string; dimension: string; label: string; description?: string }>({
  metric,
  change,
  themes,
  atlasMetrics,
}: {
  metric: T;
  change: (metric: T) => void;
  themes: Theme[];
  atlasMetrics: readonly T[];
}) {
  const [menu, setMenu] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!menu) return;
    const dismiss = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) setMenu(null);
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, [menu]);
  function close() {
    setMenu(null);
    trigger.current?.focus({ preventScroll: true });
  }
  return (
    <div className={s.layers} ref={ref}>
      <div
        className={s.choices}
        role="group"
        aria-label="Dimensiones del mapa"
        onKeyDown={(e) => {
          if (menu && e.key === "Escape") {
            e.stopPropagation();
            close();
          }
        }}
      >
        {themes.map(({ label, icon, tone, dimension }, index) => {
          const current = metric.dimension === dimension;
          const options = atlasMetrics.filter((m) => m.dimension === dimension);
          const expanded = menu === dimension;
          return (
            <div key={label} className={s.tab} style={{ "--tone": tone } as CSSProperties}>
              <button
                ref={expanded ? trigger : null}
                aria-pressed={current}
                aria-expanded={expanded}
                aria-controls={expanded ? "map-indicators" : undefined}
                onClick={() => {
                  setMenu(expanded ? null : dimension);
                  if (!current) change(options[0]);
                }}
              >
                <Icon name={icon} size={17} />
                <span>{label}</span>
                <Icon name="down" size={13} />
              </button>
              {expanded && (
                <div
                  id="map-indicators"
                  className={s.menu}
                  data-right={index >= 3}
                  role="group"
                  aria-label={"Indicadores de " + label}
                >
                  <span>{dimension}</span>
                  {options.map((m) => (
                    <button
                      key={m.id}
                      aria-pressed={m.id === metric.id}
                      title={m.description}
                      onClick={() => {
                        change(m);
                        close();
                      }}
                    >
                      {m.label} {m.id === metric.id && <Icon name="check" size={17} />}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div className={s.mobile}>
        <label>
          Dimensión
          <select
            aria-label="Dimensión del mapa"
            value={metric.dimension}
            onChange={(e) => change(atlasMetrics.find((m) => m.dimension === e.target.value)!)}
          >
            {themes.map((t) => (
              <option key={t.dimension} value={t.dimension}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Indicador
          <select
            aria-label="Indicador del mapa"
            value={metric.id}
            onChange={(e) => change(atlasMetrics.find((m) => m.id === e.target.value)!)}
          >
            {atlasMetrics
              .filter((m) => m.dimension === metric.dimension)
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
          </select>
        </label>
      </div>
    </div>
  );
}
