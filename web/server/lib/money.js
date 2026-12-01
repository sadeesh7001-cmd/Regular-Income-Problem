// monsoon-wallet core: weekly need, reserve ledger, lean-month plan, stability score, daily predictions, advice.
//
// Money model (virtual envelopes, the rider keeps his own money):
//   daily need D   = (bills set aside per week + food & household per week) / 7
//   each day       : net = earned - work costs. If net >= D the surplus first repays any loan, then fills the
//                    reserve up to its target, and anything left is free to spend. If net < D the gap comes
//                    out of the reserve; if the reserve is empty the rider has to borrow (an unstable day).
//   reserve target = the money needed to get through the predicted lean months of the next 12 months
//                    (largest cumulative shortfall of slow-case monthly income against monthly need).
//   stable month   = no borrowing, every bill due in the month paid, and the reserve never runs empty.
import { addDays, diffDays, weekday, monthKey, daysInMonth, addMonths, monthStart, monthEnd, range, parse } from './dates.js';
import { dayEvents, factorOf, holiday } from './calendar.js';
import { seasonIndex } from './season.js';
import { quantile } from './forecast.js';

export const PER_WEEK = { monthly: 12 / 52, weekly: 1, every_28_days: 7 / 28, june_december: 2 / 52 };
export const FREQS = { monthly: 'Monthly', weekly: 'Weekly', every_28_days: 'Every 28 days', june_december: 'Twice a year (Jun & Dec)' };
const r0 = (v) => Math.round(v);

export function weeklyNeed(user, bills) {
  const billsWk = bills.reduce((s, b) => s + b.amount * (PER_WEEK[b.frequency] ?? PER_WEEK.monthly), 0);
  return { billsWk: r0(billsWk), personal: r0(user.living_costs), total: r0(billsWk + user.living_costs) };
}

export function prep(entries) {
  return entries.map((e) => ({ ...e, net: e.earned - e.costs }));
}

// Calendar days from the start date to the last logged day. Unlogged days count as days off (₹0).
export function dailySeries(user, entries) {
  if (!entries.length) return [];
  const by = Object.fromEntries(entries.map((e) => [e.date, e]));
  const first = [user.start_date, entries[0].date].sort()[0];
  return range(first, entries.at(-1).date).map((d) => ({ date: d, net: by[d]?.net ?? 0, hours: by[d]?.hours ?? 0, logged: !!by[d], entry: by[d] || null }));
}

export function completeWeeks(series) {
  const map = new Map();
  for (const s of series) {
    const ws = addDays(s.date, -weekday(s.date));
    if (!map.has(ws)) map.set(ws, { week_start: ws, net: 0, hours: 0, days: 0 });
    const w = map.get(ws); w.net += s.net; w.hours += s.hours; w.days += 1;
  }
  return [...map.values()].filter((w) => w.days === 7);
}

// Usual earnings for each weekday over the last `weeks` weeks (worked days only).
export function usualByWeekday(series, asOf, weeks = 8) {
  const from = addDays(asOf, -7 * weeks);
  const out = [];
  for (let k = 0; k < 7; k++) {
    const days = series.filter((s) => s.date > from && s.date <= asOf && weekday(s.date) === k);
    const worked = days.filter((s) => s.net > 0).map((s) => s.net);
    out.push({ share: days.length ? worked.length / days.length : 0, median: quantile(worked, 0.5) || 0,
      lo: Math.round((quantile(worked, 0.25) || 0) / 10) * 10, hi: Math.round((quantile(worked, 0.75) || 0) / 10) * 10 });
  }
  return out;
}

// Expected earnings for each of the next n days: usual weekday amount x event effects (weather, festivals,
// match nights, payday, month-end), scaled so the coming week matches the weekly forecast.
export function predictDays(series, start, n, weather = {}, p50 = null) {
  const usual = usualByWeekday(series, addDays(start, -1));
  const rows = range(start, addDays(start, Math.max(n, 7) - 1)).map((d) => {
    const u = usual[weekday(d)], ev = dayEvents(d, weather[d]);
    const off = u.share < 0.35, f = factorOf(ev);
    return { date: d, off, raw: off ? 0 : u.median * f, usual: u.median, lo: u.lo, hi: u.hi, events: ev,
      effect_pct: Math.round((f - 1) * 100), weather: weather[d] || null };
  });
  const wk = rows.slice(0, 7).reduce((s, r) => s + r.raw, 0);
  const scale = p50 && wk > 0 ? Math.min(1.4, Math.max(0.6, p50 / wk)) : 1;
  return rows.slice(0, n).map((r) => ({ ...r, expected: Math.round((r.raw * scale) / 10) * 10 }));
}

// ---------------- bills: next due date, amount collected so far, top-ups from the reserve
function dueDates(bill, around) {
  const [y, m] = around.split('-').map(Number), out = [];
  const md = (yy, mm) => { const t = new Date(Date.UTC(yy, mm - 1, 1)); const Y = t.getUTCFullYear(), M = t.getUTCMonth() + 1;
    return `${Y}-${String(M).padStart(2, '0')}-${String(Math.min(bill.due_day, daysInMonth(Y, M))).padStart(2, '0')}`; };
  if (bill.frequency === 'monthly') for (let k = -2; k <= 2; k++) out.push(md(y, m + k));
  else if (bill.frequency === 'june_december') for (const yy of [y - 1, y, y + 1]) out.push(md(yy, 6), md(yy, 12));
  else {
    const step = bill.frequency === 'weekly' ? 7 : 28;
    const anchor = md(2025, 1);
    const k = Math.floor(diffDays(anchor, around) / step);
    for (let j = k - 2; j <= k + 2; j++) out.push(addDays(anchor, j * step));
  }
  return out.sort();
}
export function billStatus(bills, moves, today, startDate) {
  return bills.map((b) => {
    const ds = dueDates(b, today);
    const prevDue = ds.filter((d) => d <= today).at(-1);
    const prevPrev = prevDue ? ds.filter((d) => d < prevDue).at(-1) : null;
    const paidPrev = !!(b.last_paid && prevDue && b.last_paid >= addDays(prevDue, -12));
    const unpaidDue = !!prevDue && !paidPrev && prevDue >= startDate && diffDays(prevDue, today) <= 20;
    const due = unpaidDue ? prevDue : ds.find((d) => d > today);
    const periodStart = unpaidDue ? (prevPrev || addDays(prevDue, -30)) : (prevDue || addDays(due, -30));
    const since = b.last_paid && b.last_paid > periodStart ? b.last_paid : periodStart;
    const len = Math.max(1, diffDays(periodStart, due));
    const topups = moves.filter((mv) => mv.bill_id === b.id && mv.kind === 'bill_topup' && mv.date >= since).reduce((s, mv) => s - mv.amount, 0);
    const accrued = b.amount * Math.min(1, Math.max(0, diffDays(periodStart, today)) / len) - (b.last_paid && b.last_paid > periodStart ? b.amount * diffDays(periodStart, b.last_paid) / len : 0);
    const collected = Math.max(0, Math.min(b.amount, Math.round(accrued + topups)));
    return { ...b, due, days_left: diffDays(today, due), overdue: unpaidDue && due < today, collected, topups: Math.round(topups),
      per_week: Math.round(b.amount * (PER_WEEK[b.frequency] ?? PER_WEEK.monthly)), label: FREQS[b.frequency] || 'Monthly' };
  });
}

// ---------------- monthly forecast for the next 12 months
export function monthOutlook(user, series, need, today, months = 12) {
  const S = seasonIndex().index;
  const last = series.length ? series.at(-1).date : today;
  const window = series.filter((s) => s.date > addDays(last, -56));
  const base = window.length ? window.reduce((a, s) => a + s.net / S[Number(s.date.slice(5, 7)) - 1], 0) / window.length : 0;
  const wk = completeWeeks(series).slice(-12).map((w) => w.net);
  const mean = wk.length ? wk.reduce((a, b) => a + b, 0) / wk.length : 0;
  const cvW = wk.length > 2 && mean > 0 ? Math.sqrt(wk.reduce((a, b) => a + (b - mean) ** 2, 0) / (wk.length - 1)) / mean : 0.25;
  const cvM = Math.max(0.07, cvW / Math.sqrt(4.35) + 0.04);         // monthly spread + seasonal uncertainty
  const out = [];
  for (let k = 0; k < months; k++) {
    const ms = addMonths(monthStart(today), k), [y, m] = ms.split('-').map(Number), dim = daysInMonth(y, m);
    const needM = need.total / 7 * dim;
    let actual = 0, futureDays = dim;
    if (k === 0) {
      actual = series.filter((s) => monthKey(s.date) === monthKey(ms)).reduce((a, s) => a + s.net, 0);
      futureDays = diffDays(last >= ms ? last : addDays(ms, -1), monthEnd(ms));
    }
    const p50Future = base * S[m - 1] * Math.max(0, futureDays);
    const slowFuture = p50Future * (1 - 0.84 * cvM * (k === 0 ? Math.sqrt(futureDays / dim) : 1));
    const p50 = actual + p50Future, slow = actual + slowFuture;
    out.push({ month: ms.slice(0, 7), y, m, days: dim, need: r0(needM), actual: r0(actual), future_days: futureDays,
      p50: r0(p50), slow: r0(slow), p80: r0(actual + p50Future * (1 + 0.84 * cvM)), gap: r0(Math.max(0, needM - slow)), surplus: r0(Math.max(0, slow - needM)) });
  }
  return { months: out, base_per_day: r0(base), cv_month: Math.round(cvM * 100) / 100, season: seasonIndex() };
}

// ---------------- lean-month plan: reserve target and how much to harvest in each good month
export function leanPlan(outlook, need, reserveNow, today) {
  const ms = outlook.months.map((o) => ({ ...o, lean: o.gap > 0.02 * o.need }));
  // Money still to come vs money still needed, month by month (this month: only the remaining days).
  let cum = 0, minCum = 0, minAt = -1;
  ms.forEach((o, k) => {
    const needLeft = k === 0 ? need.total / 7 * o.future_days : o.need;
    const slowLeft = k === 0 ? o.slow - o.actual : o.slow;
    o.balance = r0(slowLeft - needLeft);
    cum += o.balance;
    if (cum < minCum) { minCum = cum; minAt = k; }
  });
  const leanNeed = r0(Math.max(0, -minCum));
  const cushion = r0(need.total);                       // plus one week's need as an emergency cushion
  const target = leanNeed + cushion;
  const leanMonths = ms.filter((o) => o.lean);
  const firstLeanIdx = ms.findIndex((o) => o.lean);
  const shortfall = Math.max(0, target - reserveNow);
  void leanNeed;
  // Harvest from the good months that come before the worst point, in proportion to their surplus.
  const donors = ms.slice(0, minAt >= 0 ? minAt + 1 : 0).map((o, k) => ({ k, s: Math.max(0, o.balance) })).filter((d) => d.s > 0);
  const pool = donors.reduce((a, d) => a + d.s, 0);
  ms.forEach((o) => { o.harvest = 0; o.release = o.balance < 0 ? -o.balance : 0; });
  for (const d of donors) ms[d.k].harvest = r0(Math.min(d.s, pool ? shortfall * d.s / pool : 0));
  const planned = ms.reduce((a, o) => a + o.harvest, 0);
  const uncovered = r0(Math.max(0, shortfall - planned));
  const deadline = firstLeanIdx > 0 ? addDays(`${ms[firstLeanIdx].month}-01`, -1) : (firstLeanIdx === 0 ? today : null);
  const yearP50 = ms.reduce((a, o) => a + o.p50, 0), yearNeed = ms.reduce((a, o) => a + o.need, 0);
  return { months: ms, target, lean_need: leanNeed, cushion, reserve: r0(reserveNow), readiness: target ? Math.min(1, reserveNow / target) : 1, shortfall: r0(shortfall),
    uncovered, deadline, lean_months: leanMonths.map((o) => o.month), lean_gap: r0(leanMonths.reduce((a, o) => a + o.gap, 0)),
    year_p50: r0(yearP50), year_need: r0(yearNeed), year_surplus: r0(yearP50 - yearNeed), worst_month: minAt >= 0 ? ms[minAt].month : null };
}

// ---------------- reserve ledger and stability
export function runLedger(user, series, need, moves, target) {
  const D = need.total / 7;
  let reserve = user.starting_savings, borrowed = user.debt, free = 0;
  const mv = {};
  for (const m of moves) (mv[m.date] ||= []).push(m);
  const days = [], months = new Map();
  for (const s of series) {
    const mk = monthKey(s.date);
    if (!months.has(mk)) months.set(mk, { month: mk, earned: 0, need: 0, saved: 0, released: 0, borrowed: 0, free: 0, repaid: 0, min_reserve: Infinity, days: 0 });
    const M = months.get(mk);
    let saved = 0, released = 0, newBorrow = 0, repaid = 0, extra = 0;
    if (s.net >= D) {
      let sur = s.net - D;
      repaid = Math.min(sur, borrowed); borrowed -= repaid; sur -= repaid;
      saved = Math.min(sur, Math.max(0, target - reserve)); reserve += saved; sur -= saved;
      extra = sur; free += extra;
    } else {
      const gap = D - s.net;
      released = Math.min(gap, reserve); reserve -= released;
      newBorrow = gap - released; borrowed += newBorrow;
    }
    for (const m of mv[s.date] || []) {           // bill top-ups and shortfalls taken from the reserve
      if (m.kind === 'bill_topup' || m.kind === 'bill_shortfall' || m.kind === 'manual') {
        const take = Math.min(reserve, -m.amount); reserve -= take; if (-m.amount > take) { borrowed += -m.amount - take; newBorrow += -m.amount - take; }
      }
    }
    Object.assign(M, { earned: M.earned + s.net, need: M.need + D, saved: M.saved + saved, released: M.released + released,
      borrowed: M.borrowed + newBorrow, free: M.free + extra, repaid: M.repaid + repaid, min_reserve: Math.min(M.min_reserve, reserve), days: M.days + 1, end_reserve: reserve });
    days.push({ date: s.date, net: s.net, saved: r0(saved), released: r0(released), borrowed: r0(newBorrow), extra: r0(extra), reserve: r0(reserve) });
  }
  return { reserve: r0(reserve), borrowed: r0(borrowed), free: r0(free), days, months: [...months.values()].map((m) => ({
    ...m, earned: r0(m.earned), need: r0(m.need), saved: r0(m.saved), released: r0(m.released), borrowed: r0(m.borrowed),
    free: r0(m.free), repaid: r0(m.repaid), min_reserve: r0(m.min_reserve), end_reserve: r0(m.end_reserve) })) };
}

export function stability(ledgerMonths, bills, joined, today) {
  const rows = ledgerMonths.slice(-12).map((m) => {
    const complete = monthEnd(`${m.month}-01`) <= (today);
    const checks = {
      no_borrowing: m.borrowed === 0,
      reserve_ok: m.min_reserve > 0 || m.released === 0,
      bills_paid: m.borrowed === 0,             // bills are funded from the daily need; a shortfall means borrowing
    };
    return { month: m.month, complete, before_joining: `${m.month}-31` < joined, stable: checks.no_borrowing && checks.reserve_ok && checks.bills_paid, checks,
      earned: m.earned, need: m.need, borrowed: m.borrowed, released: m.released, saved: m.saved };
  });
  const done = rows.filter((r) => r.complete);
  return { months: rows, stable: done.filter((r) => r.stable).length, total: done.length,
    since_joining: { stable: done.filter((r) => !r.before_joining && r.stable).length, total: done.filter((r) => !r.before_joining).length },
    definition: 'A month is stable when every bill and daily need is covered without borrowing, and the reserve never runs empty.' };
}

// ---------------- advice for one day
export function adviceFor(net, usual, need, plan, monthSaved, date) {
  const D = need.total / 7;
  const thisMonth = plan.months[0];
  const harvestLeft = Math.max(0, (thisMonth?.harvest || 0) - monthSaved);
  if (net == null) return { kind: 'none', icon: '📝', title: 'Log today to get today\'s advice', body: '' };
  if (net < D) {
    const gap = D - net;
    return plan.reserve >= gap
      ? { kind: 'slow', icon: '🛟', title: `Slow day: use ₹${fmt(gap)} from your reserve`, body: `You kept ₹${fmt(net)}; a day needs about ₹${fmt(D)}. This is what the reserve is for, so there's no need to borrow.`, amount: r0(gap) }
      : { kind: 'short', icon: '⚠️', title: `Short by ₹${fmt(gap - plan.reserve)} today`, body: `Your reserve can't cover the whole gap. Pay rent and EMI first, delay flexible spending, and avoid loan apps.`, amount: r0(gap) };
  }
  const surplus = net - D;
  if (plan.target > plan.reserve) {
    const save = r0(Math.min(surplus, Math.max(harvestLeft, plan.target - plan.reserve > 0 ? surplus * (net > usual ? 1 : 0.5) : 0)));
    if (save > 0) return { kind: 'save', icon: '💰', title: net > usual ? `Great day! Save ₹${fmt(save)} today` : `Save ₹${fmt(save)} for the lean months`,
      body: `You kept ₹${fmt(net)}${usual ? `; your usual ${WD_FULL[weekday(date)]} is ₹${fmt(usual)}` : ''}. It goes to your reserve for ${plan.lean_months.length ? leanList(plan.lean_months) : 'slow months'}.`, amount: save };
  }
  return { kind: 'free', icon: '🎉', title: `Reserve is ready. ₹${fmt(surplus)} is yours to spend`, body: `Your daily need of ₹${fmt(D)} is covered and the lean-month reserve is full.`, amount: r0(surplus) };
}
const WD_FULL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const fmt = (v) => Math.round(v).toLocaleString('en-IN');
export const monthName = (mk) => MON[Number(mk.slice(5, 7)) - 1];
const leanList = (ms) => ms.slice(0, 3).map(monthName).join(', ');

// ---------------- extra hours: catch up this month, or fill the reserve faster before the lean months
export function hoursPlan(series, plan, need, today) {
  const recent = series.filter((s) => s.date > addDays(today, -56) && s.hours > 0);
  const hrs = recent.reduce((a, s) => a + s.hours, 0);
  const rate = hrs ? recent.reduce((a, s) => a + s.net, 0) / hrs : 0;
  if (!rate) return null;
  const cur = plan.months[0];
  const usual = usualByWeekday(series, today);
  const daysLeft = range(addDays(today, 1), monthEnd(today)).filter((d) => usual[weekday(d)].share >= 0.35).length;
  const roundUp = (h) => Math.max(0.5, Math.ceil(h * 2) / 2);
  if (cur && cur.lean && plan.reserve < cur.gap && daysLeft) {            // this month is short and the reserve can't cover it
    const short = cur.gap - plan.reserve, extra = short / rate / daysLeft;
    return { mode: 'catch_up', short: r0(short), extra: roundUp(extra), days: daysLeft, rate: r0(rate), too_much: extra > 3, by: monthEnd(today) };
  }
  if (plan.uncovered > 0 || (plan.shortfall > 0 && plan.deadline)) {     // reserve not ready before the lean months
    const goodDays = plan.deadline ? range(addDays(today, 1), plan.deadline).filter((d) => usual[weekday(d)].share >= 0.35).length : 0;
    const gap = plan.uncovered > 0 ? plan.uncovered : 0;
    if (gap > 0 && goodDays) {
      const extra = gap / rate / goodDays;
      return { mode: 'fill_reserve', short: r0(gap), extra: roundUp(extra), days: goodDays, rate: r0(rate), too_much: extra > 3, by: plan.deadline };
    }
    if (plan.shortfall > 0 && goodDays) {
      const weekendRate = r0(rate * 1.2);
      const daysSaved = Math.round((goodDays * 1.0 * weekendRate) / Math.max(1, plan.shortfall / Math.max(1, goodDays)) / 6);
      return { mode: 'faster', extra: 1, rate: weekendRate, days_saved: Math.max(1, Math.min(daysSaved, goodDays)), by: plan.deadline };
    }
  }
  return null;
}

export const hourText = (h) => { const w = Math.floor(h), half = h - w >= 0.5; return (w ? String(w) : '') + (half ? '½' : '') || '½'; };
export { holiday, parse };
