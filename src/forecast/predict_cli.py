"""
Command-line bridge used by the web server: next-week LightGBM forecast for one rider.

    echo '{"profile": {...}, "bills": [...], "log": [...]}' | python src/forecast/predict_cli.py

Prints JSON: {"p20": .., "p50": .., "p80": .., "low_4w": .., "source": ".."}.
Uses the trained models in models/ when the rider has 8+ full weeks, otherwise his own recent weeks.
"""
import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "app"))
import logic as L  # noqa: E402

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")


def main() -> None:
    user = json.loads(sys.stdin.read())
    user.setdefault("bills", [])
    w = L.weekly(user)
    out = L.forecast_next(user, w)
    clean = {k: (None if isinstance(v, float) and math.isnan(v) else (float(v) if isinstance(v, (int, float)) and v is not None else v))
             for k, v in out.items()}
    print(json.dumps(clean))


if __name__ == "__main__":
    main()
