"""Export a small XGBoost regressor from the closed synthetic atlas only."""

from hashlib import sha256
from pathlib import Path
import json
import subprocess

import numpy as np
import xgboost as xgb

ROOT = Path(__file__).resolve().parents[1]
FEATURES = ["income", "crowding", "transfer", "produce", "ndvi"]
TARGET = "outside"
SOURCE = """
import { registerHooks } from "node:module";
registerHooks({
  resolve(spec, ctx, next) {
    const bare = spec.startsWith("./atlas") && !spec.endsWith(".ts");
    return next(bare ? spec + ".ts" : spec, ctx);
  }
});
const {atlasRows, atlasWaves} = await import("./src/osan/atlasData.ts");
const keys = process.argv.slice(1);
console.log(JSON.stringify(atlasWaves.flatMap((_, i) =>
  atlasRows(i).map(row => [row.id, ...keys.map(key => row.metrics[key].value)])
)));
"""


def tree_nodes(root):
    """Flatten into [feature, threshold, yes, no] or [leaf value]."""
    nodes = {}

    def visit(node):
        if "leaf" in node:
            entry = [node["leaf"]]
        else:
            entry = [int(node["split"][1:]), node["split_condition"], node["yes"], node["no"]]
            for child in node["children"]:
                visit(child)
        nodes[node["nodeid"]] = entry

    visit(root)
    return [nodes[i] for i in range(len(nodes))]


def train():
    raw = subprocess.check_output(
        ["node", "--input-type=module", "-e", SOURCE, *FEATURES, TARGET], cwd=ROOT
    ).strip()
    records = json.loads(raw)
    synthetic_sites = {f"SIM-C{i:03}" for i in range(1, 481)}
    if len(records) != 1920 or {row[0] for row in records} != synthetic_sites:
        raise ValueError("Only the 480-site synthetic atlas is supported")
    records = [row for row in records if None not in row]
    sites = np.array([int(row[0][-3:]) for row in records])
    X = np.array([row[1:-1] for row in records])
    y = np.array([row[-1] for row in records])
    held = sites % 5 == 0
    fit = ~held
    minimum, maximum = X[fit].min(axis=0), X[fit].max(axis=0)
    # Match the deployment rule when scoring both the model and the simple mean.
    test = held & ((minimum <= X) & (X <= maximum)).all(axis=1)
    baseline = float(y[fit].mean())
    data = xgb.DMatrix(X[fit], label=y[fit], nthread=1)
    booster = xgb.train(
        dict(objective="reg:squarederror", tree_method="hist", nthread=1, seed=2026,
             base_score=baseline, max_depth=2, eta=0.08, min_child_weight=24),
        data, num_boost_round=40
    )
    predicted = booster.predict(xgb.DMatrix(X[test], nthread=1))
    evaluation = dict(
        trainCells=int(fit.sum()), trainSites=len(set(sites[fit])),
        testCells=int(test.sum()), testSites=len(set(sites[test])),
        outsideRange=int(held.sum() - test.sum()),
        mae=float(np.abs(y[test] - predicted).mean()),
        baselineMAE=float(np.abs(y[test] - baseline).mean()),
        predictionHash=sha256(predicted.astype("<f4").tobytes()).hexdigest(),
    )
    model = dict(
        version=xgb.__version__, datasetHash=sha256(raw).hexdigest(), target=TARGET,
        base=baseline, features=FEATURES, minimum=minimum.tolist(), maximum=maximum.tolist(),
        evaluation=evaluation,
        trees=[tree_nodes(json.loads(t)) for t in booster.get_dump(dump_format="json")],
    )
    (ROOT / "src/osan/atlasBooster.json").write_text(
        json.dumps(model, allow_nan=False, separators=(",", ":")) + "\n", encoding="utf-8"
    )
    print(evaluation)


if __name__ == "__main__":
    train()
