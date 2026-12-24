"""Metrics for remaining-useful-life predictions.

Two numbers are reported together on purpose. RMSE says how far predictions
land on average; the NASA score is asymmetric, penalising a late prediction
(predicting more life than the engine has) far more than an early one, which
is how maintenance actually works. A model can win on one and lose on the other.
"""
from __future__ import annotations

import numpy as np


def rmse(actual, predicted) -> float:
    actual = np.asarray(actual, dtype=float)
    predicted = np.asarray(predicted, dtype=float)
    return float(np.sqrt(np.mean((predicted - actual) ** 2)))


def mae(actual, predicted) -> float:
    actual = np.asarray(actual, dtype=float)
    predicted = np.asarray(predicted, dtype=float)
    return float(np.mean(np.abs(predicted - actual)))


def nasa_score(actual, predicted) -> float:
    """The PHM08 scoring function: exponential penalty, heavier when late.

    d = predicted - actual. d > 0 means the model promised more life than the
    engine delivered, which in service is an unplanned failure.
    """
    actual = np.asarray(actual, dtype=float)
    predicted = np.asarray(predicted, dtype=float)
    d = predicted - actual
    late = np.where(d > 0, np.exp(d / 10.0) - 1.0, 0.0)
    early = np.where(d < 0, np.exp(-d / 13.0) - 1.0, 0.0)
    return float(np.sum(late + early))


def summarise(actual, predicted) -> dict:
    actual = np.asarray(actual, dtype=float)
    predicted = np.asarray(predicted, dtype=float)
    error = predicted - actual
    return {
        "n": int(len(actual)),
        "rmse": rmse(actual, predicted),
        "mae": mae(actual, predicted),
        "nasa": nasa_score(actual, predicted),
        "bias": float(np.mean(error)),
        "late_share": float(np.mean(error > 0)),
        "worst_late": float(np.max(error)),
        "worst_early": float(np.min(error)),
    }


def by_band(actual, predicted, edges=(0, 25, 50, 100, 200)) -> list[dict]:
    """Error inside RUL bands: a model can be fine at 100 cycles and useless at 20."""
    actual = np.asarray(actual, dtype=float)
    predicted = np.asarray(predicted, dtype=float)
    out = []
    for low, high in zip(edges[:-1], edges[1:]):
        mask = (actual >= low) & (actual < high)
        if mask.sum() == 0:
            continue
        out.append({"band": f"{low}-{high}", "n": int(mask.sum()),
                    "rmse": rmse(actual[mask], predicted[mask]),
                    "bias": float(np.mean(predicted[mask] - actual[mask]))})
    return out
