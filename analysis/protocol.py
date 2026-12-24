"""What the wrong split would have claimed, and how the RUL cap moves the answer.

Two checks that make the protocol defensible rather than asserted:

1. A row-level random split puts cycles from the same engine on both sides. The
   number it produces is much better than the number the task deserves.
2. The RUL cap decides how much of a long healthy life the model is asked to
   resolve. It changes both the error and the story, so it is swept rather than
   fixed and forgotten.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.model_selection import KFold

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from cmapss import evaluate, features, models  # noqa: E402

PROCESSED = ROOT / "data" / "processed"
OUT = ROOT / "analysis" / "results"
SUBSETS = {"FD001": 1, "FD002": 6}


def leak_comparison(name: str, regimes: int, cap: int = features.RUL_CAP, folds: int = 5, seed: int = 0) -> dict:
    train = pd.read_parquet(PROCESSED / f"train_{name}.parquet")
    test = pd.read_parquet(PROCESSED / f"test_{name}.parquet")
    train_features, _, _ = features.build(train, test, regimes)
    columns = features.feature_columns(train_features)
    X = train_features[columns].to_numpy()
    y = np.minimum(train_features["rul"].to_numpy(), cap)

    random_pred = np.zeros(len(y))
    for fit_idx, val_idx in KFold(folds, shuffle=True, random_state=seed).split(X):
        model = HistGradientBoostingRegressor(max_iter=300, learning_rate=0.06,
                                              max_leaf_nodes=31, random_state=seed)
        model.fit(X[fit_idx], y[fit_idx])
        random_pred[val_idx] = model.predict(X[val_idx])

    grouped = models.grouped_validation(train_features, folds=folds, cap=cap, seed=seed)
    frame = grouped["hist_gbm"]
    return {
        "subset": name,
        "row_random_split_rmse": evaluate.rmse(y, random_pred),
        "grouped_snapshot_rmse": evaluate.rmse(frame["actual"], frame["predicted"]),
        "row_random_split_nasa": evaluate.nasa_score(y, random_pred),
        "grouped_snapshot_nasa": evaluate.nasa_score(frame["actual"], frame["predicted"]),
    }


def cap_sweep(name: str, regimes: int, caps=(100, 125, 150), seed: int = 0) -> list:
    train = pd.read_parquet(PROCESSED / f"train_{name}.parquet")
    test = pd.read_parquet(PROCESSED / f"test_{name}.parquet")
    rul = pd.read_parquet(PROCESSED / f"rul_{name}.parquet")["rul"].to_numpy()
    rows = []
    for cap in caps:
        train_features, test_last, _ = features.build(train, test, regimes)
        fitted = models.fit_full(train_features, cap=cap, seed=seed)
        predicted = models.predict_last(fitted, test_last)["hist_gbm"]
        summary = evaluate.summarise(rul, predicted)
        rows.append({"cap": cap, "rmse": summary["rmse"], "nasa": summary["nasa"],
                     "bias": summary["bias"], "late_share": summary["late_share"]})
    return rows


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    report = {"leak": {}, "cap": {}}
    for name, regimes in SUBSETS.items():
        report["leak"][name] = leak_comparison(name, regimes)
        report["cap"][name] = cap_sweep(name, regimes)
        leak = report["leak"][name]
        print(f"\n{name} protocol check")
        print(f"  random row split : RMSE {leak['row_random_split_rmse']:6.2f}  NASA {leak['row_random_split_nasa']:10.0f}")
        print(f"  engines held out : RMSE {leak['grouped_snapshot_rmse']:6.2f}  NASA {leak['grouped_snapshot_nasa']:10.0f}")
        print("  RUL cap sweep:")
        for row in report["cap"][name]:
            print(f"    cap {row['cap']:>3}: RMSE {row['rmse']:6.2f}  NASA {row['nasa']:9.0f}  bias {row['bias']:6.2f}")
    (OUT / "protocol.json").write_text(json.dumps(report, indent=2))
    print("\nwrote", OUT / "protocol.json")


if __name__ == "__main__":
    main()
