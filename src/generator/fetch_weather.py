"""
Download REAL daily Bengaluru weather from the free Open-Meteo archive API (no key needed)
and save it to data/external/weather_bengaluru.csv for the generator to use.

Usage:
    python src/generator/fetch_weather.py --start 2025-01-01 --end 2025-12-31
"""
import argparse
import csv
import json
import urllib.request
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / "data" / "external" / "weather_bengaluru.csv"


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--start", default="2025-01-01")
    p.add_argument("--end", default="2025-12-31")
    a = p.parse_args()
    url = ("https://archive-api.open-meteo.com/v1/archive?latitude=12.97&longitude=77.59"
           f"&start_date={a.start}&end_date={a.end}"
           "&daily=precipitation_sum,temperature_2m_max&timezone=Asia%2FKolkata")
    with urllib.request.urlopen(url, timeout=30) as r:
        d = json.load(r)["daily"]
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with OUT.open("w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["date", "rain_mm", "temp_max"])
        for row in zip(d["time"], d["precipitation_sum"], d["temperature_2m_max"]):
            w.writerow(row)
    print(f"Saved {len(d['time'])} days to {OUT}")


if __name__ == "__main__":
    main()
