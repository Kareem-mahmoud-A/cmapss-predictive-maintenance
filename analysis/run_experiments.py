"""Run the protocol end to end and write results JSON.

    python3 analysis/run_experiments.py
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from cmapss import evaluate, features, models  # noqa: E402

PROCESSED = ROOT / "data" / "processed"
OUT = ROOT / "analysis" / "results"
SUBSETS = {"FD001": 1, "FD002": 6, "FD003": 1, "FD004": 6}


def run(name: str, regimes: int, cap: int = features.RUL_CAP, seed: int = 0) -> dict:
    train = pd.read_parquet(PROCESSED / f"train_{name}.parquet")
    test = pd.read_parquet(PROCESSED / f"test_{name}.parquet")
    rul = pd.read_parquet(PROCESSED / f"rul_{name}.parquet")["rul"].to_numpy()

    train_features, test_last, info = features.build(train, test, regimes)
    validation = models.grouped_validation(train_features, cap=cap, seed=seed)
    fitted = models.fit_full(train_features, cap=cap, seed=seed)
    predictions = models.predict_last(fitted, test_last)

    result = {"subset": name, "regimes": regimes, "cap": cap, "info": info,
              "test": {}, "validation": {}}
    for model_name, predicted in predictions.items():
        result["test"][model_name] = evaluate.summarise(rul, predicted)
        result["test"][model_name]["by_band"] = evaluate.by_band(rul, predicted)
        frame = validation[model_name]
        result["validation"][model_name] = evaluate.summarise(frame["actual"], frame["predicted"])
    result["best_by_rmse"] = min(result["test"], key=lambda k: result["test"][k]["rmse"])
    result["predictions"] = {k: [round(float(v), 2) for v in vals] for k, vals in predictions.items()}
    result["actual"] = [int(v) for v in rul]
    return result


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    everything = {}
    wanted = [a for a in sys.argv[1:] if a in SUBSETS] or list(SUBSETS)
    for name in wanted:
        regimes = SUBSETS[name]
        result = run(name, regimes)
        everything[name] = result
        (OUT / f"{name}.json").write_text(json.dumps(result, indent=2))
        print(f"\n{name}  (regimes={regimes}, cap={result['cap']})")
        print(f"  {'model':10} {'val RMSE':>9} {'test RMSE':>10} {'test NASA':>11} {'bias':>7} {'late%':>6}")
        for model_name in result["test"]:
            t = result["test"][model_name]
            v = result["validation"][model_name]
            print(f"  {model_name:10} {v['rmse']:9.2f} {t['rmse']:10.2f} {t['nasa']:11.0f} "
                  f"{t['bias']:7.2f} {100 * t['late_share']:6.1f}")
    for path in sorted(OUT.glob("FD0*.json")):
        everything[path.stem] = json.loads(path.read_text())
    (OUT / "experiments.json").write_text(json.dumps(everything, indent=2))
    print("\nwrote", OUT / "experiments.json", "with", len(everything), "subsets")


if __name__ == "__main__":
    main()
