import { atlasMetrics, type AtlasMetric, type AtlasRow } from "./atlasSchema";

export const tones = {
  green: "#107744",
  yellow: "#edc735",
  amber: "#ea861b",
  red: "#bf2540",
  gray: "#667284",
  blue: "#28659c",
} as const;
const { green, yellow, amber, red, gray, blue } = tones;

// Legend order is always numeric. The last swatch is reserved for unavailable data.
const scales = {
  lower: {
    levels: [green, yellow, amber, red, gray],
    change: [green, yellow, red, gray],
    hint: "Menor es más favorable",
  },
  higher: {
    levels: [red, amber, yellow, green, gray],
    change: [red, yellow, green, gray],
    hint: "Mayor es más favorable",
  },
  neutral: {
    levels: ["#9adced", "#48a1ce", blue, "#332467", gray],
    change: [blue, "#abdbe3", "#752785", gray],
    hint: "Escala descriptiva",
  },
} as const;
export const scaleFor = (metric: AtlasMetric) => scales[metric.favorable];
export const count = (value: number) => String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
export const decimal = (n: number) => String(n).replace(".", ",");

export function paint(metric: AtlasMetric, value: number | null) {
  return scaleFor(metric).levels[
    value === null || !Number.isFinite(value) ? 4 : metric.breaks.filter((cut) => value >= cut).length
  ];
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
