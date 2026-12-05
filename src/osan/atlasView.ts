import { atlasMetrics, type AtlasMetric, type AtlasRow } from "./atlasSchema";

export const palette = ["#138475", "#60ac98", "#d59a28", "#c65340", "#707687"];
export const count = (value: number) => String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
export const decimal = (n: number) => String(n).replace(".", ",");

export function paint(metric: AtlasMetric, value: number | null) {
  return palette[value === null ? 4 : metric.breaks.filter((cut) => value >= cut).length];
}

// Long format preserves missing values and sufficient statistics for aggregation.
export function csv(rows: AtlasRow[], date: string, age: string) {
  const fields = [
    "tipo",
    "corte",
    "edad",
    "comedor",
    "localidad",
    "lat_sim",
    "lon_sim",
    "dimension",
    "indicador",
    "codigo",
    "base",
    "unidad",
    "suma",
    "con_dato",
    "total",
    "valor",
  ];
  const lines = [fields.join(";")];
  for (const row of rows) {
    for (const m of atlasMetrics) {
      const { sum, n, total, value } = row.metrics[m.id];
      lines.push(
        [
          "SIMULADO",
          date,
          age || "Todas",
          row.id,
          row.locality,
          decimal(row.lat),
          decimal(row.lng),
          m.dimension,
          m.label,
          m.id,
          m.base,
          m.unit || "índice",
          n ? decimal(sum) : "",
          n,
          total,
          value === null ? "" : decimal(value),
        ].join(";"),
      );
    }
  }
  return "\uFEFF" + lines.join("\r\n");
}

export function downloadCut(rows: AtlasRow[], date: string, age: string) {
  const url = URL.createObjectURL(new Blob([csv(rows, date, age)], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "OSAN-SIMULADO-" + date.replace(" ", "-") + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
