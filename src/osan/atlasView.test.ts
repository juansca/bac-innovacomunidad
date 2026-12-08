import { describe, it, expect } from "vitest";
import { atlasRows, atlasMetrics } from "./atlasData";
import { csv, paint, scaleFor, tones } from "./atlasView";
import { changeColor } from "./atlasTime";

describe("Atlas presentation", () => {
  it("uses inclusive lower bounds and distinguishes zero from missing data", () => {
    for (const m of atlasMetrics) {
      expect([m.breaks[0] - 1, ...m.breaks, null].map((v) => paint(m, v))).toEqual(scaleFor(m).levels);
      expect(paint(m, null)).toBe(tones.gray);
      expect(changeColor(m, null)).toBe(tones.gray);
    }
  });

  it("reverses directional colors for coverage versus adverse indicators", () => {
    const m = atlasMetrics[0];
    const coverage = atlasMetrics.find((m) => m.id === "coverage")!;
    expect([0, 20, 30, 40].map((v) => paint(m, v))).toEqual([tones.green, tones.yellow, tones.amber, tones.red]);
    expect([0, 75, 85, 95].map((v) => paint(coverage, v))).toEqual([
      tones.red,
      tones.amber,
      tones.yellow,
      tones.green,
    ]);
    expect([-2, 0, 2].map((v) => changeColor(coverage, v))).toEqual([tones.red, tones.yellow, tones.green]);
    expect([-2, 0, 2].map((v) => changeColor(m, v))).toEqual([tones.green, tones.yellow, tones.red]);
  });

  it("avoids assigning desirability to body measurements, environment or receipt of aid", () => {
    for (const id of [
      "bmi",
      "height",
      "weight",
      "bmiAge",
      "heightAge",
      "weightAge",
      "ndvi",
      "ndbi",
      "temperature",
      "transfer",
      "assistance",
    ]) {
      const m = atlasMetrics.find((m) => m.id === id)!;
      expect(m.favorable).toBe("neutral");
      for (const color of [...scaleFor(m).levels, ...scaleFor(m).change]) {
        expect([tones.green, tones.red]).not.toContain(color);
      }
    }
  });

  it("exports disjoint synthetic site aggregates and retains empty values", () => {
    const rows = atlasRows(3);
    const file = csv(rows, "Nov 2026", "");
    const lines = file.split("\r\n");
    expect(lines).toHaveLength(1 + 480 * atlasMetrics.length);
    expect(
      lines
        .slice(1)
        .every((line) => line.startsWith("SIMULADO;Nov 2026;Todas;SIM-C") && line.split(";").length === 16),
    ).toBe(true);
    expect(lines.some((line) => line.endsWith(";"))).toBe(true);
    expect(file).not.toMatch(/SIM-[NH]/);
  });
});
