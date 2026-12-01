"""
Weekly income forecaster for monsoon-wallet.

Predicts a rider's NEXT week of net income as a range: a cautious low (20th percentile),
a likely value (median) and a high (80th percentile), using LightGBM quantile regression.
A second model predicts a cautious total for the NEXT 4 WEEKS, so the engine can save
ahead of a slow period instead of reacting after it starts.

Features (all known before the week starts):
    Rider history   last week, last 2 weeks, 4- and 8-week averages, 8-week volatility and low end
    Rider plan      planned hours for the week, corrected by the rider's real follow-through
                    (actual / planned hours over the last 4 weeks)
    City calendar   festival days and eves, match nights, payday days, month-end days,
                    long-weekend days, month, and a NOISY rain forecast (forecasts are imperfect)

Evaluation is honest: the model is trained on one half of the riders and tested on the
other half, so it never sees the test riders' incomes.

Usage:
    python src/forecast/forecaster.py                     # uses data/simulated/
Outputs:
    models/forecast_p20.txt, p50, p80, low_4w   trained models
    data/results/forecasts.csv            predictions for the test riders (used by the simulation)
    data/results/forecast_eval.txt        accuracy report
"""
from __future__ import annotations

import sys

import argparse
from pathlib import Path

import lightgbm as lgb
import numpy as np
import pandas as pd

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")  # show ₹ correctly on Windows consoles

ROOT = Path(__file__).resolve().parents[2]
QUANTILES = {"p20": 0.20, "p50": 0.50, "p80": 0.80}
MIN_HISTORY = 8
FEATURES_4W = None  # set below
FEATURES = ["lag1", "lag2", "mean4", "mean8", "std8", "low8", "follow4", "planned", "planned_adj",
            "rider_type", "vehicle", "fest_days", "fest_eves", "match_nights", "payday_days",
            "monthend_days", "long_wkd_days", "holiday_days", "month", "rain_fc_days", "heavy_fc_days"]
FEATURES_4W = FEATURES[:10] + [f"{c}_4w" for c in ["fest_days", "fest_eves", "match_nights", "payday_days",
               "monthend_days", "long_wkd_days", "holiday_days", "rain_fc_days", "heavy_fc_days"]] + ["month_4w"]


def weekly_calendar(cal: pd.DataFrame, seed: int = 7) -> pd.DataFrame:
    """Aggregate daily city signals to Monday-start weeks. Rain is turned into a noisy forecast."""
    rng = np.random.default_rng(seed)
    c = cal.copy()
    c["date"] = pd.to_datetime(c["date"])
    rainy = (c["rain_level"] != "none").to_numpy()
    heavy = (c["rain_level"] == "heavy").to_numpy()
    flip = rng.random(len(c)) < 0.2                      # a 1-week forecast is wrong about 1 day in 5
    c["rain_fc"] = np.where(flip, ~rainy, rainy)
    c["heavy_fc"] = np.where(rng.random(len(c)) < 0.2, ~heavy & rainy, heavy)
    c["week_start"] = c["date"] - pd.to_timedelta(c["date"].dt.dayofweek, unit="D")
    return c.groupby("week_start").agg(
        fest_days=("is_festival", "sum"), fest_eves=("festival_eve", "sum"),
        match_nights=("match_night", "sum"), payday_days=("payday_period", "sum"),
        monthend_days=("month_end", "sum"), long_wkd_days=("long_weekend", "sum"),
        holiday_days=("is_holiday", "sum"), rain_fc_days=("rain_fc", "sum"),
        heavy_fc_days=("heavy_fc", "sum")).reset_index()


def make_dataset(data_dir: Path) -> pd.DataFrame:
    w = pd.read_csv(data_dir / "weekly.csv", parse_dates=["week_start"])
    r = pd.read_csv(data_dir / "riders.csv")
    cal = pd.read_csv(data_dir / "calendar.csv")
    return build_features(w, r, cal)


RIDER_TYPES = ["full_time", "part_time", "weekend"]
VEHICLES = ["bicycle", "ev_rental", "petrol_bike"]


def build_features(w: pd.DataFrame, r: pd.DataFrame, cal: pd.DataFrame) -> pd.DataFrame:
    """w: rider_id, week_start, net, hours, planned_hours. r: rider_id, rider_type, vehicle. cal: daily calendar."""
    w = w.sort_values(["rider_id", "week_start"]).reset_index(drop=True)
    g = w.groupby("rider_id")["net"]
    prev = g.shift(1)
    w["lag1"] = prev
    w["lag2"] = g.shift(2)
    w["mean4"] = prev.groupby(w["rider_id"]).transform(lambda s: s.rolling(4).mean())
    w["mean8"] = prev.groupby(w["rider_id"]).transform(lambda s: s.rolling(8).mean())
    w["std8"] = prev.groupby(w["rider_id"]).transform(lambda s: s.rolling(8).std())
    w["low8"] = prev.groupby(w["rider_id"]).transform(lambda s: s.rolling(8).quantile(0.2))
    hrs = w.groupby("rider_id")["hours"].shift(1)
    pln = w.groupby("rider_id")["planned_hours"].shift(1)
    w["follow4"] = (hrs.groupby(w["rider_id"]).transform(lambda s: s.rolling(4).sum())
                    / pln.groupby(w["rider_id"]).transform(lambda s: s.rolling(4).sum()).replace(0, np.nan))
    w["planned"] = w["planned_hours"]                         # the rider's plan for this week
    w["planned_adj"] = w["planned"] * w["follow4"]
    w["week_no"] = w.groupby("rider_id").cumcount()
    w = w.merge(r[["rider_id", "rider_type", "vehicle"]], on="rider_id")
    w["rider_type"] = pd.Categorical(w["rider_type"], categories=RIDER_TYPES)
    w["vehicle"] = pd.Categorical(w["vehicle"], categories=VEHICLES)
    wc = weekly_calendar(cal).sort_values("week_start")
    cal_cols = [c for c in wc.columns if c != "week_start"]
    ahead = wc[cal_cols].rolling(4).sum().shift(-3)            # this week + next 3 weeks
    ahead.columns = [f"{c}_4w" for c in cal_cols]
    wc = pd.concat([wc, ahead], axis=1)
    w = w.merge(wc, on="week_start", how="left")
    w["month"] = w["week_start"].dt.month
    w["month_4w"] = (w["week_start"] + pd.Timedelta(days=21)).dt.month
    # Target for the 4-week model: total net income over this week and the next 3.
    w["net_4w"] = w.groupby("rider_id")["net"].transform(lambda s: s[::-1].rolling(4).sum()[::-1])
    return w


def load_models(model_dir: Path = ROOT / "models") -> dict | None:
    names = ["p20", "p50", "p80", "low_4w"]
    if not all((model_dir / f"forecast_{n}.txt").exists() for n in names):
        return None
    return {n: lgb.Booster(model_file=str(model_dir / f"forecast_{n}.txt")) for n in names}


def predict_next(models: dict, feats_row: pd.DataFrame) -> dict:
    """Predict for one prepared feature row (the coming week)."""
    out = {n: float(models[n].predict(feats_row[FEATURES_4W if n == "low_4w" else FEATURES])[0]) for n in models}
    p20, p50, p80 = sorted([out["p20"], out["p50"], out["p80"]])
    return dict(p20=p20, p50=p50, p80=p80, low_4w=out["low_4w"])


def pinball(y: np.ndarray, q: np.ndarray, tau: float) -> float:
    d = y - q
    return float(np.mean(np.maximum(tau * d, (tau - 1) * d)))


def train(df: pd.DataFrame) -> dict:
    models = {}
    for name, tau in QUANTILES.items():
        m = lgb.LGBMRegressor(objective="quantile", alpha=tau, n_estimators=400, learning_rate=0.04,
                              num_leaves=31, min_child_samples=60, subsample=0.8, subsample_freq=1,
                              colsample_bytree=0.8, verbose=-1, random_state=42)
        m.fit(df[FEATURES], df["net"])
        models[name] = m
    return models


def train_4w(df: pd.DataFrame):
    d = df.dropna(subset=["net_4w"])
    m = lgb.LGBMRegressor(objective="quantile", alpha=0.20, n_estimators=400, learning_rate=0.04,
                          num_leaves=31, min_child_samples=60, subsample=0.8, subsample_freq=1,
                          colsample_bytree=0.8, verbose=-1, random_state=42)
    m.fit(d[FEATURES_4W], d["net_4w"])
    return m


def predict(models: dict, df: pd.DataFrame) -> pd.DataFrame:
    out = df[["rider_id", "week_start", "net", "net_4w"]].copy()
    for name, m in models.items():
        if name == "low_4w":
            out[name] = m.predict(df[FEATURES_4W]).round(0)
            continue
        out[name] = m.predict(df[FEATURES])
    # Keep the three quantiles in order.
    q = np.sort(out[["p20", "p50", "p80"]].to_numpy(), axis=1)
    out[["p20", "p50", "p80"]] = q.round(0)
    return out


def evaluate(pred: pd.DataFrame, test: pd.DataFrame) -> str:
    y = pred["net"].to_numpy()
    lines = [f"Test riders: {pred['rider_id'].nunique()}, rider-weeks: {len(pred)}", ""]
    base_low = {"Model (LightGBM)": pred["p20"].to_numpy(),
                "Low end of last 8 weeks (engine fallback)": test["low8"].to_numpy(),
                "Same as last week": test["lag1"].to_numpy()}
    lines.append("Cautious estimate (20th percentile) - lower pinball loss is better")
    for k, v in base_low.items():
        lines.append(f"  {k:<45} loss {pinball(y, v, 0.2):8.1f}   weeks below it {np.mean(y < v):5.1%} (ideal 20%)")
    lines.append("")
    lines.append("Likely value (median) - lower absolute error is better")
    for k, v in {"Model (LightGBM)": pred["p50"].to_numpy(), "8-week average": test["mean8"].to_numpy(),
                 "Same as last week": test["lag1"].to_numpy()}.items():
        lines.append(f"  {k:<45} mean abs error ₹{np.mean(np.abs(y - v)):,.0f}")
    inside = np.mean((y >= pred["p20"]) & (y <= pred["p80"]))
    lines += ["", f"Range check: actual income fell inside the low-high range {inside:.1%} of weeks (ideal 60%)"]
    v = pred.dropna(subset=["net_4w"])
    t = test.loc[v.index]
    lines += ["", "Cautious 4-week total (20th percentile) - lower pinball loss is better",
              f"  {'Model (LightGBM)':<45} loss {pinball(v['net_4w'].to_numpy(), v['low_4w'].to_numpy(), 0.2):8.1f}"
              f"   below it {np.mean(v['net_4w'] < v['low_4w']):5.1%} (ideal 20%)",
              f"  {'4 x low end of last 8 weeks':<45} loss {pinball(v['net_4w'].to_numpy(), 4 * t['low8'].to_numpy(), 0.2):8.1f}"
              f"   below it {np.mean(v['net_4w'] < 4 * t['low8']):5.1%} (ideal 20%)"]
    return "\n".join(lines)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", default=str(ROOT / "data" / "simulated"))
    ap.add_argument("--out", default=str(ROOT / "data" / "results"))
    a = ap.parse_args()
    df = make_dataset(Path(a.data))
    df = df[df["week_no"] >= MIN_HISTORY].dropna(subset=["lag1", "mean8", "low8"])

    riders = sorted(df["rider_id"].unique())
    rng = np.random.default_rng(0)
    test_ids = set(rng.choice(riders, size=len(riders) // 2, replace=False))
    tr, te = df[~df["rider_id"].isin(test_ids)], df[df["rider_id"].isin(test_ids)]

    models = train(tr)
    models["low_4w"] = train_4w(tr)
    pred = predict(models, te)
    report = evaluate(pred, te)
    print(report)

    out = Path(a.out); out.mkdir(parents=True, exist_ok=True)
    pred.to_csv(out / "forecasts.csv", index=False)
    (out / "forecast_eval.txt").write_text(report, encoding="utf-8")
    mdir = ROOT / "models"; mdir.mkdir(exist_ok=True)
    for name, m in models.items():
        m.booster_.save_model(str(mdir / f"forecast_{name}.txt"))
    imp = pd.Series(models["p20"].feature_importances_, index=FEATURES).sort_values(ascending=False)
    print("\nMost useful signals for the cautious estimate:")
    print(imp.head(8).to_string())
    print(f"\nSaved forecasts to {out / 'forecasts.csv'} and models to {mdir}")


if __name__ == "__main__":
    main()
