# Smart salary engine

Turns a rider's irregular weekly earnings into a steady, safe weekly salary.

## Each week, for each rider
1. **Essentials:** weekly living costs plus every bill converted to a weekly amount.
2. **Buffer target:** 3 weeks of essentials, scaled up when recent income is volatile.
3. **Safe salary:** essentials, plus 70% of the cautious forecast above essentials. The extra is released only as the buffer fills; for the first 4 weeks the salary is essentials only.
4. **Good week** (earned more than the salary): pay the salary. The extra goes to (a) an emergency cushion of 1.5 weeks of essentials, then (b) repaying any debt, then (c) filling the buffer to its target. Anything beyond the target is paid as a bonus.
5. **Lean week** (earned less): pay the salary, topped up from the buffer.
6. **Shortfall week:** even the buffer can't cover essentials, so the rider borrows the gap at 6% a month.

The **cautious forecast** is currently the 20th percentile of the last 8 weeks of net income. `run_rider(..., forecaster=fn)` accepts the real forecast model once it's built.

## Try it
```bash
python src/engine/salary_engine.py --rider R0001          # uses data/sample
python src/engine/salary_engine.py --data data/simulated --rider R0264
```

Settings (gamma, beta, emergency cushion, loan rate) are in `EngineConfig`.
