import type { AtlasState } from "./atlasSchema";

// Versioned independently from the pre-existing state, location and context generator.
export const measurementScenarioVersion = "visits-synthetic-v1";
export const visitFields = [
  "weight",
  "height",
  "bmi",
  "weightAge",
  "heightAge",
  "bmiAge",
  "fruit",
  "pallor",
] as const;
export type VisitField = (typeof visitFields)[number];
export type SyntheticVisit = Record<Exclude<VisitField, "pallor">, number | null> & {
  pallor: boolean | null;
  months: number;
  sex: "F" | "M";
};

export function weightAgeEligible(months: number) {
  return months >= 24 && months <= 120;
}

// Arbitrary curves at 2, 6, 10, 14 and 18 years. Never use them on observed records.
const curves = {
  F: { height: [87, 115, 139, 158, 163], bmi: [16, 15.3, 16.8, 19.4, 21.4] },
  M: { height: [89, 117, 140, 162, 175], bmi: [16.2, 15.4, 16.5, 19.1, 21.7] },
};
function interpolate(curve: number[], months: number) {
  const x = (months - 24) / 48;
  const i = Math.floor(x);
  return curve[i] + (curve[i + 1] - curve[i]) * (x - i);
}

// Counter-based pseudo-random variates. Changing a visit never consumes cohort RNG draws.
function noise(key: number, channel: number) {
  let x = key ^ Math.imul(channel, 0x9e3779b9);
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

const tenth = (v: number) => Math.round(10 * v) / 10;

export function generateVisit(
  child: { key: number; initialMonths: number; states: (AtlasState | null)[] },
  wave: number,
): SyntheticVisit {
  const { key } = child;
  const state = child.states[wave];
  const months = child.initialMonths + wave * 3;
  const sex = noise(key, 1) < 0.5 ? "F" : "M";
  const field = 16 + 8 * wave;
  const visit: SyntheticVisit = {
    months,
    sex,
    weight: null,
    height: null,
    bmi: null,
    weightAge: null,
    heightAge: null,
    bmiAge: null,
    fruit: noise(key, field) < 0.18 ? null : Math.round(5 * noise(key, 2) + 2 * noise(key, field + 1)),
    pallor: noise(key, field + 2) < 0.25 ? null : noise(key, field + 3) < 0.1,
  };
  if (state === null) return visit;

  const refHeight = interpolate(curves[sex].height, months);
  const refBmi = interpolate(curves[sex].bmi, months);
  // Preserve a child's height offset and limit category-driven BMI changes.
  const direction = state === "low" ? -1 : state === "high" ? 1 : 0;
  const targetBmi =
    refBmi +
    direction * (0.9 + 0.25 * noise(key, 3)) +
    0.42 * (noise(key, 4) - 0.5) +
    0.1 * (noise(key, field + 4) - 0.5);
  visit.height = tenth(refHeight * (0.936 + 0.128 * noise(key, 5)));
  visit.weight = tenth(targetBmi * (visit.height / 100) ** 2);
  visit.bmi = visit.weight / (visit.height / 100) ** 2;
  visit.heightAge = visit.height - refHeight;
  visit.bmiAge = visit.bmi - refBmi;
  if (weightAgeEligible(months)) visit.weightAge = visit.weight - refBmi * (refHeight / 100) ** 2;
  return visit;
}
