"""Candidate models and the validation protocol.

The protocol is the point of this project, so it is explicit:

* Training rows are per cycle. The task is one prediction per engine at an
  unknown point in its life, so a row-level random split is the wrong test: the
  same engine appears in train and validation and the model can memorise its
  trajectory. Every split here is by engine unit.
* Validation cuts each held-out training trajectory at a random cycle past 40%
  of its life and asks for the remaining cycles. That is the same question the
  test set asks, built from data whose answer we know.
* The test set is scored once, per engine, from the last observed cycle.
"""
from __future__ import annotations

import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.linear_model import Ridge
from xgboost import XGBRegressor

from .features import RUL_CAP, feature_columns


def make_models(seed: int = 0) -> dict:
    return {
        "mean": None,  # baseline: the average capped RUL of the training rows
        "ridge": Ridge(alpha=1.0),
        "hist_gbm": HistGradientBoostingRegressor(max_iter=300, learning_rate=0.06,
                                                  max_leaf_nodes=31, random_state=seed),
        "xgboost": XGBRegressor(n_estimators=400, max_depth=5, learning_rate=0.05,
                                subsample=0.8, colsample_bytree=0.8,
                                random_state=seed, n_jobs=4),
    }


def fit_predict(model, X_train, y_train, X_eval):
    if model is None:
        return np.full(len(X_eval), float(np.mean(y_train)))
    model.fit(X_train, y_train)
    return model.predict(X_eval)


def truncated_snapshots(train_features: pd.DataFrame, units, rng) -> pd.DataFrame:
    """One snapshot per unit, cut at a random cycle past 40% of its life."""
    rows = []
    for unit in units:
        group = train_features[train_features.unit == unit].sort_values("cycle")
        if len(group) < 5:
            continue
        low = int(0.4 * len(group))
        position = int(rng.integers(low, len(group)))
        rows.append(group.iloc[position])
    return pd.DataFrame(rows).reset_index(drop=True)


def grouped_validation(train_features: pd.DataFrame, folds: int = 5, seed: int = 0,
                       cap: int = RUL_CAP) -> dict:
    """Leave-engines-out validation on truncated trajectories."""
    rng = np.random.default_rng(seed)
    units = np.array(sorted(train_features.unit.unique()))
    rng.shuffle(units)
    chunks = np.array_split(units, folds)
    columns = feature_columns(train_features)

    scores: dict = {name: [] for name in make_models()}
    for held_out in chunks:
        train_mask = ~train_features.unit.isin(held_out)
        fit_rows = train_features[train_mask]
        y_fit = np.minimum(fit_rows["rul"].to_numpy(), cap)
        snapshots = truncated_snapshots(train_features[~train_mask], held_out, rng)
        for name, model in make_models(seed).items():
            predictions = fit_predict(model, fit_rows[columns], y_fit, snapshots[columns])
            scores[name].append(pd.DataFrame({"actual": snapshots["rul"].to_numpy(),
                                              "predicted": predictions}))
    return {name: pd.concat(parts, ignore_index=True) for name, parts in scores.items()}


def fit_full(train_features: pd.DataFrame, cap: int = RUL_CAP, seed: int = 0) -> dict:
    columns = feature_columns(train_features)
    y = np.minimum(train_features["rul"].to_numpy(), cap)
    fitted = {}
    for name, model in make_models(seed).items():
        if model is None:
            fitted[name] = float(np.mean(y))
        else:
            model.fit(train_features[columns], y)
            fitted[name] = model
    return fitted


def predict_last(fitted: dict, test_last: pd.DataFrame) -> dict:
    columns = feature_columns(test_last)
    out = {}
    for name, model in fitted.items():
        if isinstance(model, float):
            out[name] = np.full(len(test_last), model)
        else:
            out[name] = model.predict(test_last[columns])
    return out
