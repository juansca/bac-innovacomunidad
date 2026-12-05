import type { RegionMap } from "./AtlasMap";
import type { Theme } from "./AtlasLayers";

export type Cell = { k: number | null; n: number | null; missing: number | null };
export type WindowSlice = {
  id: string;
  label: string;
  rule: string;
  sourceColumns: number[];
  total: Cell;
  areas: Record<string, Cell>;
};
export type Field = {
  source: string;
  id: string;
  dimension: string;
  kind: "signal" | "food" | "context";
  sourceId: number;
  label: string;
  question: string;
  rule: string;
  direction: string;
  unit: string;
  windows: WindowSlice[];
};
export type Cube = {
  source: {
    id: string;
    label: string;
    unit: string;
    design: string;
    geography: string;
    privacy: string;
    measurement: string;
    schemaVersion: number;
  };
  study: { n: number; total: number; consent: number; adult: number; complete?: number }[];
  geometry: RegionMap["geometry"];
  areas: { id: string; label: string; total: number }[];
  metrics: Field[];
  pairs: { x: number; y: number; period: string; groups: Cell[] }[];
  contexts: { id: number; dim?: string; label: string; groups: string[]; question: string }[];
};
export const anchors: Record<string, [number, number]> = {
  capital: [-31.416, -64.18],
  east: [-32.43, -62.48],
  rest: [-34.13, -64.4],
};
export const themes: Theme[] = [
  { label: "Inseguridad alimentaria", dimension: "Inseguridad alimentaria", icon: "bowl", tone: "#a13654" },
  { label: "Consumo", dimension: "Consumo", icon: "measure", tone: "#087564" },
  { label: "Economía", dimension: "Economía", icon: "households", tone: "#7550aa" },
  { label: "Hogar", dimension: "Hogar", icon: "children", tone: "#975128" },
  { label: "Territorio", dimension: "Territorio", icon: "map", tone: "#29689e" },
  { label: "Ambiente", dimension: "Ambiente", icon: "leaf", tone: "#547722" },
  { label: "Políticas", dimension: "Políticas", icon: "policy", tone: "#27539b" },
];
export function coverage(m: Field) {
  return Math.max(...m.windows.map((w) => Object.values(w.areas).filter((v) => v.k != null).length));
}
export function proportions(c: Cell): number | null {
  if (c.n == null || c.k == null || c.n < 15 || Math.min(c.k, c.n - c.k) < 5) return null;
  return (100 * c.k) / c.n;
}
export const format = (x: number) =>
  x.toLocaleString("es-AR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export function pct(c: Cell) {
  const x = proportions(c);
  return x == null ? "Reservado" : format(x) + " %";
}
export function legend(adverse: boolean) {
  const colors = adverse
    ? ["#11855b", "#e6c932", "#ed8b19", "#c92a4e"]
    : ["#91cee0", "#51adca", "#3f7aa9", "#473d8c"];
  const step = adverse ? 10 : 25;
  return [
    ...colors.map((color, i) => ({
      color,
      label: i === 0 ? "< " + step : i === 3 ? "≥ " + step * 3 : i * step + " a < " + (i + 1) * step,
    })),
    { color: "#8d99a8", label: "Reservado" },
  ];
}
export function band(c: Cell, adverse: boolean) {
  const x = proportions(c);
  return x == null ? 4 : Math.min(3, Math.floor(x / (adverse ? 10 : 25)));
}
// This adapter deliberately accepts only grouped interview results. A new study
// requires its own verified population, time, support and aggregation rules.
export function checkCube(data: Cube): Cube {
  const n = data.study[0].n;
  if (
    data.source?.schemaVersion !== 1 ||
    data.source.id !== "kobo-cordoba-20261205" ||
    data.areas.length !== 3 ||
    data.metrics.length === 0 ||
    !Number.isInteger(n) ||
    !data.geometry.features.length ||
    data.areas.some((a) => !Object.hasOwn(anchors, a.id))
  )
    throw Error("Cobertura incompatible");
  if (new Set(data.metrics.map((m) => m.id)).size !== data.metrics.length) throw Error("Indicadores duplicados");
  for (const f of data.geometry.features)
    if (
      !["Polygon", "MultiPolygon"].includes(f.geometry.type) ||
      !data.areas.some((a) => a.id === f.properties.area)
    )
      throw Error("Mapa incompatible");
  for (const m of data.metrics) {
    if (
      m.source !== data.source.id ||
      m.unit !== "%" ||
      !m.windows.length ||
      !themes.some((t) => t.dimension === m.dimension)
    )
      throw Error("Indicador incompatible");
    for (const w of m.windows) {
      for (const [key, total] of [["", n], ...data.areas.map((a) => [a.id, a.total] as const)] as const) {
        const c = key ? w.areas[key] : w.total;
        if (
          !c ||
          (c.n !== null && (!Number.isInteger(c.n) || c.n < 0 || c.n > total || c.missing !== total - c.n)) ||
          (key && c.k === null && (c.n !== null || c.missing !== null)) ||
          (c.k !== null && (!Number.isInteger(c.k) || proportions(c) === null))
        )
          throw Error("Celda incompatible");
      }
    }
  }
  if (data.pairs.some((p) => p.groups.length !== 2 || p.groups.some((g) => proportions(g) == null)))
    throw Error("Cruce incompatible");
  return data;
}
