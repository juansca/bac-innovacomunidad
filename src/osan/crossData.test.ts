import { describe, it, expect } from "vitest";
import { atlasMetrics, type AtlasRow } from "./atlasSchema";
import { barPosition, crossData } from "./crossData";

const x = atlasMetrics.find((m) => m.id === "income")!;
const percent = atlasMetrics.find((m) => m.id === "outside")!;
const deviation = atlasMetrics.find((m) => m.id === "bmiAge")!;

function row(xValue: number | null, sum: number, n: number, y = percent): AtlasRow {
  return {
    id: "SIM",
    name: "SIM",
    locality: "SIM",
    lat: 0,
    lng: 0,
    assessed: n,
    children: n + 1,
    households: 1,
    states: { reference: 0, low: 0, high: 0 },
    metrics: {
      [x.id]: { value: xValue, sum: xValue ?? 0, n: 100, total: 100 },
      [y.id]: { value: n ? ((y.unit === "%" ? 100 : 1) * sum) / n : null, sum, n, total: n + 1 },
    },
  };
}

describe("Site-level comparisons", () => {
  it("pools percentages by the number of children with data, not by site", () => {
    const { bins, pairs, excluded } = crossData(
      [row(20, 0, 9), row(21, 1, 1), row(null, 8, 10), row(30, 0, 0)],
      x,
      percent,
    );
    expect(excluded).toBe(2);
    expect(pairs).toHaveLength(2);
    expect(bins[0]).toEqual({ sites: 2, n: 10, sum: 1, total: 12, value: 10 });
    expect(bins[1].value).toBeNull();
  });
  it("bins by the unrounded X value, including each lower endpoint", () => {
    const rows = [x.breaks[0] - 0.01, ...x.breaks].map((value) => row(value, 0, 5));
    const { bins, pairs } = crossData(rows, x, percent);
    expect(bins.map((group) => group.value)).toEqual([0, 0, 0, 0]);
    expect(pairs.map((point) => point.bin)).toEqual([0, 1, 2, 3]);
    expect(barPosition(bins)(0)).toBe(0);
  });
  it("retains negative means and puts the zero mark on a common scale", () => {
    const { bins } = crossData(
      [row(0, -6, 3, deviation), row(0, 2, 1, deviation), row(99, 2, 2, deviation)],
      x,
      deviation,
    );
    expect(bins.map((group) => group.value)).toEqual([-1, null, null, 1]);
    expect([-1, 0, 1].map(barPosition(bins))).toEqual([0, 50, 100]);
  });
});
