"""A maintenance decision built on the prediction, with its assumptions exposed.

Nothing in the data says what a failure costs. Every number here is an
assumption, named as one, and the page lets the reader move it. The output is
therefore a statement about where the threshold sits under those assumptions,
never a recommendation to schedule maintenance at a particular cycle.

Policy: at the last observed cycle, replace the engine now if the predicted RUL
is at or below the threshold tau. Cost per engine, with true RUL r:

    replaced now            : c_plan + c_discard * max(r, 0)
    not replaced, r <= H    : c_fail        (it fails before the next planned slot)
    not replaced, r >  H    : c_plan        (it reaches its planned replacement)

H is the horizon until the next maintenance opportunity, another stated
assumption. Every engine costs at least one replacement, so the comparison is
fair: the only thing the threshold buys is avoiding a failure, and the only
thing it costs is the life thrown away by a false alarm. Sweeping tau gives a
cost curve whose minimum depends on how good the predictions are, which is the
point.
"""
from __future__ import annotations

from dataclasses import dataclass

import numpy as np


@dataclass(frozen=True)
class Assumptions:
    c_fail: float = 100.0      # assumed: cost of one unplanned in-service failure
    c_plan: float = 12.0       # assumed: cost of one planned replacement
    c_discard: float = 0.35    # assumed: cost per cycle of remaining life discarded
    horizon: int = 30          # assumed: cycles until the next maintenance opportunity

    def as_dict(self) -> dict:
        return {"c_fail": self.c_fail, "c_plan": self.c_plan, "c_discard": self.c_discard,
                "horizon": self.horizon}


def cost_curve(actual, predicted, assumptions: Assumptions, max_tau: int = 150) -> list:
    actual = np.asarray(actual, dtype=float)
    predicted = np.asarray(predicted, dtype=float)
    rows = []
    for tau in range(0, max_tau + 1):
        replace = predicted <= tau
        wait_cost = np.where(actual <= assumptions.horizon, assumptions.c_fail, assumptions.c_plan)
        cost = np.where(replace,
                        assumptions.c_plan + assumptions.c_discard * np.maximum(actual, 0),
                        wait_cost)
        rows.append({
            "tau": tau,
            "cost_per_engine": float(np.mean(cost)),
            "replace_share": float(np.mean(replace)),
            "false_alarms": int(np.sum(replace & (actual > tau))),
            "missed": int(np.sum(~replace & (actual <= tau))),
        })
    return rows


def best_threshold(curve: list) -> dict:
    return min(curve, key=lambda row: row["cost_per_engine"])


def sensitivity(actual, predicted, ratios=(2, 5, 10, 20, 40), c_plan: float = 12.0,
                c_discard: float = 0.35) -> list:
    """How the best threshold moves as failure cost rises against replacement cost."""
    out = []
    for ratio in ratios:
        assumptions = Assumptions(c_fail=ratio * c_plan, c_plan=c_plan, c_discard=c_discard)
        curve = cost_curve(actual, predicted, assumptions)
        best = best_threshold(curve)
        out.append({"c_fail": assumptions.c_fail, "ratio": ratio, "tau": best["tau"],
                    "cost_per_engine": best["cost_per_engine"],
                    "replace_share": best["replace_share"]})
    return out


def evaluate_policy(actual, predicted, tau: float, assumptions: Assumptions) -> dict:
    actual = np.asarray(actual, dtype=float)
    predicted = np.asarray(predicted, dtype=float)
    replace = predicted <= tau
    wait_cost = np.where(actual <= assumptions.horizon, assumptions.c_fail, assumptions.c_plan)
    cost = np.where(replace, assumptions.c_plan + assumptions.c_discard * np.maximum(actual, 0),
                    wait_cost)
    return {"tau": tau, "cost_per_engine": float(np.mean(cost)),
            "replace_share": float(np.mean(replace)),
            "false_alarms": int(sum(replace & (actual > tau))),
            "missed": int(sum(~replace & (actual <= tau)))}
