# Three-strategy simulation

Runs every rider through the year three ways and compares the results:

| Strategy | Behaviour |
|---|---|
| A. No tool | Spend what you earn; borrow when short of essentials |
| B. Save 20% | Save 20% of each week's net; draw on savings when short, then borrow |
| C. monsoon-wallet | Smart salary engine |

All strategies start with the rider's own savings, repay debt from surplus, and borrow from an informal lender at 6% a month when they can't cover essentials.

```bash
python src/generator/generate_riders.py --n 1000
python src/simulation/run_simulation.py
```

Results print to the screen and are saved to `data/results/` (`summary.txt`, `summary.csv`, and `engine_weekly.csv` with every rider's weekly engine output).

Results are shown for all riders, and separately for riders whose yearly income covers their essentials (the problem's target group: people who earn enough over a year but run short in lean weeks). The "after 8-week warm-up" rows leave out the first 8 weeks, when no strategy has savings built up yet.
