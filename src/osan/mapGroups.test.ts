import { describe, expect, it } from "vitest";
import { diameter, groupPoints, ring } from "./mapGroups";

function point(i: number) {
  return {
    id: String(i),
    name: String(i),
    color: i % 2 ? "#0b6" : "#fcc",
    label: String(i),
    lat: i % 13,
    lng: Math.floor(i / 13),
  };
}
const sites = Array.from({ length: 480 }, (_, i) => point(i));

describe("projected atlas markers", () => {
  it("accounts for all sites exactly once, including absent values and coincident locations", () => {
    const points = [...sites, { ...point(0), id: "extra", color: "#999", label: "Sin dato" }];
    const groups = groupPoints(points, (p) => ({ x: p.lng * 12, y: p.lat * 12 }));
    expect(groups.flatMap((g) => g.sites.map((s) => s.id)).sort()).toEqual(points.map((s) => s.id).sort());
    for (const [i, a] of groups.entries()) {
      for (const b of groups.slice(i + 1)) {
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(
          (diameter(a.sites.length) + diameter(b.sites.length)) / 2,
        );
      }
    }
  });

  it("preserves membership across reordered results and separates points at higher zoom", () => {
    const near = (p: ReturnType<typeof point>) => ({ x: p.lng * 6, y: p.lat * 6 });
    const far = (p: ReturnType<typeof point>) => ({ x: p.lng * 100, y: p.lat * 100 });
    expect(groupPoints(sites, near)).toEqual(groupPoints([...sites].reverse(), near));
    expect(groupPoints(sites, far)).toHaveLength(480);
  });

  it("counts sites equally in legend order, retaining the missing-value band", () => {
    const points = [point(0), point(1), point(2), { ...point(3), color: "#999" }];
    expect(ring(points, ["#0b6", "#fcc", "#999"])).toEqual(
      "conic-gradient(#0b6 0turn 0.25turn,#fcc 0.25turn 0.75turn,#999 0.75turn 1turn)",
    );
  });
});
