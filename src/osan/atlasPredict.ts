import booster from "./atlasBooster.json";
import { atlasMetrics, type AtlasRow } from "./atlasSchema";

export const evaluation = booster.evaluation;
const byCode = (id: string) => atlasMetrics.find((metric) => metric.id === id)!;
export const outcome = byCode(booster.target);
export const predictors = booster.features.map((id, i) => {
  const metric = byCode(id);
  return {
    metric,
    minimum: booster.minimum[i],
    maximum: booster.maximum[i],
    unit: metric.unit === "%" ? "pp" : metric.unit,
    limit: metric.unit === "%" ? 15 : id === "ndvi" ? 0.1 : 3,
    step: id === "ndvi" ? 0.01 : 1,
  };
});

export function inputs(row: AtlasRow): number[] | null {
  const values = predictors.map(({ metric }) => row.metrics[metric.id]?.value);
  return values.every((v): v is number => typeof v === "number" && Number.isFinite(v)) ? values : null;
}

function withinRange(values: number[]) {
  return (
    values.length === predictors.length &&
    predictors.every(
      ({ minimum, maximum }, i) => Number.isFinite(values[i]) && values[i] >= minimum && values[i] <= maximum,
    )
  );
}

// Match XGBoost's single-precision CPU comparisons and accumulations exactly.
export function predict(values: number[]) {
  if (!withinRange(values)) throw new RangeError("Input outside the training range");
  const f = Math.fround;
  let value = f(booster.base);
  for (const tree of booster.trees) {
    let node = tree[0];
    while (node.length > 1) {
      const [feature, threshold, yes, no] = node;
      node = tree[f(values[feature]) < f(threshold) ? yes : no];
    }
    value = f(value + f(node[0]));
  }
  return value;
}

// The same sites enter all three means. A site has one vote regardless of size.
export function simulate(rows: readonly AtlasRow[], deltas: number[]) {
  if (
    deltas.length !== predictors.length ||
    predictors.some(({ limit }, i) => !Number.isFinite(deltas[i]) || Math.abs(deltas[i]) > limit)
  )
    throw new RangeError("Unsupported scenario");

  let included = 0,
    missing = 0,
    outside = 0,
    capped = 0;
  let observed = 0,
    baseline = 0,
    scenario = 0;
  const sums = predictors.map(() => ({ before: 0, after: 0 }));
  for (const row of rows) {
    const values = inputs(row);
    const y = row.metrics[outcome.id]?.value;
    if (y == null || !Number.isFinite(y) || !values) {
      missing++;
      continue;
    }
    if (!withinRange(values)) {
      outside++;
      continue;
    }
    let cappedHere = false;
    const shifted = values.map((v, i) => {
      const { minimum, maximum } = predictors[i];
      const wanted = v + deltas[i];
      const next = Math.min(maximum, Math.max(minimum, wanted));
      if (Math.abs(wanted - next) > 1e-8) cappedHere = true;
      sums[i].before += v;
      sums[i].after += next;
      return next;
    });
    if (cappedHere) capped++;
    observed += y;
    baseline += predict(values);
    scenario += predict(shifted);
    included++;
  }
  return {
    included,
    missing,
    outside,
    capped,
    estimates: included
      ? {
          observed: observed / included,
          baseline: baseline / included,
          scenario: scenario / included,
          difference: (scenario - baseline) / included,
          profiles: sums.map(({ before, after }) => ({ before: before / included, after: after / included })),
        }
      : null,
  };
}
