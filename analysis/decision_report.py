"""Cost curve under the stated assumptions, for the default and a sensitivity sweep."""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from cmapss import decision  # noqa: E402

RESULTS = ROOT / "analysis" / "results"
OUT = RESULTS / "decision.json"


def main() -> None:
    experiments = json.loads((RESULTS / "experiments.json").read_text())
    report = {"assumptions": decision.Assumptions().as_dict(), "subsets": {}}
    for name, result in experiments.items():
        for model in ("hist_gbm", "xgboost"):
            if model not in result["predictions"]:
                continue
            actual = result["actual"]
            predicted = result["predictions"][model]
            curve = decision.cost_curve(actual, predicted, decision.Assumptions())
            best = decision.best_threshold(curve)
            report["subsets"].setdefault(name, {})[model] = {
                "best": best,
                "at_zero": decision.evaluate_policy(actual, predicted, 0, decision.Assumptions()),
                "at_125": decision.evaluate_policy(actual, predicted, 125, decision.Assumptions()),
                "sensitivity": decision.sensitivity(actual, predicted),
            }
            print(f"{name} {model:8} best tau {best['tau']:>3}  cost/engine {best['cost_per_engine']:6.2f}  "
                  f"replace {100 * best['replace_share']:5.1f}%  false alarms {best['false_alarms']:>3}  "
                  f"missed {best['missed']:>3}")
    OUT.write_text(json.dumps(report, indent=2))
    print("wrote", OUT)


if __name__ == "__main__":
    main()
