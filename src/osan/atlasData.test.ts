import { describe, expect, it } from "vitest";
import {
  atlasRows,
  atlasWaves,
  atlasAges,
  atlasChildren,
  atlasMetrics,
  atlasDimensions,
  summarize,
  formatMetric,
  atlasLocalities,
} from "./atlasData";
import { generateGroup, syntheticLocations } from "./atlasFixture";

describe("synthetic territorial scenario", () => {
  it("has unique point IDs, one closed cohort and reproducible observations", () => {
    const rows = atlasRows();
    const summary = summarize(rows);
    expect(summary.children).toBe(22301);
    expect(summary.households).toBe(11168);
    expect(summary.assessed).toBe(18376);
    expect(summary.metrics.outside.sum).toBe(5574);
    expect(rows).toHaveLength(480);
    expect(new Set(rows.map((x) => x.id)).size).toBe(480);
    expect(new Set(rows.map((x) => [x.lat, x.lng].join(","))).size).toBe(480);
    expect(rows.every((x) => x.lat > -31.55 && x.lat < -31.25 && x.lng > -64.4 && x.lng < -63.9)).toBe(true);
    for (const [i] of atlasWaves.entries()) {
      expect(summarize(atlasRows(i)).children).toBe(summary.children);
      expect(summarize(atlasRows(i)).households).toBe(summary.households);
    }
    const location = syntheticLocations[150];
    expect(generateGroup(location)).toEqual(generateGroup(location));
    const all = rows.flatMap((site) => atlasChildren(site.id));
    expect(new Set(all.map((child) => child.id)).size).toBe(summary.children);
    expect(new Set(all.map((child) => child.householdId)).size).toBe(summary.households);
    expect(all.every((child) => child.ageYears >= 2 && child.ageYears <= 17)).toBe(true);
  });

  it("uses valid, measure-specific denominators and aggregates by counts", () => {
    expect(new Set(atlasMetrics.map((metric) => metric.id)).size).toBe(atlasMetrics.length);
    expect(atlasDimensions.every((dim) => atlasMetrics.filter((m) => m.dimension === dim).length >= 2)).toBe(true);
    for (const [i] of atlasWaves.entries()) {
      const rows = atlasRows(i);
      const { children, assessed, states, households, metrics } = summarize(rows);
      expect(states.low + states.high + states.reference).toBe(assessed);
      expect(metrics.coverage.n).toBe(children);
      expect(metrics.coverage.value).toBeCloseTo((100 * assessed) / children);
      expect(metrics.outside.value).toBeCloseTo((100 * (states.low + states.high)) / assessed);
      expect(metrics.outside.n).toBe(assessed);
      expect(rows.some((site) => site.metrics.outside.value === null)).toBe(true);
      for (const m of atlasMetrics) {
        const value = metrics[m.id];
        if (m.id === "weightAge") expect(value.total).toBeLessThan(children);
        else expect(value.total).toBe({ niños: children, hogares: households, comedores: rows.length }[m.base]);
        if (m.id !== "coverage") expect(value.n).toBeLessThan(value.total);
        expect(value.n).toBeGreaterThan(0);
        expect(value.value).toBeCloseTo(((m.unit === "%" ? 100 : 1) * value.sum) / value.n);
      }
    }
  });

  it("assigns one age per wave, de-duplicates households and preserves site context", () => {
    for (const [i] of atlasWaves.entries()) {
      const full = summarize(atlasRows(i));
      const byAge = atlasAges.map((age) => summarize(atlasRows(i, { age })));
      expect(byAge.reduce((a, x) => a + x.children, 0)).toBe(full.children);
      expect(byAge.reduce((a, x) => a + x.households, 0)).toBeGreaterThan(full.households);
      for (const age of ["", ...atlasAges]) {
        const row = atlasRows(i, { age })[0];
        const members = atlasChildren(row.id, i, age);
        const homes = new Map(members.map((x) => [x.householdId, x.household]));
        expect(members).toHaveLength(row.children);
        expect(members.filter((x) => x.states[i] === "reference")).toHaveLength(row.states.reference);
        expect(homes.size).toBe(row.households);
        expect([...homes.values()].filter((x) => x.income)).toHaveLength(row.metrics.income.sum);
        expect([...homes.values()].filter((x) => x.income !== null)).toHaveLength(row.metrics.income.n);
        const site = atlasRows(i, { search: row.id })[0];
        expect(row.metrics.ndvi).toEqual(site.metrics.ndvi);
      }
    }
  });

  it("handles searches and invalid or empty slices without turning missing values into zeros", () => {
    const site = atlasRows(1, { search: " SIM-c003 " })[0];
    expect(site.id).toBe("SIM-C003");
    expect(atlasRows(1, { search: "cordoba" })).toEqual(atlasRows(1, { locality: atlasLocalities[0] }));
    expect(atlasRows(1, { locality: atlasLocalities[1], search: site.id })).toEqual([]);
    expect(atlasRows(4)).toEqual([]);
    expect(atlasRows(0, { age: "unknown" })).toEqual([]);
    expect(atlasChildren("DEMO-C01")).toEqual([]);
    const value = summarize([]).metrics.outside.value;
    expect(value).toBeNull();
    expect(formatMetric(atlasMetrics[0], value)).toBe("Sin dato");
    expect(formatMetric(atlasMetrics[0], 0)).toBe("0,0 %");
  });

  it("requires complete food-access responses and counts each eligible household once per cut", () => {
    const cases = new Set<string>();
    for (const wave of atlasWaves.keys()) {
      for (const age of ["", ...atlasAges]) {
        for (const site of atlasRows(wave, { age }).slice(0, 8)) {
          const children = atlasChildren(site.id, wave, age);
          const homes = [...new Map(children.map((child) => [child.householdId, child.household])).values()];
          for (const home of homes) {
            const pair = [home.reducedPortion, home.skippedMeal];
            cases.add(pair.map(String).join(","));
            expect(home.foodRestriction).toBe(pair.includes(null) ? null : pair.includes(true));
          }
          for (const id of ["reducedPortion", "skippedMeal", "foodRestriction"] as const) {
            const n = homes.filter((h) => h[id] !== null).length;
            const sum = homes.filter((h) => h[id]).length;
            expect(site.metrics[id]).toEqual({ total: homes.length, n, sum, value: n ? (100 * sum) / n : null });
          }
        }
      }
    }
    expect(cases.size).toBe(9);
  });
});
