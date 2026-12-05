import { describe, it, expect } from "vitest";
import { atlasRows, atlasMetrics } from "./atlasData";
import { csv, paint, palette } from "./atlasView";

describe("Atlas presentation", () => {
  it("uses inclusive lower bounds and distinguishes zero from missing data", () => {
    const m = atlasMetrics[0];
    expect([0, ...m.breaks, null].map((v) => paint(m, v))).toEqual(palette);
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
