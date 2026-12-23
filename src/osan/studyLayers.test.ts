import { describe, expect, it } from "vitest";
import { layerKey, pointKey, parsePointKey, paint, mapLayer } from "./studyLayers";
import type { StudyBase, StudyRow, LayerSpec } from "./studyLayers";
import type { Variable } from "./bases";

const variable: Variable = { id: 7, label: "Consumo", dimension: "Prueba", kind: "number" };
const base: StudyBase = { id: 1, name: "Base A", total: 2, located: 2, variables: [variable] };
const layer: LayerSpec = { baseId: 1, variableId: 7, number: 1, visible: true };
const rows: StudyRow[] = [
  { n: 0, lat: 10, lng: 20, value: 1 },
  { n: 1, lat: 10, lng: 20, value: 9 },
  { n: 2, lat: 91, lng: 20, value: null },
  ];

describe("study layer mapping", () => {
  it("keeps identities separate and rejects invalid keys", () => {
    expect(layerKey(1, 7)).not.toBe(layerKey(2, 7));
    expect(pointKey(1, 7, 0)).not.toBe(pointKey(2, 7, 0));
    expect(parsePointKey(pointKey(1, 7, 0))).toEqual({ baseId: 1, variableId: 7, row: 0 });
    expect(parsePointKey("1:7:-1")).toBeNull();
    expect(parsePointKey("9007199254740992:7:0")).toBeNull();
    expect(parsePointKey("1:7")).toBeNull();
  });
  it("maps coincident records from separate bases without joining them", () => {
    const a = mapLayer(base, variable, layer, rows);
    const b = mapLayer({ ...base, id: 2, name: "Base B" }, variable, { ...layer, baseId: 2, number: 2 }, rows);
    expect(a.points).toHaveLength(2);
    expect(b.points).toHaveLength(2);
    expect(new Set([...a.points, ...b.points].map((p) => p.id)).size).toBe(4);
    expect(a.points.map((p) => p.name)).toEqual(["Capa 1 · Registro 1", "Capa 1 · Registro 2"]);
    expect(b.points.map((p) => p.name)).toEqual(["Capa 2 · Registro 1", "Capa 2 · Registro 2"]);
    expect(a.points.map((p) => p.id)).toEqual(["1:7:0", "1:7:1"]);
    expect(a.points.map((p) => p.layer)).toEqual([1, 1]);
    expect(b.points.map((p) => p.layer)).toEqual([2, 2]);
    expect(a.legend.reduce((sum, item) => sum + item.n, 0)).toBe(2);
    expect(mapLayer(base, variable, { ...layer, baseId: 2 }, rows).points).toEqual([]);
  });
  it("accounts for numeric and missing values", () => {
    const p = paint("number", [...rows.slice(0, 2), { n: 3, lat: 0, lng: 0, value: null }]);
    expect(p.of(1)).not.toBe(p.of(9));
    expect(p.legend.reduce((sum, item) => sum + item.n, 0)).toBe(3);
    expect(p.legend.find((item) => item.label === "Sin dato")?.n).toBe(1);
    const empty = paint("number", [{ n: 0, lat: 0, lng: 0, value: null }]);
    expect(empty.legend[0]?.n).toBe(1);
    expect(paint("number", []).legend).toEqual([]);
  });
  it("groups the remaining categories and counts missing values", () => {
    const categories: StudyRow[] = Array.from({ length: 9 }, (_, n) => ({ n, lat: 0, lng: 0, value: `C${n}` }));
    categories.push({ n: 9, lat: 0, lng: 0, value: null });
    const p = paint("category", categories);
    expect(p.legend.find((item) => item.label === "Otros")?.n).toBe(2);
    expect(p.legend.find((item) => item.label === "Sin dato")?.n).toBe(1);
    expect(p.legend.reduce((sum, item) => sum + item.n, 0)).toBe(10);
  });
});
