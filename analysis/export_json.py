"""Export the numbers the site renders. One file per page, no server at runtime.

Everything here comes from analysis/results/*.json, which comes from
data/processed and the protocol scripts. The site never computes a figure the
Python side has not produced, except the cost curve, which is recomputed in the
browser so the reader can move the assumptions.
"""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RESULTS = ROOT / "analysis" / "results"
OUT = ROOT / "web" / "public" / "data"

DESCRIPTIONS = {
    "FD001": "One operating condition, one fault mode. The easiest of the four and the one most papers quote.",
    "FD002": "Six operating conditions, one fault mode. The regime change is the difficulty.",
    "FD003": "One operating condition, two fault modes. Same regimes, two ways to fail.",
    "FD004": "Six operating conditions, two fault modes. The hardest, and the closest to a real fleet.",
}


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    experiments = json.loads((RESULTS / "experiments.json").read_text())
    protocol = json.loads((RESULTS / "protocol.json").read_text())
    decision = json.loads((RESULTS / "decision.json").read_text())
    manifest = json.loads((ROOT / "data" / "processed" / "manifest.json").read_text())

    subsets = {}
    predictions = {}
    for name, result in experiments.items():
        info = manifest["files"][name]
        models = []
        for model, summary in result["test"].items():
            validation = result["validation"][model]
            models.append({
                "name": model,
                "validationRmse": round(validation["rmse"], 2),
                "rmse": round(summary["rmse"], 2),
                "nasa": round(summary["nasa"], 1),
                "mae": round(summary["mae"], 2),
                "bias": round(summary["bias"], 2),
                "lateShare": round(100 * summary["late_share"], 1),
                "worstLate": round(summary["worst_late"], 1),
                "worstEarly": round(summary["worst_early"], 1),
                "bands": summary["by_band"],
            })
        subsets[name] = {
            "name": name,
            "description": DESCRIPTIONS[name],
            "regimes": result["regimes"],
            "cap": result["cap"],
            "trainUnits": info["train_units"],
            "testUnits": info["test_units"],
            "trainRows": info["train_rows"],
            "droppedSensors": result["info"]["dropped_sensors"],
            "featureCount": result["info"]["feature_count"],
            "window": result["info"]["window"],
            "best": result["best_by_rmse"],
            "models": models,
        }
        predictions[name] = {"actual": result["actual"], "predicted": result["predictions"]}

    def model_row(subset, model_name):
        return [m for m in subsets[subset]["models"] if m["name"] == model_name][0]

    overview = {
        "meta": {
            "title": "Remaining useful life on NASA C-MAPSS",
            "source": manifest["source"],
            "doi": manifest["doi"],
            "licence": manifest["licence"],
            "citation": "A. Saxena and K. Goebel (2008), Turbofan Engine Degradation Simulation Data Set, NASA Prognostics Data Repository",
            "generatedFrom": "analysis/results/experiments.json, protocol.json, decision.json",
            "window": 30,
            "cap": 125,
        },
        "subsets": subsets,
        "headline": {
            "fd001Rmse": model_row("FD001", "hist_gbm")["rmse"],
            "fd001Nasa": model_row("FD001", "hist_gbm")["nasa"],
            "fd002Rmse": model_row("FD002", "hist_gbm")["rmse"],
            "fd004Rmse": model_row("FD004", "xgboost")["rmse"],
            "leakFd001Row": round(protocol["leak"]["FD001"]["row_random_split_rmse"], 2),
            "leakFd001Grouped": round(protocol["leak"]["FD001"]["grouped_snapshot_rmse"], 2),
            "leakFd002Row": round(protocol["leak"]["FD002"]["row_random_split_rmse"], 2),
            "leakFd002Grouped": round(protocol["leak"]["FD002"]["grouped_snapshot_rmse"], 2),
        },
    }
    (OUT / "overview.json").write_text(json.dumps(overview, indent=1))
    (OUT / "predictions.json").write_text(json.dumps(predictions))
    (OUT / "protocol.json").write_text(json.dumps({
        "leak": protocol["leak"],
        "cap": protocol["cap"],
        "validation": {name: {m["name"]: m["validationRmse"] for m in subsets[name]["models"]}
                       for name in subsets},
    }, indent=1))
    (OUT / "decision.json").write_text(json.dumps(decision, indent=1))
    print("wrote", ", ".join(sorted(p.name for p in OUT.glob("*.json"))))
    for name, subset in subsets.items():
        best = model_row(name, subset["best"])
        print(f"{name}: best {best['name']} RMSE {best['rmse']} NASA {best['nasa']:.0f}")


if __name__ == "__main__":
    main()
