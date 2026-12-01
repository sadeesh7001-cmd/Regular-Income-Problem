"""Calculations behind the rider screens: daily predictions, usual ranges, events, bill pots and month summaries."""
from __future__ import annotations

from datetime import date, timedelta

import numpy as np
import pandas as pd

import logic as L
from i18n import t, db, dd, wdfull

# Event effects relative to a normal day (same assumptions as the rider data generator).
EFFECTS = {"rain_light": 1.15, "rain_heavy": 1.30, "heat": 1.05, "festival_eve": 1.15, "festival": 0.90,
           "long_weekend": 0.85, "match": 1.20, "payday": 1.08, "month_end": 0.93}


# ---------------------------------------------------------------- dates
def today(user: dict) -> pd.Timestamp:
    """Demo accounts live in 2025, so 'today' is the last logged day. Real accounts use the real date."""
    d = L.log_df(user)
    if user["profile"].get("demo") and not d.empty:
        return d["date"].max().normalize()
    real = pd.Timestamp(date.today())
    return max(real, d["date"].max().normalize()) if not d.empty else real


# ---------------------------------------------------------------- usual earnings & predictions
def usual_by_weekday(user: dict, as_of: pd.Timestamp, weeks: int = 8) -> dict:
    """For each weekday: share of days worked, median, 25th and 75th percentile over recent weeks (worked days)."""
    d = L.log_df(user)
    out = {}
    if d.empty:
        return {k: dict(work_share=0, median=0, lo=0, hi=0, n=0) for k in range(7)}
    r = d[(d["date"] > as_of - pd.Timedelta(days=7 * weeks)) & (d["date"] <= as_of)]
    for k in range(7):
        v = r[r["date"].dt.dayofweek == k]["net"]
        w = v[v > 0]
        out[k] = dict(work_share=(len(w) / len(v)) if len(v) else 0.0, n=len(v),
                      median=float(w.median()) if len(w) else 0.0,
                      lo=round(float(np.percentile(w, 25)), -1) if len(w) else 0.0,
                      hi=round(float(np.percentile(w, 75)), -1) if len(w) else 0.0)
    return out


def event_factor(c) -> tuple[float, list[str]]:
    """Effect of events on one day relative to that weekday's usual (weekends and seasons are already in 'usual')."""
    f, why = 1.0, []
    if c.rain_level == "heavy":
        f *= EFFECTS["rain_heavy"]; why.append(t("🌧️ Heavy rain: many more orders"))
    elif c.rain_level == "light":
        f *= EFFECTS["rain_light"]; why.append(t("🌦️ Rain expected: more orders"))
    if c.festival_eve:
        f *= EFFECTS["festival_eve"]; why.append(t("🎉 Festival rush"))
    if c.is_festival:
        f *= EFFECTS["festival"]; why.append(t("🪔 {h}: quieter", h=c.holiday))
    if c.long_weekend:
        f *= EFFECTS["long_weekend"]; why.append(t("🧳 Long weekend: people leave town"))
    if c.match_night:
        f *= EFFECTS["match"]; why.append(t("🏏 Match night"))
    if c.payday_period:
        f *= EFFECTS["payday"]; why.append(t("💸 Payday week"))
    if c.month_end:
        f *= EFFECTS["month_end"]; why.append(t("📉 Month-end: people spend less"))
    return f, why


def predict_days(user: dict, R: dict, start: pd.Timestamp, days: int) -> pd.DataFrame:
    """Expected earning for each day from `start`, scaled so the coming week matches the weekly forecast."""
    as_of = start - pd.Timedelta(days=1)
    usual = usual_by_weekday(user, as_of)
    cal = L.calendar_for(start, start + pd.Timedelta(days=max(days, 7) - 1))
    rows = []
    for c in cal.itertuples():
        u = usual[c.date.dayofweek]
        f, why = event_factor(c)
        off = u["work_share"] < 0.35
        raw = 0.0 if off else u["median"] * f
        rows.append(dict(date=c.date, raw=raw, off=off, factor=f, why=why, lo=u["lo"], hi=u["hi"], usual=u["median"]))
    p = pd.DataFrame(rows)
    p50 = R["forecast"].get("p50")
    week_raw = p.head(7)["raw"].sum()
    scale = (p50 / week_raw) if (p50 and week_raw > 0) else 1.0
    scale = float(np.clip(scale, 0.6, 1.4))
    p["expected"] = (p["raw"] * scale).round(-1)
    p["effect_pct"] = ((p["factor"] - 1) * 100).round().astype(int)
    return p.head(days)


def later_events(user: dict, as_of: pd.Timestamp, horizon: int = 150, skip: int = 7, limit: int = 6) -> list[dict]:
    """Bigger days beyond next week: festivals, long weekends, payday weeks and month-ends."""
    start = as_of + pd.Timedelta(days=skip + 1)
    cal = L.calendar_for(start, as_of + pd.Timedelta(days=horizon))
    ev = []
    for c in cal.itertuples():
        if c.is_festival:
            ev.append(dict(date=c.date, icon="🪔", title=t("{h}: rush the day before, quieter on the day", h=c.holiday),
                           tip=t("+15% on {a}, −10% on {b}", a=db(c.date - pd.Timedelta(days=1)), b=db(c.date)), pct=15))
        elif c.is_holiday and c.long_weekend:
            ev.append(dict(date=c.date, icon="🧳", title=t("{h} long weekend: many people leave the city", h=c.holiday),
                           tip=t("Expect a slower weekend"), pct=-15))
    nxt_pay = pd.Timestamp(start.year, start.month, 1) + pd.DateOffset(months=1)
    if start.day == 1:
        nxt_pay = start
    ev.append(dict(date=nxt_pay, icon="💸", title=t("Payday week: more orders"),
                   tip=t("{a}–{b}: good days to work extra", a=nxt_pay.day, b=db(nxt_pay + pd.Timedelta(days=4))), pct=8))
    me = pd.Timestamp(start.year, start.month, 25)
    if me < start:
        me = me + pd.DateOffset(months=1)
    ev.append(dict(date=me, icon="📉", title=t("Month-end: people spend less"),
                   tip=t("{a}–{b}: your reserve covers a lighter week", a=me.day, b=db(me + pd.offsets.MonthEnd(0))), pct=-7))
    seen, out = set(), []
    for e in sorted(ev, key=lambda x: x["date"]):
        key = (e["title"], e["date"].month)
        if key not in seen:
            seen.add(key); out.append(e)
    return out[:limit]


# ---------------------------------------------------------------- bills
def _due_dates(code: str, due_day: int, around: pd.Timestamp) -> list[pd.Timestamp]:
    dd = max(1, min(int(due_day or 1), 28))
    if code == "weekly":
        anchor = pd.Timestamp(2024, 1, 1)  # Mondays
        k0 = (around - anchor).days // 7
        return [anchor + pd.Timedelta(days=7 * k) for k in range(k0 - 6, k0 + 8)]
    if code == "every_28_days":
        anchor = pd.Timestamp(2024, 1, dd)
        k0 = (around - anchor).days // 28
        return [anchor + pd.Timedelta(days=28 * k) for k in range(k0 - 3, k0 + 4)]
    if code == "june_december":
        return [pd.Timestamp(y, m, dd) for y in (around.year - 1, around.year, around.year + 1) for m in (6, 12)]
    return [pd.Timestamp(y, m, dd) for y in (around.year - 1, around.year, around.year + 1) for m in range(1, 13)]


def per_month_text(amount: float, code: str) -> str:
    if code == "monthly":
        return t("₹{a} / month", a=f"{amount:,.0f}")
    if code == "weekly":
        return t("₹{a} / week (≈ ₹{m} / month)", a=f"{amount:,.0f}", m=f"{amount * 52 / 12:,.0f}")
    if code == "every_28_days":
        return t("₹{a} every 28 days", a=f"{amount:,.0f}")
    return t("₹{a} twice a year (≈ ₹{m} / month)", a=f"{amount:,.0f}", m=f"{amount / 6:,.0f}")


def bill_status(user: dict, as_of: pd.Timestamp) -> pd.DataFrame:
    """Per bill: amount, weekly share, collected so far since it was last paid, next due date, last paid date."""
    b = L.bills_df(user)
    start = pd.Timestamp(user["profile"].get("start_date") or as_of)
    rows = []
    for i, x in b.iterrows():
        code = x["code"]
        paid = pd.Timestamp(x["last_paid"]) if isinstance(x.get("last_paid"), str) and x.get("last_paid") else None
        cycle_start = paid if paid is not None else start
        dues = _due_dates(code, x["due_day"], as_of)
        due = min([d for d in dues if d > cycle_start] or [as_of])
        collected = min(float(x["amount"]), float(x["weekly"]) * max(0, (as_of - cycle_start).days) / 7)
        rows.append(dict(idx=i, bill=x["bill"], amount=float(x["amount"]), code=code, weekly=float(x["weekly"]),
                         collected=round(collected, -1) if collected < x["amount"] else float(x["amount"]),
                         due=due, days_left=(due - as_of).days, last_paid=paid, per_month=per_month_text(x["amount"], code)))
    return pd.DataFrame(rows)


def demo_mark_paid(user: dict, as_of: pd.Timestamp) -> None:
    """Demo: assume Ravi paid each bill on its most recent due date."""
    for bl in user["bills"]:
        code = L.FREQ.get(bl["frequency"], "monthly")
        past = [d for d in _due_dates(code, bl["due_day"], as_of) if d <= as_of]
        bl["last_paid"] = str(max(past).date()) if past else None


# ---------------------------------------------------------------- weeks & months
def reserve(user: dict, R: dict) -> float:
    """Reserve after any bill top-ups taken from it."""
    return float(R["state"].buffer) - float(sum(a["amount"] for a in user.get("reserve_out", [])))


def month_summary(user: dict, R: dict, year: int, month: int) -> dict | None:
    """Breakdown for weeks starting in a month: where every rupee earned went."""
    h = R["history"]
    if not len(h):
        return None
    w = h[(h["week_start"].dt.year == year) & (h["week_start"].dt.month == month)]
    if not len(w):
        return None
    parts = dict(earned=0.0, bills=0.0, personal=0.0, extra=0.0, reserve_in=0.0, reserve_out=0.0, repaid=0.0, borrowed=0.0)
    slow = []
    for _, r in w.iterrows():
        S = L.week_statement(user, r)
        parts["earned"] += S["earned"]; parts["bills"] += S["bills_total"]; parts["personal"] += S["living"]
        parts["extra"] += S["free"]; parts["reserve_in"] += S["to_buffer"]; parts["reserve_out"] += S["from_buffer"]
        parts["repaid"] += S["repaid"]; parts["borrowed"] += S["borrowed"]
        if S["lean"]:
            slow.append(r["week_start"])
    d = L.log_df(user)
    first, last = w["week_start"].min(), w["week_start"].max() + pd.Timedelta(days=6)
    parts["days_worked"] = int(((d["date"] >= first) & (d["date"] <= last) & (d["hours"] > 0)).sum())
    parts["weeks"] = len(w); parts["slow"] = slow; parts["first"] = first; parts["last"] = last
    return parts


# ---------------------------------------------------------------- monthly slow-day plan
def cycle_bounds(user: dict, as_of: pd.Timestamp) -> tuple[pd.Timestamp, pd.Timestamp]:
    """Month cycle from the rider's start day (1st or salary day) to the day before the next start day."""
    d = int(user["profile"].get("cycle_day", 1) or 1)
    d = max(1, min(d, 28))
    start = pd.Timestamp(as_of.year, as_of.month, d)
    if start > as_of:
        start = start - pd.DateOffset(months=1)
    end = start + pd.DateOffset(months=1) - pd.Timedelta(days=1)
    return pd.Timestamp(start), pd.Timestamp(end)


def month_plan(user: dict, R: dict, as_of: pd.Timestamp) -> dict:
    """Plan for the current month cycle.

    daily need  = weekly need / 7
    weak day    = a day that earns (or is expected to earn) less than the daily need; its gap must be covered by savings
    target      = total gap of all weak days in the cycle (actual for past days, predicted for the rest)
    good day    = earned more than usual for that weekday; save the extra, but only until the target is reached
    """
    start, end = cycle_bounds(user, as_of)
    need = R["essentials"] / 7
    usual = usual_by_weekday(user, start - pd.Timedelta(days=1))
    d = L.log_df(user)
    logged = {r.date.normalize(): r for r in d.itertuples()} if not d.empty else {}
    preds = {}
    if len(R["history"]) and end > as_of:
        p = predict_days(user, R, as_of + pd.Timedelta(days=1), int((end - as_of).days))
        preds = {r.date.normalize(): r for r in p.itertuples()}
    days = []
    for k in range((end - start).days + 1):
        dte = start + pd.Timedelta(days=k)
        u = usual[dte.dayofweek]
        u_amt = 0.0 if u["work_share"] < 0.35 else u["median"]
        if dte <= as_of:
            if dte not in logged:
                days.append(dict(date=dte, kind="missing", value=None, usual=u_amt, weak=False, gap=0.0, extra=0.0, save=0.0))
                continue
            v = float(logged[dte].net)
            days.append(dict(date=dte, kind="past", value=v, usual=u_amt, weak=v < need, gap=max(0.0, need - v),
                             extra=max(0.0, v - u_amt) if v >= need else 0.0, save=0.0))
        else:
            r = preds.get(dte)
            v = float(r.expected) if r is not None else u_amt
            why = (r.why[0] if (r is not None and r.why) else (t("Usual day off") if u_amt == 0 else ""))
            days.append(dict(date=dte, kind="future", value=v, usual=u_amt, weak=v < need, gap=max(0.0, need - v),
                             extra=0.0, save=0.0, why=why))
    target = sum(x["gap"] for x in days)
    saved = 0.0
    for x in days:
        if x["kind"] == "past" and x["extra"] > 0:
            x["save"] = min(x["extra"], max(0.0, target - saved))
            saved += x["save"]
    used = sum(x["gap"] for x in days if x["kind"] == "past")
    left = [x for x in days if x["kind"] == "future" and x["weak"]]
    today = next((x for x in days if x["date"] == as_of), None)
    return dict(start=start, end=end, daily_need=need, days=days, target=target, saved=saved, used=used,
                remaining=max(0.0, target - saved), slow_left=left, today=today)


def advice_for(day: dict | None, plan: dict) -> dict:
    """One plain message for a logged day."""
    if day is None or day.get("kind") != "past":
        return dict(kind="none", icon="📝", title=t("Log today's earnings to get today's advice"), body="")
    v, u, need = day["value"], day["usual"], plan["daily_need"]
    f = lambda x: f"{x:,.0f}"
    if day["weak"]:
        return dict(kind="slow", icon="🛟", title=t("Slow day: use ₹{g} from your savings", g=f(day["gap"])),
                    body=t("You earned ₹{v}; a day needs about ₹{n} for bills and personal expenses.", v=f(v), n=f(need)))
    if day["save"] > 0:
        return dict(kind="save", icon="💰", title=t("Great day! Save ₹{s} today", s=f(day["save"])),
                    body=t("You earned ₹{v}; your usual {d} is ₹{u}. This goes towards this month's slow days.",
                           v=f(v), d=wdfull(day["date"]), u=f(u)))
    if day["extra"] > 0:
        return dict(kind="covered", icon="🎉", title=t("Slow days covered this month ✓"),
                    body=t("You earned ₹{x} more than usual. Keep it, or add it to your reserve.", x=f(day["extra"])))
    return dict(kind="normal", icon="👍", title=t("Normal day: nothing extra to save"),
                body=t("You earned ₹{v}; your usual {d} is ₹{u}. Your daily need of ₹{n} is covered.",
                       v=f(v), d=wdfull(day["date"]), u=f(u), n=f(need)))


def preview_advice(user: dict, R: dict, plan: dict, day: pd.Timestamp, net: float) -> dict:
    """Advice for an amount the rider is about to save (before it is logged)."""
    u = usual_by_weekday(user, plan["start"] - pd.Timedelta(days=1))[day.dayofweek]
    u_amt = 0.0 if u["work_share"] < 0.35 else u["median"]
    need = plan["daily_need"]
    weak = net < need
    extra = max(0.0, net - u_amt) if not weak else 0.0
    save = min(extra, plan["remaining"])
    return advice_for(dict(kind="past", value=net, usual=u_amt, weak=weak, gap=max(0.0, need - net), extra=extra,
                           save=save, date=day), plan)


# ---------------------------------------------------------------- recovery plan
def recovery(user: dict, R: dict, as_of: pd.Timestamp) -> dict | None:
    """If the month cycle is heading for a loss, how many extra hours a day would make it up.

    expected = earned so far this cycle + predicted earnings for the rest of the cycle
    short    = monthly need (weekly need / 7 x days in cycle) - expected
    rate     = what the rider keeps per hour over the last 8 weeks
    extra    = short / rate / working days left, rounded up to the nearest half hour
    """
    start, end = cycle_bounds(user, as_of)
    if end <= as_of or not len(R["history"]):
        return None
    d = L.log_df(user)
    need = R["essentials"] / 7 * ((end - start).days + 1)
    so_far = float(d[(d["date"] >= start) & (d["date"] <= as_of)]["net"].sum())
    p = predict_days(user, R, as_of + pd.Timedelta(days=1), int((end - as_of).days))
    short = need - (so_far + float(p["expected"].sum()))
    work_days = int((~p["off"]).sum())
    if short <= 0 or work_days == 0:
        return None
    r = d[(d["date"] > as_of - pd.Timedelta(days=56)) & (d["hours"] > 0)]
    rate = float(r["net"].sum() / r["hours"].sum()) if len(r) and r["hours"].sum() > 0 else 0.0
    if rate <= 0:
        return None
    extra = float(np.ceil(short / rate / work_days * 2) / 2)
    return dict(short=short, extra=max(extra, 0.5), days=work_days, end=end, rate=rate, too_much=extra > 3)
