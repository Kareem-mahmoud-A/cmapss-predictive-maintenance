"""Feature construction for C-MAPSS.

Three deliberate choices, each of which the evaluation later tests:

1. A prediction is a snapshot: the window of the last W cycles up to the cycle
   being predicted. Training rows are built the same way, so a model never sees
   a summary computed from cycles it would not have in service.
2. Sensors that never move are dropped. In FD001 seven of the 21 are constant.
3. FD002 and FD004 run under six operating conditions. A sensor reading means
   nothing without the condition it was taken in, so settings are clustered
   into regimes and sensors are standardised inside their regime using training
   statistics only.
"""
from __future__ import annotations

import numpy as np
import pandas as pd
from sklearn.cluster import KMeans

SETTINGS = ["setting_1", "setting_2", "setting_3"]
SENSORS = [f"s{i}" for i in range(1, 22)]
WINDOW = 30
MIN_PERIODS = 5
RUL_CAP = 125


def _regime_labels(frame: pd.DataFrame, n_regimes: int, fit: bool, model=None):
    if n_regimes <= 1:
        return pd.Series(0, index=frame.index), None
    if fit:
        model = KMeans(n_clusters=n_regimes, n_init=10, random_state=0)
        labels = model.fit_predict(frame[SETTINGS].to_numpy())
    else:
        labels = model.predict(frame[SETTINGS].to_numpy())
    return pd.Series(labels, index=frame.index), model


def build(train: pd.DataFrame, test: pd.DataFrame, n_regimes: int = 1, reference: pd.DataFrame | None = None):
    """Return (train_rows, test_last_rows, info).

    train_rows has one row per cycle of every training unit; test_last_rows has
    one row per test unit, the last observed cycle, which is the only place a
    prediction is scored.
    """
    train = train.copy()
    test = test.copy()

    # Sensors that never move carry no information; find them before scaling.
    constant = [s for s in SENSORS if train[s].std(skipna=True) < 1e-8]
    keep = [s for s in SENSORS if s not in constant]

    train["regime"], model = _regime_labels(train, n_regimes, fit=True)
    test["regime"], _ = _regime_labels(test, n_regimes, fit=False, model=model)

    # Standardise sensors inside their regime. The statistics come from a
    # reference frame (the training data by default) and never from the frame
    # being transformed, so a feature at cycle t depends only on cycles <= t.
    stats_source = train if reference is None else reference
    if reference is not None:
        stats_source = stats_source.copy()
        stats_source["regime"] = model.predict(stats_source[SETTINGS].to_numpy()) if n_regimes > 1 else 0
    for sensor in keep:
        stats = stats_source.groupby("regime")[sensor].agg(["mean", "std"])
        scale = stats["std"].replace(0, np.nan).fillna(1.0)
        train[sensor] = ((train[sensor].to_numpy() - stats["mean"].reindex(train["regime"]).to_numpy())
                         / scale.reindex(train["regime"]).to_numpy())
        test[sensor] = ((test[sensor].to_numpy() - stats["mean"].reindex(test["regime"]).to_numpy())
                        / scale.reindex(test["regime"]).to_numpy())

    def add_window_features(frame: pd.DataFrame) -> pd.DataFrame:
        grouped = frame.groupby("unit")
        out = {}
        for sensor in keep:
            rolled = grouped[sensor].rolling(WINDOW, min_periods=1)
            out[f"{sensor}_mean"] = rolled.mean().reset_index(level=0, drop=True)
            # a window holding one observation has no spread and no slope yet:
            # record zero rather than dropping the engine from the test set
            out[f"{sensor}_std"] = rolled.std().reset_index(level=0, drop=True).fillna(0.0)
            shifted = grouped[sensor].shift(WINDOW - 1)
            out[f"{sensor}_slope"] = ((frame[sensor] - shifted) / (WINDOW - 1)).fillna(0.0)
        features = pd.DataFrame(out, index=frame.index)
        features["cycle"] = frame["cycle"]
        features["unit"] = frame["unit"]
        features["regime"] = frame["regime"]
        return features

    train_features = add_window_features(train)
    train_features["rul"] = train["rul"].to_numpy()
    train_features = train_features.dropna()

    test_features = add_window_features(test)
    last_index = test_features.groupby("unit")["cycle"].idxmax()
    test_last = test_features.loc[last_index].reset_index(drop=True)

    info = {"window": WINDOW, "dropped_sensors": constant, "kept_sensors": keep,
            "n_regimes": n_regimes, "feature_count": len([c for c in train_features.columns
                                                          if c not in ("unit", "rul", "cycle", "regime")])}
    return train_features.reset_index(drop=True), test_last, info


def feature_columns(frame: pd.DataFrame) -> list[str]:
    return [c for c in frame.columns if c not in ("unit", "rul", "cycle", "regime")]
