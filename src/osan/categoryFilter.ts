import type { AtlasMetric } from "./atlasSchema";
import type { TimeFrame } from "./atlasTime";
import { decimal, tones } from "./atlasView";

const names: Record<string, string> = {
  [tones.green]: "verde",
  [tones.yellow]: "amarillo",
  [tones.amber]: "ámbar",
  [tones.red]: "rojo",
  [tones.gray]: "gris",
};

// Count the complete, ungrouped frame so a disabled band retains its original count.
export function mapBands(frame: TimeFrame, metric: AtlasMetric, delta: boolean) {
  const [a, b, c] = metric.breaks.map(decimal);
  const labels = delta
    ? ["Bajó", "Igual", "Subió", "Sin par"]
    : [
        "< " + a,
        a + " a <" + b,
        b + " a <" + c,
        "≥ " + c,
        metric.id === "weightAge" ? "Sin dato / no aplica" : "Sin dato",
      ];
  const descriptive = delta ? ["azul", "celeste", "violeta"] : ["celeste", "azul claro", "azul", "violeta"];
  const counts = new Map<string, number>();
  for (const { color } of frame.points) counts.set(color, (counts.get(color) ?? 0) + 1);
  return frame.colors.map((color, i) => ({
    color,
    label: labels[i],
    name: names[color] ?? descriptive[i],
    n: counts.get(color) ?? 0,
  }));
}

export function toggleBand(colors: readonly string[], enabled: readonly string[], target: string) {
  return colors.filter((color) => (color === target ? !enabled.includes(color) : enabled.includes(color)));
}
