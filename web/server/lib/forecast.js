// Next-week forecast. Uses the trained LightGBM models through Python (src/forecast/predict_cli.py)
// when Python + lightgbm + models/ are available; otherwise falls back to the rider's own recent weeks.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { PROJECT_ROOT, config } from '../config.js';

const FREQ_LABEL = { monthly: 'Monthly', weekly: 'Weekly', every_28_days: 'Every 28 days', june_december: 'Twice a year (Jun & Dec)' };
const CLI = path.join(PROJECT_ROOT, 'src', 'forecast', 'predict_cli.py');
const MODELS = path.join(PROJECT_ROOT, 'models', 'forecast_p50.txt');

let pyCmd;
export function pythonStatus() {
  if (pyCmd !== undefined) return pyCmd;
  pyCmd = null;
  if (!fs.existsSync(CLI) || !fs.existsSync(MODELS)) return pyCmd;
  for (const cand of [config.python, 'python', 'py', 'python3'].filter(Boolean)) {
    const r = spawnSync(cand, ['-c', 'import lightgbm, pandas'], { timeout: 15000 });
    if (r.status === 0) { pyCmd = cand; break; }
  }
  return pyCmd;
}

const memo = new Map();
export function quantile(arr, q) {
  const a = [...arr].sort((x, y) => x - y); if (!a.length) return null;
  const pos = (a.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
  return a[lo] + (a[hi] - a[lo]) * (pos - lo);
}

// weeks: [{week_start, net}] complete weeks, oldest first
export async function forecastNextWeek(user, bills, entries, weeks) {
  if (!weeks.length) return { p20: null, p50: null, p80: null, low_4w: null, source: 'not enough history' };
  const key = `${user.id}:${entries.length}:${entries.at(-1)?.date}:${entries.at(-1)?.earned}`;
  if (memo.has(key)) return memo.get(key);
  let out = null;
  const py = weeks.length >= 8 ? pythonStatus() : null;
  if (py) {
    const payload = {
      profile: { work_days: user.work_days, planned_hours: user.planned_hours, vehicle: user.vehicle, living_costs: user.living_costs },
      bills: bills.map((b) => ({ bill: b.name, amount: b.amount, frequency: FREQ_LABEL[b.frequency] || 'Monthly', due_day: b.due_day })),
      log: entries.map((e) => ({ date: e.date, hours: e.hours, planned_hours: user.planned_hours, orders: e.orders, earned: e.earned, costs: e.costs })),
    };
    out = await new Promise((resolve) => {
      const p = spawn(py, [CLI], { cwd: PROJECT_ROOT });
      let so = '', timer = setTimeout(() => { p.kill(); resolve(null); }, 30000);
      p.stdout.on('data', (d) => (so += d));
      p.on('close', () => { clearTimeout(timer); try { resolve(JSON.parse(so.trim().split('\n').pop())); } catch { resolve(null); } });
      p.stdin.end(JSON.stringify(payload));
    });
    if (out && out.source === 'forecast model') out.source = 'LightGBM forecast model';
  }
  if (!out || out.p50 == null) {
    const hist = weeks.slice(-8).map((w) => w.net);
    out = { p20: quantile(hist, 0.2), p50: quantile(hist, 0.5), p80: quantile(hist, 0.8), low_4w: 4 * quantile(hist, 0.2),
      source: weeks.length >= 8 ? 'your recent weeks (start Python with lightgbm for the model)' : 'your recent weeks (the model needs 8 full weeks)' };
  }
  memo.set(key, out);
  return out;
}
