import { expect, it } from "vitest";
import { band, legend, checkCube, proportions, pct, type Cube } from "./surveyCube";
const c = (k: number | null, n = 100) => ({ n, k, missing: 0 });
it("does not plot reserved results as zero", () => {
  expect(pct(c(null))).toBe("Reservado");
  expect(band(c(4), false)).toBe(4);
  expect(proportions(c(6, 14))).toBeNull();
  expect(proportions(c(97))).toBeNull();
  expect(proportions(c(5, 15))).not.toBeNull();
});
it("keeps descriptive and adverse scales separate and fixed", () => {
  expect(band(c(30), true)).toBe(3);
  expect(band(c(30), false)).toBe(1);
  expect(legend(true)[4]).toEqual(legend(false)[4]);
});
it("rejects another source and individual geolocation", () => {
  const cube = {
    study: [{ n: 200 }],
    metrics: [{}],
    areas: ["capital", "rest", "east"].map((id) => ({ id })),
    source: { schemaVersion: 1, id: "bank" },
    geometry: { features: [{ geometry: { type: "Point" } }] },
  };
  expect(() => checkCube(cube as unknown as Cube)).toThrow("Cobertura incompatible");
  cube.source.id = "kobo-cordoba-20261205";
  expect(() => checkCube(cube as unknown as Cube)).toThrow("Mapa incompatible");
});
