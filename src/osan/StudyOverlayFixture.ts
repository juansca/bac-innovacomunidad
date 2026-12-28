import type { StudyBase, StudyRow } from "./studyLayers";

// Solo para prueba visual: no contiene datos reales ni consulta a la API.
export const fixtureBases: StudyBase[] = [
  { id: 1, name: "Base sintética A", total: 3, located: 3, variables: [{ id: 7, label: "Consumo de prueba", dimension: "Medición", kind: "number" }, { id: 9, label: "Categoría A", dimension: "Grupo", kind: "category" }] },
  { id: 2, name: "Base sintética B", total: 3, located: 3, variables: [{ id: 8, label: "Categoría de prueba", dimension: "Grupo", kind: "category" }, { id: 10, label: "Cantidad B", dimension: "Medición", kind: "number" }] },
  ];

// Base A: siete registros a pocas cuadras y cinco dispersos en la periferia, para ver los dos tamaños de área.
const places: Record<string, [number, number][]> = {
  1: [[-31.4, -64.18], [-31.401, -64.181], [-31.399, -64.179], [-31.402, -64.178], [-31.398, -64.182], [-31.4005, -64.1775], [-31.4015, -64.1825],
    [-31.32, -64.3], [-31.335, -64.315], [-31.31, -64.32], [-31.33, -64.285], [-31.345, -64.3]],
  2: [[-31.42, -64.19], [-31.421, -64.192], [-31.419, -64.188], [-31.423, -64.191], [-31.418, -64.193], [-31.422, -64.187]],
};
const values: Record<string, StudyRow["value"][]> = {
  "1:7": [1, 9, null, 4, 6, 2, 8, 3, 7, 5, null, 9],
  "1:9": ["X", "Y", "X", "X", "Y", null, "X", "Y", "Y", "X", "X", "Y"],
  "2:8": ["A", "B", "A", "A", "B", "A"],
  "2:10": [3, 1, 4, 1, 5, 9],
};

export async function api(path: string): Promise<unknown> {
  const params = new URLSearchParams(path.split("?")[1] ?? "");
  if (params.has("point")) return [{ label: "Ejemplo sintético", dimension: "Prueba", value: "Sin datos reales" }];
  const base = params.get("base") ?? "";
  return (values[`${base}:${params.get("variable")}`] ?? []).map((value, n): StudyRow => ({ n, lat: places[base][n][0], lng: places[base][n][1], value }));
}
