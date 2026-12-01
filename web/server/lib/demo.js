// Demo account "Ravi": built from the synthetic sample rider data in data/sample/ (all synthetic).
import fs from 'node:fs';
import path from 'node:path';
import { PROJECT_ROOT } from '../config.js';
import { db, billsOf } from '../db.js';
import { billStatus } from './money.js';
import { addDays } from './dates.js';

const SAMPLE = path.join(PROJECT_ROOT, 'data', 'sample');
const FREQ = { Monthly: 'monthly', Weekly: 'weekly', 'Every 28 days': 'every_28_days', 'Twice a year (Jun & Dec)': 'june_december' };
const DEMO_UNTIL = '2025-06-16';
const DEMO_JOINED = '2025-05-19', DEMO_SAVINGS = 2000;   // Ravi joins in May with ₹2,000 saved

const splitCsv = (line) => (line.match(/("([^"]|"")*"|[^,]*)(,|$)/g) || []).slice(0, -1).map((c) => c.replace(/,$/, '').replace(/^"|"$/g, '').replace(/""/g, '"'));
function csv(file) {
  const [head, ...rows] = fs.readFileSync(path.join(SAMPLE, file), 'utf8').trim().split(/\r?\n/);
  const h = splitCsv(head);
  return rows.map((r) => { const c = splitCsv(r); return Object.fromEntries(h.map((k, i) => [k, c[i]])); });
}
let data;
function load() {
  if (data) return data;
  const riders = csv('riders.csv'), bills = csv('bills.csv'), daily = csv('daily.csv');
  const rent = Object.fromEntries(bills.filter((b) => b.bill === 'Rent').map((b) => [b.rider_id, Number(b.amount)]));
  const pool = riders.filter((r) => r.rider_type === 'full_time' && Number(r.existing_debt) === 0);
  const r = (pool.length ? pool : riders).sort((a, b) => (rent[b.rider_id] || 0) - (rent[a.rider_id] || 0))[0];
  const days = daily.filter((d) => d.rider_id === r.rider_id).map((d) => {
    const food = Number(d.food_cost) || 0, fuel = Number(d.fuel_cost) || 0, rep = Number(d.repair_cost) || 0;
    const costs = Number(d.work_costs) || 0;
    return { date: d.date, hours: Number(d.hours) || 0, orders: Number(d.orders) || 0, earned: Number(d.gross) || 0,
      petrol: fuel, food, repairs: rep, other: Math.max(0, costs - fuel - food - rep), costs };
  });
  return (data = { rider: r, bills: bills.filter((b) => b.rider_id === r.rider_id), days });
}
export const demoRange = () => { const d = load().days; return { first: d[0]?.date, last: d.at(-1)?.date }; };

export function createDemoUser(language = 'en') {
  const { rider: r, bills, days } = load();
  db.prepare("DELETE FROM users WHERE is_demo = 1 AND created_at < datetime('now', '-2 day')").run();   // tidy old demos
  const info = db.prepare(`INSERT INTO users (name, email, language, zone, vehicle, platforms, work_days, planned_hours, living_costs,
    starting_savings, debt, cycle_day, start_date, is_demo, demo_rider, notify_email) VALUES (@name, NULL, @language, @zone, @vehicle, @platforms,
    @work_days, @planned_hours, @living_costs, @starting_savings, 0, 1, @start_date, 1, @demo_rider, 0)`).run({
    name: 'Ravi', language, zone: r.zone, vehicle: r.vehicle, platforms: JSON.stringify(r.platform.split(/;\s*|,\s*/)),
    work_days: Number(r.work_days_per_week), planned_hours: Number(r.planned_hours_per_day), living_costs: Number(r.weekly_essentials),
    starting_savings: DEMO_SAVINGS, start_date: DEMO_JOINED, demo_rider: r.rider_id });   // earlier days are imported history
  const uid = info.lastInsertRowid;
  const insB = db.prepare('INSERT INTO bills (user_id, name, amount, frequency, due_day) VALUES (?, ?, ?, ?, ?)');
  for (const b of bills) insB.run(uid, b.bill, Number(b.amount), FREQ[b.frequency] || b.frequency || 'monthly', Number(b.due_day));
  addDemoDays(uid, days.filter((d) => d.date < DEMO_UNTIL));
  markBillsPaid(uid, addDays(DEMO_UNTIL, -1));
  return uid;
}

const ins = () => db.prepare(`INSERT OR REPLACE INTO entries (user_id, date, hours, orders, earned, petrol, food, repairs, other, costs, source)
  VALUES (@user_id, @date, @hours, @orders, @earned, @petrol, @food, @repairs, @other, @costs, 'demo')`);
export function addDemoDays(uid, rows, scale = 1) {
  const st = ins();
  db.transaction(() => { for (const d of rows) st.run({ ...d, user_id: uid, earned: Math.round(d.earned * scale), hours: Math.round(d.hours * scale * 10) / 10,
    orders: Math.round(d.orders * scale), petrol: Math.round(d.petrol * scale), costs: Math.round(d.costs * scale), food: Math.round(d.food * scale),
    repairs: Math.round(d.repairs * scale), other: Math.round(d.other * scale) }); })();
}
// The demo rider pays each bill on its due date.
export function markBillsPaid(uid, today) {
  const st = db.prepare('UPDATE bills SET last_paid = ? WHERE id = ?');
  for (const b of billStatus(billsOf(uid), [], today, '2000-01-01')) {
    const ds = [b.due, addDays(b.due, -30)];
    const paidDue = b.due <= today ? b.due : null;
    if (paidDue) st.run(paidDue, b.id);
    else if (!b.last_paid) st.run(addDays(ds[1], 0) < today ? today : today, b.id);
  }
}
export function nextDemoDays(uid, lastDate, n) {
  return load().days.filter((d) => d.date > lastDate).slice(0, n);
}
