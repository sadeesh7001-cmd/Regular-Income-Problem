// Builds everything the app shows for one rider, from the database.
import { Users, entriesOf, billsOf, movesOf, json, db } from '../db.js';
import * as M from './money.js';
import { forecastNextWeek } from './forecast.js';
import { weatherRange } from './weather.js';
import { holiday, dayEvents } from './calendar.js';
import { addDays, todayIST, monthKey, range } from './dates.js';

export function userToday(user, entries) {
  const last = entries.at(-1)?.date;
  if (user.is_demo && last) return last;                      // the demo lives in 2025
  const real = todayIST();
  return last && last > real ? last : real;
}

export function publicUser(u) {
  if (!u) return null;
  const { password_hash, google_tokens, ...rest } = u;
  return { ...rest, platforms: json(u.platforms, []), has_password: !!password_hash, google_connected: !!u.google_id,
    calendar_connected: !!json(google_tokens, {})?.scope?.includes('calendar') };
}

export async function buildCore(uid) {
  const user = Users.get(uid);
  const entries = M.prep(entriesOf(uid)), bills = billsOf(uid), moves = movesOf(uid);
  const today = userToday(user, entries);
  const need = M.weeklyNeed(user, bills);
  const series = M.dailySeries(user, entries);
  const weeks = M.completeWeeks(series);
  const outlook = M.monthOutlook(user, series, need, today);
  const plan0 = M.leanPlan(outlook, need, 0, today);
  const ledger = M.runLedger(user, series.filter((x) => x.date >= user.start_date), need, moves, plan0.target);   // the reserve starts on the day the rider joined
  const plan = M.leanPlan(outlook, need, ledger.reserve, today);
  return { user, entries, bills, moves, today, need, series, weeks, outlook, plan, ledger };
}

export async function buildDashboard(uid) {
  const c = await buildCore(uid);
  const { user, entries, bills, moves, today, need, series, weeks, plan, ledger } = c;
  const fc = await forecastNextWeek(user, bills, entries, weeks);
  const wx = await weatherRange(user.zone, addDays(today, -1), addDays(today, 14));
  const days = series.length ? M.predictDays(series, addDays(today, 1), 7, wx.byDate, fc.p50) : [];
  const todayEntry = entries.find((e) => e.date === today);
  const usual = series.length ? M.usualByWeekday(series, addDays(today, -1)) : [];
  const curMonth = ledger.months.find((m) => m.month === monthKey(today));
  const advice = M.adviceFor(todayEntry ? todayEntry.net : null, usual[(new Date(today).getUTCDay() + 6) % 7]?.median || 0, need, plan, curMonth?.saved || 0, today);
  const stab = M.stability(ledger.months, bills, user.start_date, today);
  const billS = M.billStatus(bills, moves, today, user.start_date);
  const hours = series.length ? M.hoursPlan(series, plan, need, today) : null;
  const later = range(addDays(today, 8), addDays(today, 75)).map((d) => ({ date: d, h: holiday(d) })).filter((x) => x.h)
    .map((x) => ({ date: x.date, ...x.h, events: dayEvents(x.date) })).slice(0, 5);
  const lastWeek = weeks.at(-1) || null;
  const curWeekStart = addDays(today, -((new Date(today).getUTCDay() + 6) % 7));
  const thisWeek = series.filter((s) => s.date >= curWeekStart).reduce((a, s) => a + s.net, 0);
  return {
    user: publicUser(user), today, need, forecast: fc, weather: { source: wx.source, error: wx.error, today: wx.byDate[today] || null },
    reserve: { balance: ledger.reserve, borrowed: ledger.borrowed, target: plan.target, lean_need: plan.lean_need, cushion: plan.cushion,
      readiness: plan.readiness, deadline: plan.deadline },
    plan, advice, today_entry: todayEntry || null, stability: stab, bills: billS, hours,
    weeks: weeks.slice(-10), last_week: lastWeek, this_week: Math.round(thisWeek), next_days: days, later_events: later,
    month: curMonth || null, logged_days: entries.length,
  };
}

export async function buildCalendar(uid, month) {
  const c = await buildCore(uid);
  const { user, entries, today, series, ledger, need } = c;
  const start = `${month}-01`, end = addDays(`${month}-01`, 40).slice(0, 8) + '01';
  const last = addDays(end, -1);
  const fc = await forecastNextWeek(user, c.bills, entries, c.weeks);
  const wx = await weatherRange(user.zone, start, last);
  const byDay = Object.fromEntries(ledger.days.map((d) => [d.date, d]));
  const pred = series.length && last > today ? Object.fromEntries(M.predictDays(series, addDays(today, 1), Math.min(60, Math.max(1, (new Date(last) - new Date(today)) / 86400000)), wx.byDate, fc.p50).map((p) => [p.date, p])) : {};
  const days = range(start, last).map((d) => ({ date: d, actual: byDay[d] || null, logged: !!entries.find((e) => e.date === d),
    predicted: d > today ? pred[d] || null : null, weather: wx.byDate[d] || null, holiday: holiday(d), events: dayEvents(d, wx.byDate[d]) }));
  return { month, today, days, need_daily: Math.round(need.total / 7), weather_source: wx.source, weather_error: wx.error,
    outlook: c.outlook.months.find((m) => m.month === month) || null, ledger_month: ledger.months.find((m) => m.month === month) || null };
}
export { db };
