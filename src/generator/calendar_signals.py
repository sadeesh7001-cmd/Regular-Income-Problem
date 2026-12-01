"""
Daily demand signals for Bengaluru: weather, holidays/festivals, match nights,
payday and seasonality.

REAL vs SYNTHETIC
-----------------
* Weather: REAL if data/external/weather_bengaluru.csv exists
  (create it with src/generator/fetch_weather.py), otherwise SYNTHETIC.
* Holidays/festivals: built-in 2025 list below is APPROXIMATE. Replace it with
  the official Karnataka list by creating data/external/holidays.csv
  (columns: date,name,kind  where kind is "festival" or "national").
* Match nights: REAL if data/external/matches.csv exists (column: date),
  otherwise SYNTHETIC (random RCB-style home evenings in IPL season).
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd

EXTERNAL = Path(__file__).resolve().parents[2] / "data" / "external"

# Approximate Karnataka 2025 holidays and festivals. VERIFY against the official list.
DEFAULT_HOLIDAYS_2025 = [
    ("2025-01-14", "Makara Sankranti", "festival"),
    ("2025-01-26", "Republic Day", "national"),
    ("2025-02-26", "Maha Shivaratri", "festival"),
    ("2025-03-30", "Ugadi", "festival"),
    ("2025-03-31", "Ramzan (Eid al-Fitr)", "festival"),
    ("2025-04-14", "Ambedkar Jayanti", "national"),
    ("2025-04-18", "Good Friday", "festival"),
    ("2025-05-01", "May Day", "national"),
    ("2025-06-07", "Bakrid", "festival"),
    ("2025-08-15", "Independence Day", "national"),
    ("2025-08-27", "Ganesh Chaturthi", "festival"),
    ("2025-10-01", "Mahanavami", "festival"),
    ("2025-10-02", "Vijayadashami / Gandhi Jayanti", "festival"),
    ("2025-10-20", "Naraka Chaturdashi (Deepavali)", "festival"),
    ("2025-10-22", "Balipadyami (Deepavali)", "festival"),
    ("2025-11-01", "Kannada Rajyotsava", "festival"),
    ("2025-12-25", "Christmas", "festival"),
]

# Approximate share of rainy days per month in Bengaluru (used only when no real weather file).
RAINY_DAY_SHARE = {1: 0.02, 2: 0.02, 3: 0.04, 4: 0.12, 5: 0.25, 6: 0.25,
                   7: 0.30, 8: 0.35, 9: 0.38, 10: 0.33, 11: 0.14, 12: 0.04}

# Month-level demand pattern (1.0 = normal). Post-festival dips in Jan and Nov.
MONTH_FACTOR = {1: 0.92, 2: 0.97, 3: 1.00, 4: 1.04, 5: 1.04, 6: 1.00,
                7: 1.00, 8: 1.02, 9: 1.03, 10: 1.08, 11: 0.90, 12: 1.03}


def _load_weather(dates: pd.DatetimeIndex, rng: np.random.Generator) -> pd.DataFrame:
    path = EXTERNAL / "weather_bengaluru.csv"
    if path.exists():
        w = pd.read_csv(path, parse_dates=["date"]).set_index("date")
        w = w.reindex(dates)
        if w["rain_mm"].notna().mean() > 0.9:
            w["rain_mm"] = w["rain_mm"].fillna(0.0)
            w["temp_max"] = w["temp_max"].interpolate().bfill().ffill()
            w["weather_source"] = "real"
            return w[["rain_mm", "temp_max", "weather_source"]]
    rain = np.zeros(len(dates))
    for i, d in enumerate(dates):
        if rng.random() < RAINY_DAY_SHARE[d.month]:
            rain[i] = rng.gamma(shape=1.3, scale=9.0)  # mm; long tail for heavy days
    temp = np.array([33 if d.month in (3, 4, 5) else 28 for d in dates]) + rng.normal(0, 1.5, len(dates))
    return pd.DataFrame({"rain_mm": rain.round(1), "temp_max": temp.round(1),
                         "weather_source": "synthetic"}, index=dates)


def _load_holidays() -> pd.DataFrame:
    path = EXTERNAL / "holidays.csv"
    if path.exists():
        h = pd.read_csv(path, parse_dates=["date"])
        h["holiday_source"] = "real"
        return h
    h = pd.DataFrame(DEFAULT_HOLIDAYS_2025, columns=["date", "name", "kind"])
    h["date"] = pd.to_datetime(h["date"])
    h["holiday_source"] = "approximate"
    return h


def _load_matches(dates: pd.DatetimeIndex, rng: np.random.Generator) -> tuple[set, str]:
    path = EXTERNAL / "matches.csv"
    if path.exists():
        return set(pd.read_csv(path, parse_dates=["date"])["date"]), "real"
    season = [d for d in dates if (d.month == 3 and d.day >= 22) or d.month == 4 or (d.month == 5 and d.day <= 25)]
    picks = rng.choice(len(season), size=min(7, len(season)), replace=False) if season else []
    return {season[i] for i in picks}, "synthetic"


def build_calendar(start: str = "2025-01-01", days: int = 365, seed: int = 42) -> pd.DataFrame:
    """One row per date with all city-wide demand signals and a combined demand factor."""
    rng = np.random.default_rng(seed)
    dates = pd.date_range(start, periods=days, freq="D")
    cal = _load_weather(dates, rng)

    hol = _load_holidays()
    hol_map = dict(zip(hol["date"], hol["name"]))
    kind_map = dict(zip(hol["date"], hol["kind"]))
    cal["holiday"] = [hol_map.get(d, "") for d in dates]
    cal["is_festival"] = [kind_map.get(d) == "festival" for d in dates]
    cal["is_holiday"] = cal["holiday"] != ""
    fest_dates = sorted(hol.loc[hol["kind"] == "festival", "date"])
    cal["festival_eve"] = [any(0 < (f - d).days <= 2 for f in fest_dates) for d in dates]
    cal["days_to_festival"] = [min([(f - d).days for f in fest_dates if (f - d).days >= 0], default=99) for d in dates]

    matches, match_src = _load_matches(dates, rng)
    cal["match_night"] = [d in matches for d in dates]

    cal["weekday"] = dates.dayofweek          # 0 = Monday
    cal["is_weekend"] = cal["weekday"] >= 5
    hol_days = set(hol["date"])
    cal["long_weekend"] = [
        (d.dayofweek in (4, 5, 6, 0)) and any((d + pd.Timedelta(days=k)) in hol_days for k in (-2, -1, 0, 1, 2))
        and (d.dayofweek in (5, 6) or d in hol_days) for d in dates
    ]
    cal["payday_period"] = dates.day <= 5
    cal["month_end"] = dates.day >= 25
    cal["rain_level"] = pd.cut(cal["rain_mm"], [-0.1, 2.5, 15, 1e9], labels=["none", "light", "heavy"]).astype(str)

    f = np.array([MONTH_FACTOR[d.month] for d in dates])
    f *= np.where(cal["is_weekend"], 1.10, 1.0)
    f *= np.where(cal["rain_level"] == "light", 1.15, 1.0)
    f *= np.where(cal["rain_level"] == "heavy", 1.30, 1.0)
    f *= np.where(cal["temp_max"] >= 34, 1.05, 1.0)
    f *= np.where(cal["festival_eve"], 1.15, 1.0)
    f *= np.where(cal["is_festival"], 0.90, 1.0)
    f *= np.where(cal["long_weekend"], 0.85, 1.0)
    f *= np.where(cal["match_night"], 1.20, 1.0)
    f *= np.where(cal["payday_period"], 1.08, 1.0)
    f *= np.where(cal["month_end"], 0.93, 1.0)
    cal["demand_factor"] = f.round(3)
    cal["match_source"] = match_src
    cal["holiday_source"] = hol["holiday_source"].iat[0] if len(hol) else "none"
    cal.index.name = "date"
    return cal
