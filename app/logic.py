"""Glue between the rider app and the monsoon-wallet engine / forecaster."""
from __future__ import annotations

import hashlib
import json
import re
import secrets
import sys
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
for sub in ("engine", "forecast", "generator"):
    sys.path.insert(0, str(ROOT / "src" / sub))
from salary_engine import EngineConfig, RiderState, plan_salary, run_week  # noqa: E402
from calendar_signals import build_calendar  # noqa: E402

try:
    from forecaster import build_features, load_models, predict_next  # noqa: E402
except Exception:  # lightgbm missing: the app still works with the history-based forecast
    build_features = load_models = predict_next = None

USERS = ROOT / "data" / "users"
SAMPLE = ROOT / "data" / "sample"
FREQ = {"Monthly": "monthly", "Weekly": "weekly", "Every 28 days": "every_28_days",
        "Twice a year (Jun & Dec)": "june_december"}
FREQ_BACK = {v: k for k, v in FREQ.items()}
PER_WEEK = {"monthly": 12 / 52, "weekly": 1.0, "every_28_days": 7 / 28, "june_december": 2 / 52}
CFG = EngineConfig()


# ---------- Accounts (prototype: stored locally, PIN is salted and hashed) ----------
DEMO_MOBILE, DEMO_PIN = "9000000000", "1234"


def clean_mobile(m: str) -> str:
    return re.sub(r"\D", "", m or "")[-10:]


def _hash(pin: str, salt: str) -> str:
    return hashlib.pbkdf2_hmac("sha256", pin.encode(), salt.encode(), 100_000).hex()


def _path(mobile: str) -> Path:
    return USERS / f"{clean_mobile(mobile)}.json"


def account_exists(mobile: str) -> bool:
    return _path(mobile).exists()


def save_user(user: dict) -> None:
    USERS.mkdir(parents=True, exist_ok=True)
    _path(user["auth"]["mobile"]).write_text(json.dumps(user, indent=1, default=str), encoding="utf-8")


def create_account(user: dict, mobile: str, pin: str) -> dict:
    salt = secrets.token_hex(8)
    user["auth"] = dict(mobile=clean_mobile(mobile), salt=salt, pin_hash=_hash(pin, salt))
    save_user(user)
    return user


def login(mobile: str, pin: str) -> dict | None:
    p = _path(mobile)
    if not p.exists():
        return None
    user = json.loads(p.read_text(encoding="utf-8"))
    a = user.get("auth", {})
    return user if secrets.compare_digest(a.get("pin_hash", ""), _hash(pin, a.get("salt", ""))) else None


def demo_login() -> dict:
    """Fresh demo account for Ravi every time (so the demo always starts the same way)."""
    return create_account(demo_user(), DEMO_MOBILE, DEMO_PIN)


def rider_type(p: dict) -> str:
    if p["work_days"] <= 2:
        return "weekend"
    return "full_time" if p["work_days"] >= 6 and p["planned_hours"] >= 8 else "part_time"


# ---------- Demo rider (built from the committed 10-rider sample) ----------
def demo_user(until: str = "2025-06-16") -> dict:
    riders = pd.read_csv(SAMPLE / "riders.csv")
    b = pd.read_csv(SAMPLE / "bills.csv")
    # Demo persona: a full-time rider with no existing debt and the highest rent in the sample.
    rent = b[b["bill"] == "Rent"].set_index("rider_id")["amount"]
    pool = riders[(riders["rider_type"] == "full_time") & (riders["existing_debt"] == 0)].copy()
    pool = pool if len(pool) else riders.copy()
    pool["rent"] = pool["rider_id"].map(rent).fillna(0)
    r = pool.sort_values("rent", ascending=False).iloc[0]
    d = pd.read_csv(SAMPLE / "daily.csv", parse_dates=["date"])
    d = d[d["rider_id"] == r["rider_id"]]
    profile = dict(name="Ravi", language="English", platforms=r["platform"].split(", "), zone=r["zone"],
                   vehicle=r["vehicle"], ownership=r["vehicle_ownership"], work_days=int(r["work_days_per_week"]),
                   planned_hours=float(r["planned_hours_per_day"]), starting_savings=int(r["starting_savings"]),
                   living_costs=int(r["weekly_essentials"]), debt=int(r["existing_debt"]),
                   demo=True, demo_rider=r["rider_id"], start_date=str(d["date"].min().date()))
    bills = [dict(bill=x.bill, amount=int(x.amount), frequency=FREQ_BACK[x.frequency], due_day=int(x.due_day))
             for x in b[b["rider_id"] == r["rider_id"]].itertuples()]
    log = [daily_row(x) for x in d[d["date"] < until].itertuples()]
    return dict(profile=profile, bills=bills, log=log)


def daily_row(x) -> dict:
    return dict(date=str(x.date.date()), hours=float(x.hours), planned_hours=float(x.planned_hours),
                orders=int(x.orders), earned=int(x.gross), costs=int(x.work_costs))


def demo_next_days(user: dict, n: int) -> list[dict]:
    d = pd.read_csv(SAMPLE / "daily.csv", parse_dates=["date"])
    d = d[d["rider_id"] == user["profile"]["demo_rider"]]
    last = pd.to_datetime(max(x["date"] for x in user["log"])) if user["log"] else d["date"].min() - pd.Timedelta(days=1)
    return [daily_row(x) for x in d[d["date"] > last].head(n).itertuples()]


# ---------- Money maths ----------
def bills_df(user: dict) -> pd.DataFrame:
    b = pd.DataFrame(user["bills"], columns=["bill", "amount", "frequency", "due_day", "last_paid"])
    if b.empty:
        return b.assign(weekly=[])
    b["code"] = b["frequency"].map(FREQ).fillna("monthly")
    b["weekly"] = (b["amount"].astype(float) * b["code"].map(PER_WEEK)).round(0)
    return b


def essentials(user: dict) -> float:
    return float(user["profile"]["living_costs"]) + float(bills_df(user)["weekly"].sum())


def log_df(user: dict) -> pd.DataFrame:
    d = pd.DataFrame(user["log"], columns=["date", "hours", "planned_hours", "orders", "earned", "costs"])
    if d.empty:
        return d
    d["date"] = pd.to_datetime(d["date"])
    d["net"] = d["earned"] - d["costs"]
    return d.sort_values("date")


def weekly(user: dict) -> pd.DataFrame:
    d = log_df(user)
    if d.empty:
        return pd.DataFrame(columns=["week_start", "net", "hours", "planned_hours", "days", "complete"])
    d["week_start"] = d["date"] - pd.to_timedelta(d["date"].dt.dayofweek, unit="D")
    w = d.groupby("week_start").agg(net=("net", "sum"), hours=("hours", "sum"),
                                    planned_hours=("planned_hours", "sum"), days=("date", "count")).reset_index()
    last = d["date"].max()
    w["complete"] = w["week_start"] + pd.Timedelta(days=6) <= last
    return w


def calendar_for(start: pd.Timestamp, end: pd.Timestamp) -> pd.DataFrame:
    days = int((end - start).days) + 1
    return build_calendar(str(start.date()), max(days, 7), 42).reset_index()


def forecast_next(user: dict, w: pd.DataFrame, planned_next: float | None = None) -> dict:
    """Cautious, likely and high income for the coming week, plus a cautious 4-week total."""
    done = w[w["complete"]]
    ess = essentials(user)
    if len(done) == 0:
        return dict(p20=None, p50=None, p80=None, low_4w=None, source="not enough history")
    if load_models is not None and len(done) >= 8:
        models = load_models()
        if models is not None:
            p = user["profile"]
            nxt = done["week_start"].max() + pd.Timedelta(days=7)
            plan = planned_next if planned_next else p["work_days"] * p["planned_hours"]
            frame = pd.concat([done[["week_start", "net", "hours", "planned_hours"]],
                               pd.DataFrame([dict(week_start=nxt, net=np.nan, hours=np.nan, planned_hours=plan)])])
            frame["rider_id"] = "me"
            cal = calendar_for(frame["week_start"].min(), nxt + pd.Timedelta(days=34))
            r = pd.DataFrame([dict(rider_id="me", rider_type=rider_type(p),
                                   vehicle=p["vehicle"] if p["vehicle"] in ("bicycle", "ev_rental", "petrol_bike") else "petrol_bike")])
            feats = build_features(frame, r, cal)
            out = predict_next(models, feats.iloc[[-1]])
            out["source"] = "forecast model"
            return out
    hist = done["net"].tail(8).to_numpy(dtype=float)
    p20, p50, p80 = np.quantile(hist, [0.2, 0.5, 0.8])
    return dict(p20=p20, p50=p50, p80=p80, low_4w=4 * p20,
                source="your recent weeks (the model needs 8 full weeks)")


def run(user: dict) -> dict:
    """Run the engine over completed weeks, then plan the current week's salary."""
    w = weekly(user)
    ess = essentials(user)
    p = user["profile"]
    state = RiderState(buffer=float(p.get("starting_savings", 0)), debt=float(p.get("debt", 0)))
    rows = []
    done = w[w["complete"]].reset_index(drop=True)
    for i, r in done.iterrows():
        rec = run_week(float(r["net"]), ess, state, i, CFG)
        rows.append(dict(week_start=r["week_start"], **rec))
    hist = pd.DataFrame(rows)
    fc = forecast_next(user, w)
    fc_tuple = None
    if fc["p20"] is not None:
        vol = min(1.5, (fc["p80"] - fc["p20"]) / 1.683 / max(fc["p50"], 1.0))
        fc_tuple = (fc["p20"], vol, fc["low_4w"])
    salary, target = plan_salary(ess, state, len(done), CFG, fc_tuple)
    cur = w[~w["complete"]]
    return dict(weekly=w, history=hist, essentials=ess, salary=salary, target=target, state=state,
                forecast=fc, current=cur.iloc[-1] if len(cur) else None,
                follow=float((w["hours"].sum() / w["planned_hours"].sum())) if w["planned_hours"].sum() else 1.0)


def pots(user: dict, today: pd.Timestamp) -> pd.DataFrame:
    """Per-bill savings pots: how much of each upcoming bill has been set aside so far."""
    b = bills_df(user)
    rows = []
    for x in b.itertuples():
        code = x.code
        if code == "weekly":
            due = today + pd.Timedelta(days=(7 - today.dayofweek) % 7 or 7)
            cycle = 7
        elif code == "june_december":
            yr = today.year
            cands = [pd.Timestamp(yr, 6, min(x.due_day, 28)), pd.Timestamp(yr, 12, min(x.due_day, 28)),
                     pd.Timestamp(yr + 1, 6, min(x.due_day, 28))]
            due = min(c for c in cands if c >= today)
            cycle = 182
        else:
            day = min(int(x.due_day) or 1, 28)
            due = pd.Timestamp(today.year, today.month, day)
            if due < today:
                due = (due + pd.offsets.MonthBegin(1)).replace(day=day)
            cycle = 28 if code == "every_28_days" else 30
        days_left = (due - today).days
        saved = min(float(x.amount), float(x.amount) * max(0.0, 1 - days_left / cycle))
        rows.append(dict(bill=x.bill, amount=int(x.amount), due=due, days_left=days_left,
                         weekly=int(x.weekly), saved=int(round(saved, -1))))
    return pd.DataFrame(rows)


def best_days(today: pd.Timestamp, n: int = 3) -> list[tuple]:
    cal = calendar_for(today + pd.Timedelta(days=1), today + pd.Timedelta(days=7))
    cal = cal.sort_values("demand_factor", ascending=False).head(n)
    out = []
    for c in cal.itertuples():
        why = [t for t, f in (("rain likely", c.rain_level != "none"), ("match night", c.match_night),
                              ("festival rush", c.festival_eve), ("payday week", c.payday_period),
                              ("weekend", c.is_weekend)) if f]
        out.append((c.date, ", ".join(why) or "steady demand", c.demand_factor))
    return out


def project_buffer(state: RiderState, ess: float, weekly_income: float, weeks: int = 8) -> list[float]:
    s = RiderState(buffer=state.buffer, debt=state.debt, history=list(state.history))
    out = []
    for i in range(weeks):
        run_week(weekly_income, ess, s, 99, CFG)
        out.append(s.buffer)
    return out


def week_statement(user: dict, rec: pd.Series) -> dict:
    """Plain-language breakdown of one finished week: where the money came from and where it went."""
    b = bills_df(user)
    living = float(user["profile"]["living_costs"])
    ess = essentials(user)
    bills = [(x.bill, float(x.weekly)) for x in b.itertuples() if x.weekly > 0]
    spend_free = max(0.0, float(rec["payout"]) - ess)
    return dict(
        earned=float(rec["net"]), from_buffer=float(rec["topup"]), borrowed=float(rec["borrowed"]),
        bills=bills, bills_total=sum(v for _, v in bills), living=living, free=spend_free,
        spending_money=living + spend_free, to_buffer=float(rec["to_buffer"]), repaid=float(rec["repaid"]),
        buffer_after=float(rec["buffer"]), lean=float(rec["topup"]) > 0 or float(rec["borrowed"]) > 0)
