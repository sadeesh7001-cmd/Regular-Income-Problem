"""
Synthetic Bengaluru delivery-rider generator for monsoon-wallet.

Creates believable daily earnings for N riders over a year, driven by real or
approximate city signals (rain, festivals, match nights, payday) plus rider-level
behaviour (planned vs actual hours) and shocks (illness, breakdowns, account blocks).

ALL RIDER DATA IS SYNTHETIC. Say so in the demo.

Usage:
    python src/generator/generate_riders.py --n 1000 --start 2025-01-01 --days 365 --seed 42

Outputs (data/simulated/):
    riders.csv   one row per rider: profile, bills, starting position
    bills.csv    one row per bill per rider
    daily.csv    one row per rider per day: hours, orders, pay breakdown, costs, shocks
    weekly.csv   one row per rider per week: payout and net income
    calendar.csv the city-wide signals used
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
from calendar_signals import build_calendar  # noqa: E402

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")  # show ₹ correctly on Windows consoles

OUT = Path(__file__).resolve().parents[2] / "data" / "simulated"

ZONES = ["Koramangala", "HSR Layout", "BTM Layout", "Indiranagar", "Whitefield",
         "Electronic City", "Jayanagar", "Marathahalli", "Hebbal", "Yelahanka"]
PLATFORMS = ["Swiggy", "Zomato", "Zepto", "Blinkit"]

# Rider types: share of riders, working days per week, planned hours per working day.
RIDER_TYPES = {
    "full_time": dict(share=0.55, days=6, hours=(9.0, 11.0)),
    "part_time": dict(share=0.35, days=5, hours=(5.0, 7.0)),
    "weekend":   dict(share=0.10, days=2, hours=(7.0, 9.0)),
}

# Pay assumptions (illustrative; tune to published surveys and cite them).
PAY_PER_ORDER = (28, 38)          # base pay range, ₹
DIST_PAY_PER_KM = 3.0             # ₹ per km
KM_PER_ORDER = (3.5, 5.0)
ORDERS_PER_HOUR = (2.3, 3.0)      # at demand_factor 1.0
FUEL_PER_KM = {"petrol_bike": 2.6, "ev_rental": 1.0, "bicycle": 0.0}
EV_RENT_PER_WEEK = 1500


def make_profiles(n: int, rng: np.random.Generator) -> pd.DataFrame:
    types = rng.choice(list(RIDER_TYPES), size=n, p=[v["share"] for v in RIDER_TYPES.values()])
    rows = []
    for i, t in enumerate(types):
        cfg = RIDER_TYPES[t]
        vehicle = rng.choice(["petrol_bike", "ev_rental", "bicycle"], p=[0.75, 0.2, 0.05])
        ownership = "rented" if vehicle == "ev_rental" else ("own" if vehicle == "bicycle" else rng.choice(["own", "emi"], p=[0.5, 0.5]))
        dependents = int(rng.integers(0, 5)) if t == "full_time" else int(rng.integers(0, 3))
        rows.append(dict(
            rider_id=f"R{i + 1:04d}",
            rider_type=t,
            platform=", ".join(rng.choice(PLATFORMS, size=int(rng.integers(1, 3)), replace=False)),
            zone=rng.choice(ZONES),
            vehicle=vehicle,
            vehicle_ownership=ownership,
            experience_years=round(float(rng.uniform(0.2, 6)), 1),
            dependents=dependents,
            work_days_per_week=cfg["days"],
            planned_hours_per_day=round(float(rng.uniform(*cfg["hours"])), 1),
            # Over-optimism: share of planned hours actually worked on a normal day.
            hours_follow_through=round(float(np.clip(rng.normal(0.80, 0.08), 0.55, 1.0)), 2),
            efficiency=round(float(np.clip(rng.normal(1.0, 0.12), 0.7, 1.35)), 2),
            pay_per_order=round(float(rng.uniform(*PAY_PER_ORDER)), 1),
            km_per_order=round(float(rng.uniform(*KM_PER_ORDER)), 2),
            spends_all_tendency=round(float(rng.uniform(0.6, 1.0)), 2),
            language=rng.choice(["Kannada", "Hindi", "Tamil", "Telugu", "English"], p=[0.4, 0.25, 0.12, 0.13, 0.1]),
        ))
    p = pd.DataFrame(rows)
    p["experience_bonus"] = (1 + np.minimum(p["experience_years"], 5) * 0.02).round(3)
    return p


def make_bills(p: pd.DataFrame, rng: np.random.Generator) -> tuple[pd.DataFrame, pd.DataFrame]:
    bills, fin = [], []
    for r in p.itertuples():
        ft = r.rider_type == "full_time"
        rent = int(rng.integers(5, 9) * 1000) if ft else int(rng.integers(3, 6) * 1000)
        bills.append((r.rider_id, "Rent", rent, "monthly", int(rng.choice([1, 5, 10]))))
        if r.vehicle_ownership == "emi":
            bills.append((r.rider_id, "Bike EMI", int(rng.integers(28, 40) * 100), "monthly", int(rng.choice([5, 7, 15]))))
        if r.vehicle == "ev_rental":
            bills.append((r.rider_id, "EV rental", EV_RENT_PER_WEEK, "weekly", 0))  # day = Monday
        bills.append((r.rider_id, "Phone recharge", 299, "every_28_days", int(rng.integers(1, 28))))
        if r.dependents >= 2 and rng.random() < 0.6:
            bills.append((r.rider_id, "School fees", int(rng.integers(6, 15) * 1000), "june_december", 10))
        if rng.random() < (0.6 if ft else 0.3):
            bills.append((r.rider_id, "Money sent home", int(rng.integers(2, 7) * 1000), "monthly", int(rng.choice([1, 2, 5]))))
        has_debt = rng.random() < 0.35
        if has_debt:
            bills.append((r.rider_id, "Loan repayment", int(rng.integers(5, 25) * 100), "weekly", 0))
        fin.append(dict(
            rider_id=r.rider_id,
            starting_savings=int(rng.choice([0, 1000, 2000, 4000, 8000], p=[0.3, 0.25, 0.2, 0.15, 0.1])),
            existing_debt=int(rng.integers(5, 40) * 1000) if has_debt else 0,
            debt_monthly_rate_pct=float(rng.choice([3, 5, 8])) if has_debt else 0.0,
            weekly_essentials=int((1500 + 600 * r.dependents) * rng.uniform(0.85, 1.15)),
        ))
    b = pd.DataFrame(bills, columns=["rider_id", "bill", "amount", "frequency", "due_day"])
    return b, pd.DataFrame(fin)


def calibrate_costs(p: pd.DataFrame, bills: pd.DataFrame, wk: pd.DataFrame,
                    rng: np.random.Generator) -> tuple[pd.DataFrame, pd.DataFrame]:
    """People's fixed costs adapt to what they earn. Scale each rider's essentials so that
    weekly essentials = ratio x their average weekly net income. Most riders (ratio < 1) earn
    enough over the year but not every week; about 1 in 10 (ratio > 1) cannot cover costs at all."""
    per_week = {"monthly": 12 / 52, "weekly": 1.0, "every_28_days": 7 / 28, "june_december": 2 / 52}
    mean_net = wk.groupby("rider_id")["net"].mean()
    p = p.copy(); bills = bills.copy()
    fixed = bills["bill"].isin(["Phone recharge", "EV rental"])
    p["essentials_ratio"] = np.clip(rng.normal(0.82, 0.12, len(p)), 0.5, 1.2).round(2)
    for i, r in p.iterrows():
        rid = r["rider_id"]
        mask = bills["rider_id"] == rid
        b = bills[mask]
        weekly_bills = float((b["amount"] * b["frequency"].map(per_week)).sum())
        fixed_part = float((b.loc[fixed[mask], "amount"] * b.loc[fixed[mask], "frequency"].map(per_week)).sum())
        current = r["weekly_essentials"] + weekly_bills
        target = r["essentials_ratio"] * max(mean_net.get(rid, 0.0), 500.0)
        k = max(target - fixed_part, 300.0) / max(current - fixed_part, 1.0)
        scale = mask & ~fixed
        bills.loc[scale, "amount"] = (bills.loc[scale, "amount"] * k / 100).round().clip(lower=1) * 100
        p.at[i, "weekly_essentials"] = int(round(r["weekly_essentials"] * k / 50) * 50)
    return p, bills


def simulate_days(p: pd.DataFrame, cal: pd.DataFrame, rng: np.random.Generator) -> pd.DataFrame:
    dates = cal.index
    D = len(dates)
    weekday = cal["weekday"].to_numpy()
    demand = cal["demand_factor"].to_numpy()
    rain = cal["rain_level"].to_numpy()
    match = cal["match_night"].to_numpy()
    out = []

    for r in p.itertuples():
        # Which weekdays this rider usually works.
        if r.rider_type == "weekend":
            work_set = {5, 6}
        else:
            off = rng.choice(7, size=7 - r.work_days_per_week, replace=False)
            work_set = set(range(7)) - set(off)
        scheduled = np.isin(weekday, list(work_set))

        # Shocks: illness, bike breakdowns, account blocks, platform pay-rate cut.
        off_reason = np.array([""] * D, dtype=object)
        repair_cost = np.zeros(D)
        for _ in range(rng.poisson(3)):                        # illness spells
            s = rng.integers(0, D); off_reason[s:s + rng.integers(1, 4)] = "sick"
        for _ in range(rng.poisson(1.2 if r.vehicle != "bicycle" else 0.3)):
            s = rng.integers(0, D); k = int(rng.integers(1, 4))
            off_reason[s:s + k] = "bike_repair"; repair_cost[s] = rng.integers(8, 35) * 100
        if rng.random() < 0.12:                                 # account blocked
            s = rng.integers(0, D); off_reason[s:s + rng.integers(3, 10)] = "account_blocked"
        rate_cut_day = rng.integers(60, D) if rng.random() < 0.25 else D
        family_days = rng.random(D) < 0.03                      # family events, travel home
        off_reason[(off_reason == "") & family_days] = "family"

        heavy = rain == "heavy"
        skip_rain = heavy & (rng.random(D) < 0.35)              # some riders stay home in heavy rain
        off_reason[(off_reason == "") & skip_rain & scheduled] = "rain"

        works = scheduled & (off_reason == "")
        # Extra unscheduled days on match nights / festival eves for keen riders.
        bonus_day = (~scheduled) & (off_reason == "") & ((demand > 1.25) | match) & (rng.random(D) < 0.3)
        works |= bonus_day

        planned = np.where(scheduled, r.planned_hours_per_day, 0.0)
        actual = np.where(works, r.planned_hours_per_day * r.hours_follow_through * rng.normal(1.0, 0.12, D), 0.0)
        actual = np.where(heavy & works, actual * 0.8, actual)
        actual = np.clip(actual, 0, 13).round(1)

        rate_mult = np.where(np.arange(D) >= rate_cut_day, 0.9, 1.0)
        oph = rng.uniform(*ORDERS_PER_HOUR) * r.efficiency * r.experience_bonus
        orders = rng.poisson(np.maximum(actual * oph * demand, 0))
        km = (orders * r.km_per_order * rng.normal(1.0, 0.08, D)).clip(0).round(1)

        base = (orders * r.pay_per_order * rate_mult).round(0)
        dist = (km * DIST_PAY_PER_KM * rate_mult).round(0)
        surge = np.where(rain == "light", orders * 6, 0) + np.where(heavy, orders * 15, 0) + np.where(match, orders * 8, 0)
        surge = np.where(works, surge, 0).round(0)
        tips = np.where(works, rng.binomial(orders, 0.08) * rng.integers(10, 40, D), 0)
        penalty = np.where(works & (rng.random(D) < 0.02), rng.integers(1, 4, D) * 50, 0)
        daily_incentive = np.where(orders >= 22, 150, 0) + np.where(orders >= 30, 150, 0)
        fuel = (km * FUEL_PER_KM[r.vehicle] * rng.normal(1.0, 0.05, D)).clip(0).round(0)
        food = np.where(works, rng.integers(40, 110, D), 0)

        out.append(pd.DataFrame({
            "rider_id": r.rider_id, "date": dates,
            "scheduled": scheduled, "worked": works, "off_reason": np.where(works, "", off_reason),
            "planned_hours": planned, "hours": actual, "orders": orders, "km": km,
            "base_pay": base, "distance_pay": dist, "surge_bonus": surge, "daily_incentive": daily_incentive,
            "tips": tips, "penalty": penalty, "fuel_cost": fuel, "food_cost": food, "repair_cost": repair_cost,
        }))

    d = pd.concat(out, ignore_index=True)
    d["gross"] = d[["base_pay", "distance_pay", "surge_bonus", "daily_incentive", "tips"]].sum(axis=1) - d["penalty"]
    d["work_costs"] = d[["fuel_cost", "food_cost", "repair_cost"]].sum(axis=1)
    d["net"] = d["gross"] - d["work_costs"]
    return d


def weekly(d: pd.DataFrame, rng: np.random.Generator) -> pd.DataFrame:
    """Platforms usually pay weekly. Week ends Sunday; payout lands the following Wednesday."""
    d = d.copy()
    d["week_start"] = d["date"] - pd.to_timedelta(d["date"].dt.dayofweek, unit="D")
    w = d.groupby(["rider_id", "week_start"]).agg(
        orders=("orders", "sum"), hours=("hours", "sum"), planned_hours=("planned_hours", "sum"),
        gross=("gross", "sum"), work_costs=("work_costs", "sum"), net=("net", "sum")).reset_index()
    # Weekly incentive target, e.g. 120 orders = ₹1,500 (scaled down for part-timers).
    target = np.where(w["planned_hours"] >= 40, 120, 60)
    w["incentive_target_orders"] = target
    w["weekly_incentive"] = np.where(w["orders"] >= target, np.where(target == 120, 1500, 600), 0)
    w["payout"] = w["gross"] + w["weekly_incentive"]
    w["net"] = w["net"] + w["weekly_incentive"]
    w["payout_date"] = w["week_start"] + pd.Timedelta(days=9)
    return w


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=1000)
    ap.add_argument("--start", default="2025-01-01")
    ap.add_argument("--days", type=int, default=365)
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--out", default=str(OUT))
    a = ap.parse_args()

    rng = np.random.default_rng(a.seed)
    cal = build_calendar(a.start, a.days, a.seed)
    profiles = make_profiles(a.n, rng)
    bills, fin = make_bills(profiles, rng)
    profiles = profiles.merge(fin, on="rider_id")
    daily = simulate_days(profiles, cal, rng)
    wk = weekly(daily, rng)
    profiles, bills = calibrate_costs(profiles, bills, wk, rng)

    out = Path(a.out); out.mkdir(parents=True, exist_ok=True)
    cal.to_csv(out / "calendar.csv")
    profiles.to_csv(out / "riders.csv", index=False)
    bills.to_csv(out / "bills.csv", index=False)
    daily.to_csv(out / "daily.csv", index=False)
    wk.to_csv(out / "weekly.csv", index=False)

    # Quick sanity summary.
    monthly = daily.assign(m=daily["date"].dt.to_period("M")).groupby(["rider_id", "m"])["net"].sum().reset_index()
    per_rider = monthly.groupby("rider_id")["net"].agg(["mean", "min", "max"])
    per_rider = per_rider.join(profiles.set_index("rider_id")["rider_type"])
    print(f"Wrote {a.n} riders x {a.days} days to {out}")
    print(f"Weather: {cal['weather_source'].iat[0]} | Matches: {cal['match_source'].iat[0]}")
    print("\nAverage monthly net income (₹) by rider type:")
    print(per_rider.groupby("rider_type")["mean"].describe()[["mean", "25%", "50%", "75%"]].round(0))
    print(f"\nShare of riders averaging under ₹15,000/month net: {(per_rider['mean'] < 15000).mean():.0%}")
    swing = (per_rider["max"] / per_rider["min"].clip(lower=1)).median()
    print(f"Median best-month / worst-month ratio: {swing:.1f}x")
    cv = wk.groupby("rider_id")["net"].agg(lambda s: s.std() / max(s.mean(), 1)).median()
    print(f"Median week-to-week income volatility (CV): {cv:.2f}")


if __name__ == "__main__":
    main()
