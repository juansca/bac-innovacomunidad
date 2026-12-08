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
// n counts known values. total counts eligible observations including missing values.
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
  "Inseguridad alimentaria",
];

export type AtlasMetric = {
  id: string;
  dimension: string;
  label: string;
  unit: string;
  decimals: number;
  description: string;
  note?: string;
  base: "niños" | "hogares" | "comedores";
  favorable: "higher" | "lower" | "neutral";
  breaks: [number, number, number];
};

const [nutrition, social, environment, policy, food, insecurity] = atlasDimensions;
const ageNote = "Diferencia frente a una curva ficticia por edad en meses y sexo.";
const accessNote = "Por falta de recursos en los últimos 30 días. Señal simulada sin validación.";

// Map cut points describe the simulation. They are not clinical thresholds.
export const atlasMetrics: AtlasMetric[] = [
  {
    id: "outside",
    favorable: "lower",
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
    favorable: "lower",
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
    favorable: "lower",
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
    favorable: "higher",
    dimension: nutrition,
    label: "Cobertura del registro",
    base: "niños",
    unit: "%",
    decimals: 1,
    breaks: [75, 85, 95],
    description: "Niños con categoría nutricional asignada sobre todos los niños del grupo seleccionado.",
  },
  {
    id: "weight",
    favorable: "neutral",
    dimension: nutrition,
    label: "Peso medio",
    base: "niños",
    unit: "kg",
    decimals: 1,
    breaks: [26, 34, 42],
    description: "Promedio de los pesos individuales simulados del corte. Depende de las edades del grupo.",
  },
  {
    id: "height",
    favorable: "neutral",
    dimension: nutrition,
    label: "Talla media",
    base: "niños",
    unit: "cm",
    decimals: 1,
    breaks: [127, 136, 145],
    description: "Promedio de las tallas individuales simuladas del corte. Depende de las edades del grupo.",
  },
  {
    id: "bmi",
    favorable: "neutral",
    dimension: nutrition,
    label: "IMC medio",
    base: "niños",
    unit: "kg/m²",
    decimals: 2,
    breaks: [16.8, 17.5, 18.2],
    description:
      "Para cada niño se divide el peso en kg por la talla en metros al cuadrado. Se promedian los índices individuales con dato. La categoría simulada interviene en la generación de los valores.",
  },
  {
    id: "weightAge",
    favorable: "neutral",
    dimension: nutrition,
    label: "Peso/edad · desvío",
    base: "niños",
    unit: "kg",
    decimals: 2,
    breaks: [-0.4, 0, 0.4],
    note: "Solo de 24 a 120 meses. " + ageNote,
    description:
      "De 24 a 120 meses inclusive. Peso de cada niño menos el valor de una curva ficticia para su edad en meses y sexo, promediado en kg. Se excluyen del total los niños fuera de ese rango. Sin interpretación clínica.",
  },
  {
    id: "heightAge",
    favorable: "neutral",
    dimension: nutrition,
    label: "Talla/edad · desvío",
    base: "niños",
    unit: "cm",
    decimals: 2,
    breaks: [-0.8, 0, 0.8],
    note: ageNote,
    description:
      "Media en cm de las diferencias entre cada talla y el valor de una curva ficticia para la edad en meses y el sexo del niño. Sin interpretación clínica.",
  },
  {
    id: "bmiAge",
    favorable: "neutral",
    dimension: nutrition,
    label: "IMC/edad · desvío",
    base: "niños",
    unit: "kg/m²",
    decimals: 2,
    breaks: [-0.12, 0, 0.12],
    note: ageNote,
    description:
      "Media de las diferencias entre cada IMC y el valor de una curva ficticia para la edad en meses y el sexo del niño. El generador incorpora la categoría simulada. Sin interpretación clínica.",
  },
  {
    id: "fruit",
    favorable: "higher",
    dimension: nutrition,
    label: "Consumo de fruta",
    base: "niños",
    unit: "días/sem.",
    decimals: 1,
    breaks: [3.2, 3.5, 3.8],
    description:
      "Días con consumo de fruta en los últimos siete días, en promedio entre los niños con respuesta ficticia. Describe frecuencia. No estima porciones, nutrientes ni calidad global de la dieta.",
  },
  {
    id: "pallor",
    favorable: "lower",
    dimension: nutrition,
    label: "Palidez registrada",
    base: "niños",
    unit: "%",
    decimals: 1,
    breaks: [5, 10, 15],
    note: "Signo ficticio sin valor diagnóstico.",
    description:
      "Niños con palidez entre quienes tienen respuesta afirmativa o negativa en el corte. El signo se genera al azar como ejemplo de registro clínico, sin inferir causa ni diagnóstico.",
  },
  {
    id: "income",
    favorable: "lower",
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
    favorable: "lower",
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
    favorable: "lower",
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
    favorable: "neutral",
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
    favorable: "neutral",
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
    favorable: "neutral",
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
    favorable: "neutral",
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
    favorable: "neutral",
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
    favorable: "higher",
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
    favorable: "higher",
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
    favorable: "higher",
    dimension: food,
    label: "Comidas con verduras",
    base: "comedores",
    unit: "días/sem.",
    decimals: 1,
    breaks: [1, 3, 5],
    description: "Promedio de días semanales con verduras en el menú entre los comedores con dato en el mes.",
  },
  {
    id: "foodRestriction",
    favorable: "lower",
    dimension: insecurity,
    label: "Porción reducida u omisión",
    base: "hogares",
    unit: "%",
    decimals: 1,
    breaks: [20, 35, 50],
    note: accessNote + " Requiere ambas respuestas.",
    description:
      "Hogares donde alguien redujo una porción u omitió una comida por falta de recursos en los últimos 30 días. La base incluye sólo hogares con ambas respuestas. Cada hogar cuenta una vez. Es una señal ficticia sin validación. No estima la probabilidad ni la prevalencia de inseguridad alimentaria.",
  },
  {
    id: "reducedPortion",
    favorable: "lower",
    dimension: insecurity,
    label: "Porciones reducidas",
    base: "hogares",
    unit: "%",
    decimals: 1,
    breaks: [15, 25, 35],
    note: accessNote,
    description:
      "Porcentaje de hogares con respuesta en los que alguien redujo el tamaño de una porción al menos una vez en los últimos 30 días por falta de recursos para comprar alimentos.",
  },
  {
    id: "skippedMeal",
    favorable: "lower",
    dimension: insecurity,
    label: "Comidas omitidas",
    base: "hogares",
    unit: "%",
    decimals: 1,
    breaks: [5, 15, 25],
    note: accessNote,
    description:
      "Porcentaje de hogares con respuesta en los que alguien omitió una comida al menos una vez en los últimos 30 días por falta de recursos para comprar alimentos.",
  },
];

export function formatMetric(metric: AtlasMetric, value: number | null): string {
  if (value === null) return "Sin dato";
  const formatted = value.toFixed(metric.decimals).replace(".", ",");
  return metric.unit ? `${formatted} ${metric.unit}` : formatted;
}
