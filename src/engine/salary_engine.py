"""
Smart salary engine for monsoon-wallet.

Runs once a week per rider. Turns irregular net earnings into a steady, safe weekly
salary, using a safety buffer that fills in good weeks and tops up lean weeks.

Core rules (see PROJECT_SPECIFICATION.md, section 5):
    Essentials E      = weekly living costs + every bill converted to a weekly amount
    Cautious forecast F = low-end (20th percentile) estimate of next week's net income
    Safe salary S     = E + gamma * max(0, F - E)
    Buffer target B*  = max(E, beta * E * (1 + volatility))
    Good week (N >= S): pay S; the extra builds a small emergency cushion, then repays any debt,
                        then fills the buffer up to B*; anything beyond B* is paid as a bonus
    Lean week (N <  S): pay S, topping up from the buffer as far as it allows
    Shortfall week    : the rider still cannot cover E, so they would have to borrow

The forecast is pluggable. Until the forecast model exists, `history_forecast` uses the
20th percentile of the last 8 weeks of net income.
"""
from __future__ import annotations

import sys

from dataclasses import dataclass, field

import numpy as np
import pandas as pd

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")  # show ₹ correctly on Windows consoles

WEEKS_PER_MONTH = 52 / 12


@dataclass
class EngineConfig:
    gamma: float = 0.70           # share of forecast income above essentials paid as salary
    beta: float = 3.0             # buffer target in weeks of essentials
    quantile: float = 0.20        # cautious forecast percentile
    lookback_weeks: int = 8       # history used by the fallback forecast
    ramp_up_weeks: int = 4        # accumulation mode: salary = essentials only
    emergency_weeks: float = 1.5  # cushion built before repaying debt
    loan_rate_weekly: float = 0.06 / WEEKS_PER_MONTH   # informal lender, 6% a month


@dataclass
class RiderState:
    buffer: float
    debt: float = 0.0
    history: list = field(default_factory=list)


def weekly_essentials(rider_id: str, riders: pd.DataFrame, bills: pd.DataFrame) -> float:
    """Weekly living costs plus every bill converted to a weekly amount (₹)."""
    base = float(riders.loc[riders["rider_id"] == rider_id, "weekly_essentials"].iat[0])
    per_week = {"monthly": 1 / WEEKS_PER_MONTH, "weekly": 1.0,
                "every_28_days": 7 / 28, "june_december": 2 / 52}
    b = bills[bills["rider_id"] == rider_id]
    return round(base + float((b["amount"] * b["frequency"].map(per_week)).sum()), 0)


def history_forecast(history: list, cfg: EngineConfig) -> tuple[float | None, float]:
    """Fallback cautious forecast: (20th percentile, volatility) of recent weekly net income."""
    recent = history[-cfg.lookback_weeks:]
    if len(recent) < 3:
        return None, 0.5
    arr = np.asarray(recent, dtype=float)
    vol = float(arr.std() / max(arr.mean(), 1.0))
    return float(np.quantile(arr, cfg.quantile)), min(vol, 1.5)


def plan_salary(essentials: float, state: RiderState, week_no: int, cfg: EngineConfig,
                forecast: tuple | None = None) -> tuple[float, float]:
    """Safe salary and buffer target for the coming week, decided before it starts."""
    fc = forecast if forecast is not None else history_forecast(state.history, cfg)
    f_low, vol = fc[0], fc[1]
    low_4w = fc[2] if len(fc) > 2 else None

    # Buffer target grows with volatility, and with any gap the 4-week forecast sees coming
    target = max(essentials, cfg.beta * essentials * (1 + vol))
    if low_4w is not None and not np.isnan(low_4w):
        gap_ahead = max(0.0, 4 * essentials - low_4w)       # cautious shortfall over the next 4 weeks
        target = max(target, gap_ahead + cfg.emergency_weeks * essentials)

    # Safe salary: essentials, plus a share of the cautious forecast above essentials,
    # released only as the buffer fills (an empty buffer means rebuild first).
    if week_no < cfg.ramp_up_weeks or f_low is None:
        salary = essentials                                   # accumulation mode
    else:
        fill = min(1.0, state.buffer / target)
        salary = essentials + cfg.gamma * max(0.0, f_low - essentials) * fill
    return salary, target


def run_week(net: float, essentials: float, state: RiderState, week_no: int,
             cfg: EngineConfig, forecast: tuple | None = None) -> dict:
    """Apply one week of the smart salary rules. Mutates `state`; returns the week's record.
    `forecast` = (low_next_week, volatility) or (low_next_week, volatility, low_next_4_weeks)."""
    salary, target = plan_salary(essentials, state, week_no, cfg, forecast)

    # 3. Interest on any outstanding debt
    interest = state.debt * cfg.loan_rate_weekly
    state.debt += interest

    bonus = topup = to_buffer = repaid = borrowed = 0.0
    if net >= salary:
        surplus = net - salary
        # Order: small emergency cushion -> repay debt -> fill buffer to target -> bonus.
        cushion = min(surplus, max(0.0, min(cfg.emergency_weeks * essentials, target) - state.buffer))
        state.buffer += cushion; surplus -= cushion
        repaid = min(surplus, state.debt); state.debt -= repaid; surplus -= repaid
        fill_up = min(surplus, max(0.0, target - state.buffer)); state.buffer += fill_up; surplus -= fill_up
        to_buffer = cushion + fill_up
        bonus = surplus
        payout = salary + bonus
    else:
        topup = min(salary - net, state.buffer); state.buffer -= topup
        payout = net + topup

    # 4. Shortfall: still cannot cover essentials, so the rider borrows the gap
    shortfall = max(0.0, essentials - payout)
    if shortfall > 0:
        borrowed = shortfall; state.debt += borrowed; payout += borrowed

    state.history.append(net)
    return dict(net=round(net), salary=round(salary), payout=round(payout), bonus=round(bonus),
                to_buffer=round(to_buffer), topup=round(topup), buffer=round(state.buffer),
                buffer_target=round(target), buffer_weeks=round(state.buffer / max(essentials, 1), 1),
                shortfall=round(shortfall), borrowed=round(borrowed), interest=round(interest),
                repaid=round(repaid), debt=round(state.debt), shortfall_week=shortfall > 0,
                status=status(state.buffer, essentials, shortfall))


def status(buffer: float, essentials: float, shortfall: float) -> str:
    if shortfall > 0:
        return "red"
    return "green" if buffer >= 2 * essentials else "yellow"


def run_rider(rider_id: str, weekly: pd.DataFrame, riders: pd.DataFrame, bills: pd.DataFrame,
              cfg: EngineConfig | None = None, forecaster=None) -> pd.DataFrame:
    """Run the engine for one rider across all their weeks.
    `forecaster(rider_id, week_start, history) -> (low_estimate, volatility)` can replace the fallback."""
    cfg = cfg or EngineConfig()
    e = weekly_essentials(rider_id, riders, bills)
    start = float(riders.loc[riders["rider_id"] == rider_id, "starting_savings"].iat[0])
    state = RiderState(buffer=start)
    w = weekly[weekly["rider_id"] == rider_id].sort_values("week_start")
    rows = []
    for i, r in enumerate(w.itertuples()):
        fc = forecaster(rider_id, r.week_start, state.history) if forecaster else None
        rec = run_week(float(r.net), e, state, i, cfg, fc)
        rows.append(dict(rider_id=rider_id, week_start=r.week_start, essentials=e, **rec))
    return pd.DataFrame(rows)


if __name__ == "__main__":
    # Demo: show one rider's year, week by week.
    import argparse
    from pathlib import Path

    root = Path(__file__).resolve().parents[2]
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", default=str(root / "data" / "sample"))
    ap.add_argument("--rider", default="R0001")
    a = ap.parse_args()
    d = Path(a.data)
    riders = pd.read_csv(d / "riders.csv")
    bills = pd.read_csv(d / "bills.csv")
    weekly = pd.read_csv(d / "weekly.csv", parse_dates=["week_start"])
    out = run_rider(a.rider, weekly, riders, bills)
    cols = ["week_start", "net", "salary", "payout", "buffer", "buffer_weeks", "borrowed", "status"]
    print(f"Rider {a.rider} | weekly essentials ₹{out['essentials'].iat[0]:,.0f}")
    print(out[cols].to_string(index=False))
    print(f"\nIncome ranged ₹{out['net'].min():,} to ₹{out['net'].max():,}; "
          f"shortfall weeks: {int(out['shortfall_week'].sum())}")
