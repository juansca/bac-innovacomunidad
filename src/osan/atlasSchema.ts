// Contract for disjoint site-level aggregates. No individual identifiers belong here.
export type AtlasState = "reference" | "low" | "high";
export type AtlasLocation = {
  id: string;
  name: string;
  locality: string;
  lat: number;
  lng: number;
};

// For percentages sum counts positives. For means sum adds the original values.
// n counts known values and total includes missing observations.
export type Measure = { sum: number; n: number; total: number; value: number | null };
export type AtlasSummary = {
  children: number;
  households: number;
  assessed: number;
  states: Record<AtlasState, number>;
  metrics: Record<string, Measure>;
};
export type AtlasRow = AtlasLocation & AtlasSummary;
export type AtlasFilters = { locality?: string; age?: string; search?: string };

export const atlasAges = ["2–5 años", "6–11 años", "12–17 años"];
export const atlasWaves = ["Feb 2026", "May 2026", "Ago 2026", "Nov 2026"];
export const atlasDimensions = [
  "Nutrición",
  "Condiciones socioeconómicas",
  "Ambiente",
  "Políticas públicas",
  "Entorno alimentario",
];

export type AtlasMetric = {
  id: string;
  dimension: string;
  label: string;
  unit: string;
  decimals: number;
  description: string;
  base: "niños" | "hogares" | "comedores";
  breaks: [number, number, number];
};

const [nutrition, social, environment, policy, food] = atlasDimensions;

// Map cut points describe the simulation. They are not clinical thresholds.
export const atlasMetrics: AtlasMetric[] = [
  {
    id: "outside",
    dimension: nutrition,
    label: "Fuera de referencia",
    base: "niños",
    unit: "%",
    decimals: 1,
    breaks: [20, 30, 40],
    description:
      "Niños con categoría simulada baja o alta entre quienes tienen dato en el corte. La clasificación es ficticia y carece de valor diagnóstico.",
  },
  {
    id: "low",
    dimension: nutrition,
    label: "Por debajo de referencia",
    base: "niños",
    unit: "%",
    decimals: 1,
    breaks: [5, 10, 15],
    description:
      "Niños con categoría baja entre quienes tienen dato. El estado se asigna por simulación, sin tablas clínicas.",
  },
  {
    id: "high",
    dimension: nutrition,
    label: "Por encima de referencia",
    base: "niños",
    unit: "%",
    decimals: 1,
    breaks: [10, 20, 30],
    description:
      "Niños con categoría alta entre quienes tienen dato. El estado se asigna por simulación, sin tablas clínicas.",
  },
  {
    id: "coverage",
    dimension: nutrition,
    label: "Cobertura del registro",
    base: "niños",
    unit: "%",
    decimals: 1,
    breaks: [75, 85, 95],
    description: "Niños con categoría nutricional asignada sobre todos los niños del grupo seleccionado.",
  },
  {
    id: "income",
    dimension: social,
    label: "Ingresos irregulares",
    base: "hogares",
    unit: "%",
    decimals: 1,
    breaks: [30, 45, 60],
    description:
      "Hogares con ingresos irregulares durante el mes entre los que tienen respuesta. Cada hogar se cuenta una vez por corte.",
  },
  {
    id: "crowding",
    dimension: social,
    label: "Más de 3 por dormitorio",
    base: "hogares",
    unit: "%",
    decimals: 1,
    breaks: [10, 20, 30],
    description:
      "Hogares con más de tres personas por habitación usada para dormir, entre los que tienen respuesta.",
  },
  {
    id: "water",
    dimension: social,
    label: "Sin agua de red",
    base: "hogares",
    unit: "%",
    decimals: 1,
    breaks: [5, 10, 20],
    description: "Hogares sin conexión domiciliaria a la red de agua entre los que tienen respuesta.",
  },
  {
    id: "ndvi",
    dimension: environment,
    label: "Verdor · NDVI",
    base: "comedores",
    unit: "",
    decimals: 2,
    breaks: [0.25, 0.4, 0.55],
    description:
      "Índice de vegetación sin unidad. Se simula el promedio mensual en un radio de 1 km por comedor. Al agrupar, cada comedor con dato pesa igual.",
  },
  {
    id: "temperature",
    dimension: environment,
    label: "Temperatura superficial",
    base: "comedores",
    unit: "°C",
    decimals: 1,
    breaks: [24, 30, 36],
    description:
      "Temperatura diurna de la superficie, simulada para el mes en un radio de 1 km por comedor. Se promedian los comedores con dato.",
  },
  {
    id: "ndbi",
    dimension: environment,
    label: "Área construida · NDBI",
    base: "comedores",
    unit: "",
    decimals: 2,
    breaks: [-0.15, 0, 0.15],
    description:
      "Índice normalizado de áreas construidas, sin unidad. Se simula el promedio mensual en un radio de 1 km por comedor.",
  },
  {
    id: "transfer",
    dimension: policy,
    label: "Transferencia pública",
    base: "hogares",
    unit: "%",
    decimals: 1,
    breaks: [45, 60, 75],
    description:
      "Hogares que recibieron una transferencia monetaria pública durante el mes, entre los que tienen respuesta. Se desconoce la elegibilidad.",
  },
  {
    id: "assistance",
    dimension: policy,
    label: "Asistencia alimentaria",
    base: "hogares",
    unit: "%",
    decimals: 1,
    breaks: [25, 40, 55],
    description:
      "Hogares que recibieron una prestación alimentaria pública durante el mes, entre los que tienen respuesta. Se desconoce la elegibilidad.",
  },
  {
    id: "produce",
    dimension: food,
    label: "Oferta de frutas y verduras",
    base: "comedores",
    unit: "locales",
    decimals: 1,
    breaks: [3, 6, 9],
    description:
      "Cantidad media de locales que venden frutas o verduras frescas en un radio de 1 km por comedor con dato.",
  },
  {
    id: "service",
    dimension: food,
    label: "Frecuencia del servicio",
    base: "comedores",
    unit: "días/sem.",
    decimals: 1,
    breaks: [3, 5, 6],
    description: "Promedio de días semanales con servicio de comida entre los comedores con dato en el mes.",
  },
  {
    id: "freshMeals",
    dimension: food,
    label: "Comidas con verduras",
    base: "comedores",
    unit: "días/sem.",
    decimals: 1,
    breaks: [1, 3, 5],
    description: "Promedio de días semanales con verduras en el menú entre los comedores con dato en el mes.",
  },
];

export function formatMetric(metric: AtlasMetric, value: number | null): string {
  if (value === null) return "Sin dato";
  const formatted = value.toFixed(metric.decimals).replace(".", ",");
  return metric.unit ? `${formatted} ${metric.unit}` : formatted;
}
