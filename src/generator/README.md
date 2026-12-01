# Synthetic rider generator

Creates a year of believable daily earnings for Bengaluru delivery riders. This data is the base for the smart salary engine, the forecast and the 1,000-rider simulation.

**All rider data is synthetic.** Say so in the demo, as the Finance track rule requires.

## Quick start

```bash
pip install -r requirements.txt

# Optional: use REAL Bengaluru weather (free Open-Meteo API, no key)
python src/generator/fetch_weather.py --start 2025-01-01 --end 2025-12-31

# Generate 1,000 riders for 2025
python src/generator/generate_riders.py --n 1000 --start 2025-01-01 --days 365 --seed 42
```

The outputs go to `data/simulated/`, which is git-ignored (about 40 MB). A 10-rider sample is in `data/sample/` for quick tests and the demo.

## Output files

| File | One row per | Key columns |
|---|---|---|
| `riders.csv` | rider | type, zone, vehicle, planned hours, follow-through (over-optimism), savings, debt, weekly essentials |
| `bills.csv` | bill | rent, bike EMI, EV rental, phone, school fees, money sent home, loan repayment, with due days |
| `daily.csv` | rider per day | planned vs actual hours, orders, km, base, distance and surge pay, incentives, tips, penalties, fuel, food, repairs, off-day reason, gross, net |
| `weekly.csv` | rider per week | orders, hours, weekly incentive, payout, payout date, net |
| `calendar.csv` | date | rain, temperature, holidays, festival eve, match night, long weekend, payday, combined demand factor |

## What drives earnings

- **Demand factor** (city-wide): rain (+15% light, +30% heavy), weekends, festival eves (+15%), festival days (–10%), long weekends (–15%), match nights (+20%), payday period (+8%), month end (–7%), and monthly seasonality (dips in January and November)
- **Rider behaviour:** works fewer hours than planned (a follow-through of 55–100%), and sometimes stays home in heavy rain
- **Shocks:** illness, bike breakdowns with repair costs, account blocks, family days, and a possible pay-rate cut

## Real vs synthetic data

| Signal | Default | To make it real |
|---|---|---|
| Weather | Synthetic | Run `fetch_weather.py` → `data/external/weather_bengaluru.csv` |
| Holidays and festivals | Approximate 2025 list | Add `data/external/holidays.csv` (`date,name,kind`) from the official Karnataka list |
| Match nights | Synthetic (7 evenings in IPL season) | Add `data/external/matches.csv` (`date`) with real RCB home fixtures |
| Rider earnings | Synthetic | — (no public per-rider data exists) |

## Calibration (seed 42, 1,000 riders)

- Average monthly net income: about ₹23,000 for full-timers, ₹10,000 for part-timers and ₹6,400 for weekend riders
- Each rider's fixed costs are scaled to their income (essentials average about 82% of weekly net), so most riders earn enough over the year but not every week. About 1 in 10 can't cover their costs at all; no smoothing tool can fix that, so the simulation reports them separately
- 47% of riders average under ₹15,000 a month (the problem statement cites 40% of gig workers)
- Median week-to-week income volatility (coefficient of variation): 0.33

The pay assumptions at the top of `generate_riders.py` are illustrative. Tune them to published gig-worker surveys, and cite those surveys in the pitch.
