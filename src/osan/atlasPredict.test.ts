import { createHash } from "node:crypto";
import { describe, it, expect } from "vitest";
import { atlasRows, atlasWaves } from "./atlasData";
import booster from "./atlasBooster.json";
import { predict, predictors, inputs, simulate } from "./atlasPredict";

const zero = predictors.map(() => 0);
describe("Synthetic XGBoost scenarios", () => {
  it("checks the source hash and reproduces every held-out prediction byte for byte", () => {
    const rows = atlasWaves.flatMap((_, i) => atlasRows(i));
    const keys = [...booster.features, booster.target];
    const raw = JSON.stringify(rows.map((row) => [row.id, ...keys.map((key) => row.metrics[key].value)]));
    expect(createHash("sha256").update(raw).digest("hex")).toBe(booster.datasetHash);
    const training = new Set<string>();
    const heldOut = new Set<string>();
    let n = 0,
      errors = 0,
      benchmark = 0;
    const digest = createHash("sha256");
    for (const row of rows) {
      const x = inputs(row);
      const y = row.metrics[booster.target].value;
      if (y === null || !x) continue;
      if (Number(row.id.slice(-3)) % 5 !== 0) {
        training.add(row.id);
        continue;
      }
      if (!simulate([row], zero).included) continue;
      heldOut.add(row.id);
      const result = predict(x);
      n++;
      errors += Math.abs(result - y);
      benchmark += Math.abs(booster.base - y);
      const byte = Buffer.alloc(4);
      byte.writeFloatLE(result);
      digest.update(byte);
    }
    const ev = booster.evaluation;
    expect(n).toBe(ev.testCells);
    expect(heldOut.size).toBe(ev.testSites);
    expect(training.size).toBe(ev.trainSites);
    expect([...heldOut].every((id) => !training.has(id))).toBe(true);
    expect(errors / n).toBeCloseTo(ev.mae, 8);
    expect(benchmark / n).toBeCloseTo(ev.baselineMAE, 8);
    expect(digest.digest("hex")).toBe(ev.predictionHash);
  });

  it("keeps comparable denominators, reports clipping and preserves a zero scenario", () => {
    const rows = atlasRows();
    const before = simulate(rows, zero);
    const after = simulate(
      rows,
      predictors.map((p) => p.limit),
    );
    expect(before.estimates!.difference).toBe(0);
    expect(after.capped).toBeGreaterThan(0);
    expect(before.included).toBe(after.included);
    expect(after.missing + after.outside + after.included).toBe(480);
    expect(before.estimates!.baseline).toBe(after.estimates!.baseline);
    expect(after.estimates!.scenario).toBeGreaterThan(0);
    expect(after.estimates!.scenario).toBeLessThan(100);
    expect(after.estimates!.difference).not.toBe(0);
  });

  it("rejects invalid inputs and does not impute absent measurements", () => {
    expect(simulate([], zero).estimates).toBeNull();
    expect(() => predict([])).toThrow();
    expect(() => predict([...booster.maximum.slice(0, -1), NaN])).toThrow();
    expect(() => predict(booster.minimum.map((x) => x - 1))).toThrow();
    expect(() =>
      simulate(
        [],
        predictors.map((p) => p.limit + 1),
      ),
    ).toThrow();
    const empty = atlasRows().find((row) => row.metrics.outside.value === null)!;
    expect(simulate([empty], zero)).toMatchObject({ missing: 1, estimates: null });
  });
});
