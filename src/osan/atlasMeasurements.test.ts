import { describe, expect, it } from "vitest";
import { atlasAges, atlasRows, atlasWaves, atlasChildren, summarize } from "./atlasData";
import { generateVisit, weightAgeEligible, visitFields } from "./atlasMeasurements";

describe("synthetic measurements", () => {
  it("keeps the age boundary separate from missing observations", () => {
    expect([23, 24, 119, 120, 121, 215].map(weightAgeEligible)).toEqual([false, true, true, true, false, false]);
    const result = generateVisit({ key: 111, initialMonths: 120, states: ["low"] }, 0);
    const after = generateVisit({ key: 111, initialMonths: 121, states: ["low"] }, 0);
    expect(result.weightAge).not.toBeNull();
    expect(after.weightAge).toBeNull();
    expect(after.weight).not.toBeNull();
    const teens = summarize(atlasRows(3, { age: atlasAges[2] }));
    expect(teens.metrics.weightAge).toEqual({ sum: 0, n: 0, total: 0, value: null });
    expect(teens.metrics.weight.n).toBeGreaterThan(0);
  });

  it("uses BMI from each recorded pair and generates age differences with simulated signs", () => {
    for (const child of atlasChildren("SIM-C001")) {
      let lastHeight = 0;
      child.visits.forEach((visit, i) => {
        const state = child.states[i];
        expect(visit.sex).toBe(child.visits[0].sex);
        expect(visit.months).toBe(child.visits[0].months + 3 * i);
        expect(visit.bmi === null).toBe(state === null);
        if (state) {
          expect(visit.height).toBeGreaterThan(lastHeight);
          lastHeight = visit.height!;
          expect(visit.bmi).toBeCloseTo(visit.weight! / (visit.height! / 100) ** 2, 8);
          if (state === "low") expect(visit.bmiAge).toBeLessThan(-0.5);
          if (state === "high") expect(visit.bmiAge).toBeGreaterThan(0.5);
          if (state === "reference") expect(Math.abs(visit.bmiAge!)).toBeLessThan(0.5);
        }
        if (visit.fruit !== null) {
          expect(Number.isInteger(visit.fruit)).toBe(true);
          expect(visit.fruit).toBeGreaterThanOrEqual(0);
          expect(visit.fruit).toBeLessThanOrEqual(7);
        }
      });
    }
  });

  it("reconciles all aggregate denominators and sums with individual visits", () => {
    for (const [wave] of atlasWaves.entries()) {
      for (const age of ["", ...atlasAges]) {
        const row = atlasRows(wave, { age })[2];
        const visits = atlasChildren(row.id, wave, age).map((child) => child.visits[wave]);
        for (const field of visitFields) {
          const eligible = visits.filter((visit) => field !== "weightAge" || weightAgeEligible(visit.months));
          const known = eligible.filter((visit) => visit[field] !== null);
          const m = row.metrics[field];
          expect(m.n).toBe(known.length);
          expect(m.total).toBe(eligible.length);
          expect(m.sum).toBeCloseTo(known.reduce((sum, visit) => sum + Number(visit[field]), 0));
          if (!known.length) expect(m.value).toBeNull();
        }
      }
    }
  });
});
