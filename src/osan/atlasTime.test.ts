import { describe, it, expect } from "vitest";
import { timeFrame, changeLabel, changeColor } from "./atlasTime";
import { tones } from "./atlasView";
import { atlasMetrics, atlasRows, summarize } from "./atlasData";
import { route, path, sections, views, type Area, type Audience } from "./AtlasAudience";

const metric = atlasMetrics[0];
const group = (id: string, sum: number, n: number) => ({
  ...atlasRows()[0],
  id,
  metrics: { [metric.id]: { sum, n, total: 10, value: n ? (100 * sum) / n : null } },
});

describe("temporal queries", () => {
  const cuts = [
    [group("1", 3, 5), group("2", 0, 0), group("3", 2, 10)],
    [group("1", 1, 4), group("2", 6, 6)],
  ];
  it("compares matched sites and leaves incomplete pairs missing", () => {
    const { overall, items } = timeFrame(cuts, metric, "delta", 0, 1);
    expect(overall).toMatchObject({ sites: 3, matched: 1, value: -35, display: "-35,0 pp" });
    expect(items.map((s) => s.stat.value)).toEqual([-35, null, null]);
    expect(changeLabel(metric, -0.0001)).toBe("0,0 pp");
    expect(changeColor(metric, 0.0001)).toBe(tones.yellow);
  });
  it("pools counts across cuts instead of averaging percentages", () => {
    const { overall } = timeFrame(cuts, metric, "pool", 0, 1);
    expect(overall).toMatchObject({ sites: 3, value: 48, current: { sum: 12, n: 25, total: 50 } });
  });
  it("reconciles single cuts with atlas statistics and handles ineligibility", () => {
    const all = [atlasRows(3, { age: "12–17 años" })];
    const stats = summarize(all[0]);
    for (const m of atlasMetrics) {
      const frame = timeFrame(all, m, "slice", 0, 0);
      expect(frame.overall.current).toEqual(stats.metrics[m.id]);
      if (m.id === "weightAge") expect(frame.overall.display).toBe("No aplica");
    }
  });
  it("round-trips audience and module deep links", () => {
    for (const view of Object.keys(views) as Audience[])
      for (const area of Object.keys(sections) as Area[]) {
        expect(route(path(view, area))).toEqual({ view, area });
      }
    // Reached from its own header button, not from the tabs.
    expect(route(path("publico", "usuarios"))).toEqual({ view: "publico", area: "usuarios" });
  });
});
