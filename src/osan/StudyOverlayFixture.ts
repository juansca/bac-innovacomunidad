import type { StudyBase, StudyRow } from "./studyLayers";

// Solo para prueba visual: no contiene datos reales ni consulta a la API.
export const fixtureBases: StudyBase[] = [
  { id: 1, name: "Base sintética A", total: 3, located: 3, variables: [{ id: 7, label: "Consumo de prueba", dimension: "Medición", kind: "number" }, { id: 9, label: "Categoría A", dimension: "Grupo", kind: "category" }] },
  { id: 2, name: "Base sintética B", total: 3, located: 3, variables: [{ id: 8, label: "Categoría de prueba", dimension: "Grupo", kind: "category" }, { id: 10, label: "Cantidad B", dimension: "Medición", kind: "number" }] },
  ];

const rows: Record<string, StudyRow[]> = {
  "1:7": [{ n: 1, lat: 0, lng: 0, value: 1 }, { n: 2, lat: 0, lng: 0.08, value: 9 }, { n: 3, lat: 0.08, lng: 0.04, value: null }],
  "2:8": [{ n: 1, lat: 0, lng: 0, value: "A" }, { n: 2, lat: -0.08, lng: -0.04, value: "B" }, { n: 3, lat: 0.04, lng: 0.08, value: "A" }],
  "1:9": [{ n: 1, lat: 0, lng: 0, value: "X" }],
  "2:10": [{ n: 1, lat: 0, lng: 0, value: 3 }],
};

export async function api(path: string): Promise<unknown> {
  const params = new URLSearchParams(path.split("?")[1] ?? "");
  if (params.has("point")) return [{ label: "Ejemplo sintético", dimension: "Prueba", value: "Sin datos reales" }];
  return rows[`${params.get("base")}:${params.get("variable")}`] ?? [];
}
