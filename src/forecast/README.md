# Income forecaster

LightGBM quantile models that predict a rider's coming income as a range:
- **Next week:** cautious low (20th percentile), likely (median) and high (80th percentile)
- **Next 4 weeks:** a cautious total, so the engine can save ahead of a slow period

Inputs are only things known before the week starts: the rider's recent income and volatility, their planned hours corrected by their real follow-through, and the city calendar (festivals, match nights, payday, long weekends, month) with a deliberately noisy rain forecast.

## Run
```bash
python src/generator/generate_riders.py --n 1000
python src/forecast/forecaster.py
python src/simulation/run_simulation.py      # adds "D. monsoon-wallet + forecast"
```
The model is trained on half the riders and tested on the other half, which it never sees.

## Results (seed 42, 1,000 synthetic riders)
| Cautious next-week estimate | Pinball loss (lower is better) | Weeks income fell below it (ideal 20%) |
|---|---|---|
| **LightGBM model** | **382** | **21.4%** |
| Low end of last 8 weeks (engine fallback) | 460 | 27.9% |
| Same as last week | 728 | 51.2% |

- Likely value: the model's mean error is ₹986, against ₹1,156 for the 8-week average.
- 4-week cautious total: the model's loss is 886, against 1,160 for the simple rule.
- Range check: income fell inside the low–high range in 55.9% of weeks (ideal 60%).

## What the forecast changes in the engine
With the default buffer (3 weeks of essentials, scaled by volatility), the forecast barely changes shortfalls: the buffer is already big enough for most slow periods. The forecast matters when the buffer is lean:

| Buffer size (beta) | Shortfall weeks after warm-up, no forecast | With forecast | Riders stable after warm-up, no forecast → with forecast |
|---|---|---|---|
| 3 weeks | 0.21 | 0.21 | 88% → 88% |
| 1 week | 1.11 | 0.71 | 55% → 68% |
| 0.5 weeks | 1.67 | 0.72 | 40% → 67% |

**Takeaway:** the forecast acts as insurance for riders who can't build a large buffer: it spots slow periods coming and saves ahead of them. It also powers the rider-facing income range and lean-week alerts.

All rider data is synthetic; the results come from the simulation, not from real riders.
