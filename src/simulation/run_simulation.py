"""
Compare three strategies for every synthetic rider over the year:

    A. No tool       spend what you earn; borrow when short of essentials
    B. Fixed rule    save 20% of every week's net; draw savings when short, then borrow
    C. monsoon-wallet smart salary engine (src/engine/salary_engine.py)

All strategies start with the rider's own savings, repay debt from any surplus first,
and borrow from an informal lender at 6% a month when they cannot cover essentials.

Usage:
    python src/simulation/run_simulation.py               # uses data/simulated/
    python src/simulation/run_simulation.py --data data/sample
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

import numpy as np
import pandas as pd

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")  # show ₹ correctly on Windows consoles

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "src" / "engine"))
from salary_engine import EngineConfig, RiderState, run_week, weekly_essentials  # noqa: E402


def simple_strategy(nets: np.ndarray, essentials: float, start: float, save_rate: float,
                    rate_w: float) -> list[dict]:
    """Strategies A (save_rate=0) and B (save_rate=0.2)."""
    savings, debt, out = start, 0.0, []
    for net in nets:
        interest = debt * rate_w; debt += interest
        saved = save_rate * max(net, 0.0); savings += saved
        cash = net - saved
        borrowed = 0.0
        if cash >= essentials:
            surplus = cash - essentials
            repaid = min(surplus, debt); debt -= repaid
            spend = essentials + surplus - repaid          # surplus is spent
        else:
            draw = min(essentials - cash, savings); savings -= draw; cash += draw
            borrowed = max(0.0, essentials - cash); debt += borrowed
            spend = essentials
        out.append(dict(net=net, payout=spend, borrowed=borrowed, interest=interest,
                        shortfall_week=borrowed > 0, debt=debt, buffer=savings))
    return out


def summarise(df: pd.DataFrame) -> pd.Series:
    df = df.assign(wk=df.groupby("rider_id").cumcount())
    late = df[df["wk"] >= 8].groupby("rider_id")["shortfall_week"].sum()
    per = df.groupby("rider_id").agg(
        shortfall_weeks=("shortfall_week", "sum"), borrowed=("borrowed", "sum"),
        interest=("interest", "sum"), end_debt=("debt", "last"),
        pay_cv=("payout", lambda s: s.std() / max(s.mean(), 1)), avg_pay=("payout", "mean"))
    return pd.Series({
        "Avg shortfall weeks / rider / year": per["shortfall_weeks"].mean(),
        "Avg shortfall weeks after 8-week warm-up": late.mean(),
        "Riders with 0 shortfall weeks (stable)": (per["shortfall_weeks"] == 0).mean(),
        "Riders stable after warm-up": (late == 0).mean(),
        "Avg borrowed / rider / year (₹)": per["borrowed"].mean(),
        "Avg interest paid / rider / year (₹)": per["interest"].mean(),
        "Avg weekly spendable pay (₹)": per["avg_pay"].mean(),
        "Weekly pay volatility (CV)": per["pay_cv"].median(),
    })


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", default=str(ROOT / "data" / "simulated"))
    ap.add_argument("--out", default=str(ROOT / "data" / "results"))
    a = ap.parse_args()
    d = Path(a.data)
    riders = pd.read_csv(d / "riders.csv")
    bills = pd.read_csv(d / "bills.csv")
    weekly = pd.read_csv(d / "weekly.csv", parse_dates=["week_start"])
    # Keep full weeks only (the year's first and last partial weeks distort pay).
    counts = weekly.groupby("week_start")["rider_id"].transform("size")
    weekly = weekly.sort_values(["rider_id", "week_start"])

    cfg = EngineConfig()
    rows = {"A. No tool": [], "B. Save 20%": [], "C. monsoon-wallet": []}
    ess_map = {}
    for rid, g in weekly.groupby("rider_id"):
        e = weekly_essentials(rid, riders, bills); ess_map[rid] = e
        start = float(riders.loc[riders["rider_id"] == rid, "starting_savings"].iat[0])
        nets = g["net"].to_numpy(dtype=float)
        for name, rate in (("A. No tool", 0.0), ("B. Save 20%", 0.2)):
            for rec in simple_strategy(nets, e, start, rate, cfg.loan_rate_weekly):
                rows[name].append(dict(rider_id=rid, **rec))
        state = RiderState(buffer=start)
        for i, net in enumerate(nets):
            rows["C. monsoon-wallet"].append(dict(rider_id=rid, **run_week(net, e, state, i, cfg)))

    # Riders whose yearly income cannot cover yearly essentials: no smoothing tool can fix that.
    yearly = weekly.groupby("rider_id")["net"].sum()
    ess_year = pd.Series(ess_map) * weekly.groupby("rider_id").size()
    covered = set(yearly[yearly >= ess_year].index)

    # D. monsoon-wallet + forecast model, for the riders the model never saw in training.
    fc_path = Path(a.out) / "forecasts.csv"
    groups = [("All riders", None), ("Riders whose yearly income covers essentials", covered)]
    if fc_path.exists():
        fc = pd.read_csv(fc_path, parse_dates=["week_start"])
        lookup = {(r.rider_id, r.week_start): (r.p20, r.p50, r.p80, r.low_4w) for r in fc.itertuples()}
        test_ids = set(fc["rider_id"])
        rows["D. monsoon-wallet + forecast"] = []
        for rid, g in weekly[weekly["rider_id"].isin(test_ids)].groupby("rider_id"):
            e = ess_map[rid]
            state = RiderState(buffer=float(riders.loc[riders["rider_id"] == rid, "starting_savings"].iat[0]))
            for i, r in enumerate(g.itertuples()):
                q = lookup.get((rid, r.week_start))
                f = (None, 0.5) if q is None else (q[0], min(1.5, (q[2] - q[0]) / 1.683 / max(q[1], 1.0)), q[3])
                rows["D. monsoon-wallet + forecast"].append(dict(rider_id=rid, **run_week(float(r.net), e, state, i, cfg, f)))
        groups.append(("Forecast test riders (never seen by the model), income covers essentials",
                       covered & test_ids))

    out = Path(a.out); out.mkdir(parents=True, exist_ok=True)
    tables = {}
    for label, keep in groups:
        cols = {}
        for name, recs in rows.items():
            if name.startswith("D.") and "test riders" not in label:
                continue
            df = pd.DataFrame(recs)
            if keep is not None:
                df = df[df["rider_id"].isin(keep)]
            cols[name] = summarise(df)
        tables[label] = pd.DataFrame(cols)

    keep_sets = dict(groups)
    pd.DataFrame(rows["C. monsoon-wallet"]).to_csv(out / "engine_weekly.csv", index=False)
    with open(out / "summary.txt", "w", encoding="utf-8") as f:
        for label, t in tables.items():
            n = len(keep_sets[label]) if keep_sets[label] is not None else riders.shape[0]
            block = f"\n=== {label} (n={n}) ===\n{t.round(2).to_string()}\n"
            print(block); f.write(block)
    pd.concat(tables, names=["group", "metric"]).to_csv(out / "summary.csv")
    print(f"Saved results to {out}")


if __name__ == "__main__":
    main()
