import { type AtlasMetric, type AtlasRow, type Measure, formatMetric } from "./atlasSchema";
import { scaleFor, paint } from "./atlasView";

export type TimeMode = "slice" | "delta" | "pool";

function sumOf(list: Measure[], metric: AtlasMetric): Measure {
  let sum = 0,
    total = 0,
    n = 0;
  for (const r of list) {
    sum += r.sum;
    total += r.total;
    n += r.n;
  }
  return { n, total, sum, value: n ? ((metric.unit === "%" ? 100 : 1) * sum) / n : null };
}

export function changeLabel(metric: AtlasMetric, d: number | null) {
  if (d === null) return "Sin par";
  const rounded = Number(d.toFixed(metric.decimals));
  return (
    (rounded > 0 ? "+" : "") +
    formatMetric({ ...metric, unit: metric.unit === "%" ? "pp" : metric.unit }, rounded || 0)
  );
}
export function changeColor(metric: AtlasMetric, d: number | null) {
  const changeColors = scaleFor(metric).change;
  if (d === null || !Number.isFinite(d)) return changeColors[3];
  return changeColors[1 + Math.sign(Number(d.toFixed(metric.decimals)))];
}

// The union includes sites missing an endpoint. The delta compares the same sites,
// not necessarily the same children or households. A pool counts unit-periods.
export function timeFrame(cuts: AtlasRow[][], metric: AtlasMetric, mode: TimeMode, start: number, end: number) {
  type Group = { row: AtlasRow; byWave: Map<number, Measure> };
  const groups = new Map<string, Group>();
  for (let w = mode === "slice" ? end : start; w <= end; w++) {
    if (mode === "delta" && w !== end && w !== start) continue;
    for (const row of cuts[w]) {
      const group = groups.get(row.id) ?? { row, byWave: new Map<number, Measure>() };
      group.row = row;
      group.byWave.set(w, row.metrics[metric.id]);
      groups.set(row.id, group);
    }
  }
  const delta = mode === "delta";
  function describe(selection: Group[]) {
    const usable = delta
      ? selection.filter(({ byWave }) => byWave.get(start)?.n && byWave.get(end)?.n)
      : selection;
    const before = sumOf(delta ? usable.map((g) => g.byWave.get(start)!) : [], metric);
    const current = sumOf(
      usable.flatMap((g) => (delta ? [g.byWave.get(end)!] : Array.from(g.byWave.values()))),
      metric,
    );
    const value = !delta
      ? current.value
      : current.value !== null && before.value !== null
        ? current.value - before.value
        : null;
    const display = delta ? changeLabel(metric, value) : current.total ? formatMetric(metric, value) : "No aplica";
    return { value, display, before, current, sites: selection.length, matched: usable.length };
  }
  const records = Array.from(groups.values());
  const items = records.map((g) => {
    const stat = describe([g]);
    const { name, id, lat, lng } = g.row;
    return {
      row: g.row,
      stat,
      point: {
        name,
        id,
        lat,
        lng,
        label: metric.label + " · " + stat.display,
        color: delta ? changeColor(metric, stat.value) : paint(metric, stat.value),
      },
    };
  });
  return {
    items,
    overall: describe(records),
    colors: delta ? scaleFor(metric).change : scaleFor(metric).levels,
    points: items.map((s) => s.point),
  };
}
export type TimeFrame = ReturnType<typeof timeFrame>;
