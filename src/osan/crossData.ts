import type { AtlasMetric, AtlasRow, Measure } from "./atlasSchema";

export type SitePair = { a: number; b: number; row: AtlasRow; bin: number };
export type Bin = Measure & { sites: number };

// Compute one paired observation per site, then pool Y using its own base.
// The unit of X can differ from the unit of Y (e.g. households and children).
export function crossData(rows: AtlasRow[], x: AtlasMetric, y: AtlasMetric) {
  const bins: Bin[] = Array.from({ length: x.breaks.length + 1 }, () => ({
    sites: 0,
    n: 0,
    total: 0,
    sum: 0,
    value: null,
  }));
  const pairs: SitePair[] = [];
  for (const row of rows) {
    const a = row.metrics[x.id].value;
    const result = row.metrics[y.id];
    if (a === null || result.value === null) continue;
    const bin = x.breaks.filter((cut) => a >= cut).length;
    pairs.push({ a, b: result.value, row, bin });
    const group = bins[bin];
    group.sites++;
    group.n += result.n;
    group.total += result.total;
    group.sum += result.sum;
  }
  for (const group of bins) {
    if (group.n) group.value = ((y.unit === "%" ? 100 : 1) * group.sum) / group.n;
  }
  return { pairs, bins, excluded: rows.length - pairs.length };
}

// Zero must stay on the scale even when all deviations have the same sign.
export function barPosition(bins: Bin[]) {
  const values = bins.map((bin) => bin.value ?? 0);
  const left = Math.min(0, ...values);
  const right = Math.max(0, ...values);
  return (value: number) => (left === right ? 0 : (100 * (value - left)) / (right - left));
}
