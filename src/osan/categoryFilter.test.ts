import { describe, it, expect } from "vitest";
import { atlasMetrics, atlasRows } from "./atlasData";
import { timeFrame } from "./atlasTime";
import { mapBands, toggleBand } from "./categoryFilter";
import { tones } from "./atlasView";

describe("map category controls", () => {
  it("toggles in legend order after isolating a color and permits an empty map", () => {
    const { red, amber, yellow, green, gray } = tones;
    const colors = [green, yellow, amber, red, gray];
    const solo = [red];
    expect(toggleBand(colors, solo, yellow)).toEqual([yellow, red]);
    expect(toggleBand(colors, solo, red)).toEqual([]);
    expect(toggleBand(colors, [], gray)).toEqual([gray]);
    expect(solo).toEqual([red]);
  });

  it("counts sites before grouping or filtering, including empty and unavailable categories", () => {
    const cuts = [atlasRows(0), atlasRows(1)];
    for (const metric of atlasMetrics) {
      for (const mode of ["slice", "delta", "pool"] as const) {
        const frame = timeFrame(cuts, metric, mode, 0, 1);
        const bands = mapBands(frame, metric, mode === "delta");
        expect(bands.every((b) => b.label && b.name)).toBe(true);
        expect(bands.reduce((sum, b) => sum + b.n, 0)).toBe(frame.points.length);
        expect(bands.at(-1)?.name).toBe("gris");
        for (const b of bands) {
          expect(b.n).toBe(frame.points.filter((p) => p.color === b.color).length);
        }
      }
    }
  });

  it("describes zero-count bands, inverted colors and descriptive scales", () => {
    function empty(id: string, delta = false) {
      const metric = atlasMetrics.find((m) => m.id === id)!;
      return mapBands(timeFrame([[], []], metric, delta ? "delta" : "slice", 0, 1), metric, delta);
    }
    expect(empty("coverage")[0]).toMatchObject({ name: "rojo", label: "< 75", n: 0 });
    expect(empty("outside", true)[0]).toMatchObject({ name: "verde", label: "Bajó" });
    expect(empty("ndbi")[0]).toMatchObject({ name: "celeste", label: "< -0,15" });
    expect(empty("weightAge").at(-1)?.label).toBe("Sin dato / no aplica");
  });
});
