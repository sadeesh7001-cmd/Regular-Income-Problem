// Seasonal pattern of gig earnings by month (1.0 = average day), learned from the rider data.
// Uses data/simulated/daily.csv (1,000 riders) if it exists, otherwise the 10-rider sample.
import fs from 'node:fs';
import path from 'node:path';
import { PROJECT_ROOT } from '../config.js';

let cache = null;
export function seasonIndex() {
  if (cache) return cache;
  const files = ['data/simulated/daily.csv', 'data/sample/daily.csv'].map((f) => path.join(PROJECT_ROOT, f));
  const file = files.find((f) => fs.existsSync(f));
  const flat = { index: Array(12).fill(1), source: 'flat (no rider data found)', riders: 0 };
  if (!file) return (cache = flat);
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  const head = lines[0].split(','), iR = head.indexOf('rider_id'), iD = head.indexOf('date'), iN = head.indexOf('net');
  const sum = new Map();                                      // rider -> [12 sums], [12 day counts]
  for (let k = 1; k < lines.length; k++) {
    const c = lines[k].split(',');
    if (c.length < head.length) continue;
    const m = Number(c[iD].slice(5, 7)) - 1;
    if (!sum.has(c[iR])) sum.set(c[iR], [Array(12).fill(0), Array(12).fill(0)]);
    const s = sum.get(c[iR]); s[0][m] += Number(c[iN]) || 0; s[1][m] += 1;
  }
  const idx = Array(12).fill(0); let n = 0;
  for (const [, [tot, days]] of sum) {
    const perDay = tot.map((t, m) => (days[m] ? t / days[m] : 0));
    const mean = perDay.reduce((a, b) => a + b, 0) / 12;
    if (mean <= 0) continue;
    perDay.forEach((v, m) => { idx[m] += v / mean; }); n++;
  }
  return (cache = n ? { index: idx.map((v) => Math.round((v / n) * 1000) / 1000), source: path.relative(PROJECT_ROOT, file), riders: n } : flat);
}
