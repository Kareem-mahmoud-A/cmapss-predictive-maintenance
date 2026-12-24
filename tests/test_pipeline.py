"""Tests for the parts that would silently produce a wrong number."""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from cmapss import decision, evaluate, features  # noqa: E402


def test_nasa_score_punishes_late_more_than_early():
    late = evaluate.nasa_score([50], [70])
    early = evaluate.nasa_score([50], [30])
    assert late > early > 0
    assert evaluate.nasa_score([50], [50]) == 0


def test_rmse_and_mae_on_known_values():
    assert evaluate.rmse([10, 20], [10, 20]) == 0
    assert evaluate.rmse([0, 0], [3, 4]) == pytest.approx(np.sqrt(12.5))
    assert evaluate.mae([0, 0], [3, -4]) == pytest.approx(3.5)


def test_cost_policy_accounting():
    assumptions = decision.Assumptions(c_fail=100, c_plan=10, c_discard=1.0, horizon=20)
    # engine with 10 cycles left, predicted below the threshold: replaced now
    replaced = decision.evaluate_policy([10], [5], tau=30, assumptions=assumptions)
    assert replaced["cost_per_engine"] == pytest.approx(10 + 1.0 * 10)
    # same engine, left alone: it fails before the next slot
    missed = decision.evaluate_policy([10], [50], tau=30, assumptions=assumptions)
    assert missed["cost_per_engine"] == pytest.approx(100)
    # healthy engine left alone reaches the planned slot
    healthy = decision.evaluate_policy([80], [90], tau=30, assumptions=assumptions)
    assert healthy["cost_per_engine"] == pytest.approx(10)
    # healthy engine replaced early pays for the life it threw away
    early = decision.evaluate_policy([80], [5], tau=30, assumptions=assumptions)
    assert early["cost_per_engine"] == pytest.approx(10 + 80)


def test_best_threshold_is_the_minimum_of_the_curve():
    actual = [5, 15, 40, 90]
    predicted = [10, 20, 60, 120]
    curve = decision.cost_curve(actual, predicted, decision.Assumptions())
    best = decision.best_threshold(curve)
    assert best["cost_per_engine"] == min(row["cost_per_engine"] for row in curve)


def _synthetic_frame(unit: int, length: int, base: float, drift: float) -> pd.DataFrame:
    cycles = np.arange(1, length + 1)
    frame = pd.DataFrame({"unit": unit, "cycle": cycles, "setting_1": 0.0, "setting_2": 0.0,
                          "setting_3": 100.0})
    for sensor in features.SENSORS:
        frame[sensor] = base + drift * cycles
    return frame


def test_features_never_look_forward():
    """A feature at cycle t must be identical whether or not later cycles exist."""
    full = pd.concat([_synthetic_frame(1, 120, 1.0, 0.05), _synthetic_frame(2, 90, 2.0, 0.02)],
                     ignore_index=True)
    full["rul"] = full.groupby("unit")["cycle"].transform("max") - full["cycle"]
    truncated = full[(full.unit != 1) | (full.cycle <= 60)].copy()
    truncated["rul"] = truncated.groupby("unit")["cycle"].transform("max") - truncated["cycle"]

    # scaling statistics come from unit 2, which is identical in both frames, so
    # any difference in unit 1's row would have to come from looking forward
    reference = full[full.unit == 2].copy()
    full_features, _, _ = features.build(full, reference.copy(), n_regimes=1, reference=reference)
    cut_features, _, _ = features.build(truncated, reference.copy(), n_regimes=1, reference=reference)

    columns = features.feature_columns(full_features)
    row_full = full_features[(full_features.unit == 1) & (full_features.cycle == 60)][columns].to_numpy()
    row_cut = cut_features[(cut_features.unit == 1) & (cut_features.cycle == 60)][columns].to_numpy()
    assert row_full.shape == row_cut.shape
    assert np.allclose(row_full, row_cut, equal_nan=True)


def test_constant_sensors_are_dropped():
    frame = _synthetic_frame(1, 60, 1.0, 0.0)  # every sensor constant
    frame.loc[:, "s4"] = np.arange(60) * 1.0
    frame["rul"] = frame["cycle"].max() - frame["cycle"]
    _, _, info = features.build(frame, frame.copy(), n_regimes=1)
    assert "s4" not in info["dropped_sensors"]
    assert len(info["dropped_sensors"]) == 20
