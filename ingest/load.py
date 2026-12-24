"""Parse the NASA C-MAPSS text files into tidy tables.

Raw files carry no header. Columns are: unit, cycle, three operational
settings, then 21 sensor measurements. The trailing columns of the published
files are empty padding.
"""
from __future__ import annotations

import hashlib
import json
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data" / "raw" / "cmapss"
OUT = ROOT / "data" / "processed"

SETTINGS = ["setting_1", "setting_2", "setting_3"]
SENSORS = [f"s{i}" for i in range(1, 22)]
COLUMNS = ["unit", "cycle"] + SETTINGS + SENSORS

SUBSETS = {
    "FD001": "one operating condition, one fault mode",
    "FD002": "six operating conditions, one fault mode",
    "FD003": "one operating condition, two fault modes",
    "FD004": "six operating conditions, two fault modes",
}


def read_frame(path: Path) -> pd.DataFrame:
    frame = pd.read_csv(path, sep=r"\s+", header=None, engine="python")
    frame = frame.dropna(axis=1, how="all")
    frame = frame.iloc[:, : len(COLUMNS)]
    frame.columns = COLUMNS
    for column in COLUMNS:
        frame[column] = pd.to_numeric(frame[column], errors="coerce")
    return frame.astype({"unit": int, "cycle": int})


def read_rul(path: Path) -> pd.Series:
    values = pd.read_csv(path, sep=r"\s+", header=None)[0]
    return values.astype(int)


def load_subset(name: str):
    train = read_frame(RAW / f"train_{name}.txt")
    last = train.groupby("unit")["cycle"].transform("max")
    train["rul"] = (last - train["cycle"]).astype(int)
    train["subset"] = name

    test = read_frame(RAW / f"test_{name}.txt")
    test["subset"] = name
    return train, test, read_rul(RAW / f"RUL_{name}.txt")


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    manifest = {"source": "NASA PCoE turbofan degradation simulation (C-MAPSS)",
                "doi": "10.5281/zenodo.15346860", "licence": "CC BY 4.0",
                "subsets": SUBSETS, "files": {}}
    for name in SUBSETS:
        train, test, rul = load_subset(name)
        train.to_parquet(OUT / f"train_{name}.parquet", index=False)
        test.to_parquet(OUT / f"test_{name}.parquet", index=False)
        rul.to_frame("rul").to_parquet(OUT / f"rul_{name}.parquet", index=False)
        manifest["files"][name] = {
            "train_units": int(train.unit.nunique()),
            "train_rows": int(len(train)),
            "test_units": int(test.unit.nunique()),
            "test_rows": int(len(test)),
            "train_sha256": sha256(RAW / f"train_{name}.txt"),
            "test_sha256": sha256(RAW / f"test_{name}.txt"),
            "rul_sha256": sha256(RAW / f"RUL_{name}.txt"),
            "max_train_cycle": int(train.cycle.max()),
            "min_test_rul": int(rul.min()),
            "max_test_rul": int(rul.max()),
        }
        print(f"{name}: train {len(train):>6} rows / {train.unit.nunique():>3} units, "
              f"test {len(test):>6} rows / {test.unit.nunique():>3} units, "
              f"RUL {int(rul.min())}-{int(rul.max())}")
    (OUT / "manifest.json").write_text(json.dumps(manifest, indent=2))
    print("wrote", OUT / "manifest.json")


if __name__ == "__main__":
    main()
