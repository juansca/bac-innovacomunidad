import type { Variable } from "./bases";
import type { AtlasPoint } from "./mapGroups";
export type StudyBase = { id: number; name: string; total: number; located: number; variables: Variable[] };
// `radius` (metres) comes with public rows: the position was moved and the home is within that distance.
export type StudyRow = { n: number; lat: number; lng: number; value: string | number | null; radius?: number };
export type LayerSpec = { baseId: number; variableId: number; number: number; visible: boolean };
export type LegendItem = { color: string; label: string; n: number };
export const layerKey = (baseId: number, variableId: number) => `${baseId}:${variableId}`;
export const pointKey = (baseId: number, variableId: number, row: number) => `${baseId}:${variableId}:${row}`;
export function parsePointKey(id: string) {
  const parts = id.split(":");
  if (parts.length !== 3 || parts.some((part) => !/^\d+$/.test(part))) return null;
  const [baseId, variableId, row] = parts.map(Number);
  if (![baseId, variableId, row].every(Number.isSafeInteger)) return null;
  return { baseId, variableId, row };
}
const scale = ["#91cee0", "#51adca", "#3f7aa9", "#473d8c"];
const palette = ["#087564", "#a13654", "#7550a3", "#e6a019", "#29689e", "#547722", "#975128"];
const OTHER = "#56b6b8", EMPTY = "#c5ccd4";
const show = (n: number) => n.toLocaleString("es-AR", { maximumFractionDigits: 2 });
export function paint(kind: Variable["kind"], rows: readonly StudyRow[]): { of: (v: StudyRow["value"]) => string; legend: LegendItem[] } {
  const filled = rows.filter((r) => r.value !== null);
  if (!filled.length) return { of: () => EMPTY, legend: rows.length ? [{ color: EMPTY, label: "Sin dato", n: rows.length }] : [] };
  if (kind === "number") {
    const nums = filled.map((r) => r.value).filter((v): v is number => typeof v === "number" && Number.isFinite(v));
    if (!nums.length) return { of: () => EMPTY, legend: [{ color: EMPTY, label: "Sin dato", n: rows.length }] };
    const min = nums.reduce((a, b) => Math.min(a, b)), max = nums.reduce((a, b) => Math.max(a, b));
    const band = (v: StudyRow["value"]) => typeof v !== "number" || !Number.isFinite(v) ? -1 : max === min ? 0 : Math.min(3, Math.floor(4 * (v - min) / (max - min)));
    const of = (v: StudyRow["value"]) => band(v) < 0 ? EMPTY : scale[band(v)];
    const legend: LegendItem[] = scale.map((color, i) => ({
      color,
      label: max === min ? show(min) : `${show(min + (max - min) * i / 4)} – ${show(min + (max - min) * (i + 1) / 4)}`,
      n: rows.filter((r) => band(r.value) === i).length,
    })).filter((item) => item.n > 0);
    const missing = rows.filter((r) => band(r.value) < 0).length;
    if (missing) legend.push({ color: EMPTY, label: "Sin dato", n: missing });
    return { of, legend };
  }
  const counts = new Map<string, number>();
  for (const r of filled) {
    const value = String(r.value);
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "es")).slice(0, palette.length);
  const names = top.map(([name]) => name);
  const of = (v: StudyRow["value"]) => v === null ? EMPTY : palette[names.indexOf(String(v))] ?? OTHER;
  const legend: LegendItem[] = top.map(([label, n], i) => ({ color: palette[i], label, n }));
  const other = filled.length - top.reduce((sum, [, n]) => sum + n, 0);
  if (other) legend.push({ color: OTHER, label: "Otros", n: other });
  const missing = rows.length - filled.length;
  if (missing) legend.push({ color: EMPTY, label: "Sin dato", n: missing });
  return { of, legend };
}
export type StudyPoint = AtlasPoint & { layer: number };
export function mapLayer(base: StudyBase, variable: Variable, layer: LayerSpec, rows: readonly StudyRow[]) {
  if (layer.baseId !== base.id || layer.variableId !== variable.id) return { points: [] as StudyPoint[], legend: [] as LegendItem[] };
  const valid = rows.filter((r) => Number.isSafeInteger(r.n) && r.n >= 0 && Number.isFinite(r.lat) && Math.abs(r.lat) <= 90 && Number.isFinite(r.lng) && Math.abs(r.lng) <= 180);
  const { of, legend } = paint(variable.kind, valid);
  const points: StudyPoint[] = valid.map((r) => ({
    id: pointKey(base.id, variable.id, r.n),
    name: `Capa ${layer.number} · Registro ${r.n + 1}`,
    lat: r.lat, lng: r.lng, color: of(r.value),
    label: r.value === null ? "Sin dato" : String(r.value),
    layer: layer.number,
    radius: r.radius,
  }));
  return { points, legend };
}
