import { Router } from 'express';
import { db, entriesOf, billsOf, Users } from '../db.js';
import { requireAuth, googleToken } from '../auth.js';
import { buildDashboard, buildCalendar, buildCore, userToday } from '../lib/dashboard.js';
import * as M from '../lib/money.js';
import * as P from '../lib/parse.js';
import { addDemoDays, nextDemoDays, markBillsPaid, demoRange } from '../lib/demo.js';
import { icsCalendar, loadGoogleHolidays } from '../lib/calendar.js';
import { generate } from '../lib/notify.js';
import { sendMail, mailMode } from '../lib/mailer.js';
import { pythonStatus } from '../lib/forecast.js';
import { seasonIndex } from '../lib/season.js';
import { weatherRange } from '../lib/weather.js';
import { addDays, monthKey } from '../lib/dates.js';
import { config, googleEnabled } from '../config.js';

const r = Router();
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);
const after = (uid) => generate(uid).catch((e) => console.warn('notify:', e.message));

r.get('/status', (req, res) => res.json({ google: googleEnabled(), python_model: !!pythonStatus(), mail: mailMode(), offline: config.offline,
  season: { source: seasonIndex().source, riders: seasonIndex().riders } }));

r.use(requireAuth);
r.get('/dashboard', wrap(async (req, res) => res.json(await buildDashboard(req.user.id))));
r.get('/calendar', wrap(async (req, res) => {
  const month = /^\d{4}-\d{2}$/.test(req.query.month || '') ? req.query.month : monthKey(userToday(req.user, entriesOf(req.user.id)));
  res.json(await buildCalendar(req.user.id, month));
}));
r.get('/weather', wrap(async (req, res) => {
  const today = userToday(req.user, entriesOf(req.user.id));
  res.json(await weatherRange(req.user.zone, today, addDays(today, 13)));
}));

// ---- entries
const num = (v) => Math.max(0, Math.round(Number(v) || 0));
r.get('/entries', (req, res) => res.json(M.prep(entriesOf(req.user.id)).reverse()));
r.post('/entries', wrap(async (req, res) => {
  const b = req.body || {};
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.date || '')) return res.status(400).json({ error: 'Pick a valid date.' });
  if (Number(b.earned) > 100000) return res.status(400).json({ error: 'That amount looks too large for one day.' });
  const e = { user_id: req.user.id, date: b.date, hours: Math.min(24, Math.max(0, Number(b.hours) || 0)), orders: num(b.orders), earned: num(b.earned),
    petrol: num(b.petrol), food: num(b.food), repairs: num(b.repairs), other: num(b.other), source: ['manual', 'voice', 'sms'].includes(b.source) ? b.source : 'manual', note: b.note ? String(b.note).slice(0, 200) : null };
  e.costs = e.petrol + e.food + e.repairs + e.other;
  db.prepare(`INSERT INTO entries (user_id, date, hours, orders, earned, petrol, food, repairs, other, costs, source, note)
    VALUES (@user_id, @date, @hours, @orders, @earned, @petrol, @food, @repairs, @other, @costs, @source, @note)
    ON CONFLICT(user_id, date) DO UPDATE SET hours=@hours, orders=@orders, earned=@earned, petrol=@petrol, food=@food, repairs=@repairs, other=@other, costs=@costs, source=@source, note=@note`).run(e);
  if (b.date < req.user.start_date) Users.update(req.user.id, { start_date: b.date });
  const d = await buildDashboard(req.user.id);
  const day = d.plan && M.adviceFor(e.earned - e.costs, 0, d.need, d.plan, d.month?.saved || 0, e.date);
  after(req.user.id);
  res.json({ ok: true, advice: day, reserve: d.reserve });
}));
r.delete('/entries/:date', (req, res) => { db.prepare('DELETE FROM entries WHERE user_id = ? AND date = ?').run(req.user.id, req.params.date); res.json({ ok: true }); });

// ---- bills
const FREQ = Object.keys(M.FREQS);
r.get('/bills', wrap(async (req, res) => { const c = await buildCore(req.user.id); res.json({ bills: M.billStatus(c.bills, c.moves, c.today, req.user.start_date), reserve: c.ledger.reserve, today: c.today }); }));
r.post('/bills', (req, res) => {
  const b = req.body || {};
  if (!String(b.name || '').trim() || !(Number(b.amount) > 0)) return res.status(400).json({ error: 'A bill needs a name and an amount.' });
  const info = db.prepare('INSERT INTO bills (user_id, name, amount, frequency, due_day) VALUES (?, ?, ?, ?, ?)')
    .run(req.user.id, String(b.name).trim().slice(0, 40), Number(b.amount), FREQ.includes(b.frequency) ? b.frequency : 'monthly', Math.min(31, Math.max(1, Number(b.due_day) || 1)));
  res.json({ id: info.lastInsertRowid });
});
r.put('/bills/:id', (req, res) => {
  const b = req.body || {};
  db.prepare('UPDATE bills SET name = COALESCE(?, name), amount = COALESCE(?, amount), frequency = COALESCE(?, frequency), due_day = COALESCE(?, due_day) WHERE id = ? AND user_id = ?')
    .run(b.name ?? null, b.amount != null ? Number(b.amount) : null, FREQ.includes(b.frequency) ? b.frequency : null, b.due_day != null ? Number(b.due_day) : null, req.params.id, req.user.id);
  res.json({ ok: true });
});
r.delete('/bills/:id', (req, res) => { db.prepare('DELETE FROM bills WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id); res.json({ ok: true }); });
r.post('/bills/:id/pay', wrap(async (req, res) => {
  const c = await buildCore(req.user.id);
  const b = M.billStatus(c.bills, c.moves, c.today, req.user.start_date).find((x) => x.id === Number(req.params.id));
  if (!b) return res.status(404).json({ error: 'Bill not found.' });
  const short = Math.max(0, b.amount - b.collected);
  if (short > 0) db.prepare("INSERT INTO reserve_moves (user_id, date, amount, kind, bill_id, note) VALUES (?, ?, ?, 'bill_shortfall', ?, ?)").run(req.user.id, c.today, -short, b.id, `${b.name} paid`);
  db.prepare('UPDATE bills SET last_paid = ? WHERE id = ?').run(c.today, b.id);
  after(req.user.id);
  res.json({ ok: true, from_reserve: short });
}));
r.post('/bills/:id/topup', wrap(async (req, res) => {
  const c = await buildCore(req.user.id);
  const b = M.billStatus(c.bills, c.moves, c.today, req.user.start_date).find((x) => x.id === Number(req.params.id));
  if (!b) return res.status(404).json({ error: 'Bill not found.' });
  const need = Math.max(0, b.amount - b.collected), amt = Math.round(Number(req.body?.amount) || need);
  if (amt <= 0) return res.status(400).json({ error: 'This bill is already fully collected.' });
  if (amt > need) return res.status(400).json({ error: `This bill only needs ₹${M.fmt(need)} more.` });
  if (amt > c.ledger.reserve) return res.status(400).json({ error: `Your reserve has ₹${M.fmt(c.ledger.reserve)}.` });
  db.prepare("INSERT INTO reserve_moves (user_id, date, amount, kind, bill_id, note) VALUES (?, ?, ?, 'bill_topup', ?, ?)").run(req.user.id, c.today, -amt, b.id, `Top-up for ${b.name}`);
  res.json({ ok: true, reserve: c.ledger.reserve - amt });
}));
r.get('/reserve/moves', (req, res) => res.json(db.prepare('SELECT m.*, b.name AS bill FROM reserve_moves m LEFT JOIN bills b ON b.id = m.bill_id WHERE m.user_id = ? ORDER BY m.date DESC, m.id DESC').all(req.user.id)));

// ---- forecast & stability
r.get('/forecast', wrap(async (req, res) => {
  const d = await buildDashboard(req.user.id);
  const c = await buildCore(req.user.id);
  res.json({ today: d.today, forecast: d.forecast, need: d.need, plan: d.plan, outlook: { base_per_day: c.outlook.base_per_day, cv_month: c.outlook.cv_month, season: c.outlook.season },
    stability: d.stability, ledger_months: c.ledger.months.slice(-13),
    month_totals: Object.values(c.series.reduce((acc, s) => { const k = s.date.slice(0, 7); (acc[k] ||= { month: k, earned: 0, days: 0, worked: 0 }); acc[k].earned += s.net; acc[k].days++; if (s.net > 0) acc[k].worked++; return acc; }, {})).slice(-13), weeks: d.weeks, next_days: d.next_days, reserve: d.reserve, hours: d.hours });
}));

// ---- text understanding (regex)
r.post('/parse/voice', (req, res) => {
  const lang = ['en', 'kn', 'hi'].includes(req.body?.lang) ? req.body.lang : 'en';
  let s = req.body?.state && req.body.state.lang === lang ? req.body.state : P.newSession(lang, req.user.name.split(' ')[0]);
  if (req.body?.text) s = P.answer(s, String(req.body.text).slice(0, 500));
  res.json({ state: s, sample: s.expect ? P.SAMPLES[lang][s.expect] : null });
});
r.post('/parse/sentence', (req, res) => res.json(P.parseSentence(String(req.body?.text || ''))));
r.post('/parse/sms', (req, res) => res.json({ items: P.parseSms(String(req.body?.text || '').slice(0, 10000), req.body?.date) }));
r.get('/parse/sms-sample', (req, res) => res.json({ text: P.SMS_SAMPLE }));

// ---- notifications & email
r.get('/notifications', (req, res) => res.json(db.prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 60').all(req.user.id)));
r.post('/notifications/read', (req, res) => { db.prepare('UPDATE notifications SET read = 1 WHERE user_id = ?').run(req.user.id); res.json({ ok: true }); });
r.post('/notifications/refresh', wrap(async (req, res) => res.json({ created: (await generate(req.user.id)).length })));
r.post('/notifications/test-email', wrap(async (req, res) => {
  const to = String(req.body?.to || req.user.email || '').trim();
  if (!P.RX.email.test(to)) return res.status(400).json({ error: 'Enter an email address to send the test to.' });
  const d = await buildDashboard(req.user.id);
  const lean = d.plan.lean_months.map(M.monthName).join(', ') || 'none in the next 12 months';
  const out = await sendMail(to, `Your monsoon-wallet summary`, `<p>Hi ${req.user.name.split(' ')[0]},</p>
    <p><b>Reserve:</b> ₹${M.fmt(d.reserve.balance)} of ₹${M.fmt(d.reserve.target)} (${Math.round(d.plan.readiness * 100)}% ready).<br>
    <b>Lean months ahead:</b> ${lean}.<br><b>Stability:</b> ${d.stability.stable} of the last ${d.stability.total} months stable.<br>
    <b>Today:</b> ${d.advice.title}.</p>`, { url: `${config.baseUrl}/app`, label: 'Open monsoon-wallet' });
  res.json(out);
}));

// ---- calendar export / Google Calendar
r.get('/calendar.ics', wrap(async (req, res) => {
  const d = await buildDashboard(req.user.id);
  const ev = d.bills.map((b) => ({ uid: `bill-${b.id}`, date: b.due, title: `💸 ${b.name} due · ₹${M.fmt(b.amount)}`, description: 'From monsoon-wallet', alarmDays: 2,
    rrule: b.frequency === 'monthly' ? 'FREQ=MONTHLY' : b.frequency === 'weekly' ? 'FREQ=WEEKLY' : b.frequency === 'every_28_days' ? 'FREQ=DAILY;INTERVAL=28' : 'FREQ=MONTHLY;INTERVAL=6' }));
  for (const m of d.plan.months.filter((x) => x.lean)) ev.push({ uid: `lean-${m.month}`, date: `${m.month}-01`, title: `🌧️ Lean month: expect ₹${M.fmt(m.gap)} short`, description: 'Your reserve covers this month. Avoid new EMIs.', alarmDays: 7 });
  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="monsoon-wallet.ics"');
  res.send(icsCalendar('monsoon-wallet', ev));
}));
r.post('/google/calendar-sync', wrap(async (req, res) => {
  const token = await googleToken(req.user);
  if (!token) return res.status(400).json({ error: 'Connect Google Calendar first.', connect: '/api/auth/google?calendar=1' });
  const d = await buildDashboard(req.user.id);
  let done = 0;
  for (const b of d.bills) {
    const body = { summary: `💸 ${b.name} due · ₹${M.fmt(b.amount)}`, description: 'Bill reminder from monsoon-wallet',
      start: { date: b.due }, end: { date: addDays(b.due, 1) }, recurrence: b.frequency === 'monthly' ? ['RRULE:FREQ=MONTHLY'] : undefined,
      reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: 2 * 24 * 60 }] } };
    const url = b.gcal_event_id ? `https://www.googleapis.com/calendar/v3/calendars/primary/events/${b.gcal_event_id}` : 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
    const resp = await fetch(url, { method: b.gcal_event_id ? 'PUT' : 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (resp.ok) { const j = await resp.json(); db.prepare('UPDATE bills SET gcal_event_id = ? WHERE id = ?').run(j.id, b.id); done++; }
  }
  for (const m of d.plan.months.filter((x) => x.lean)) {
    await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ summary: `🌧️ Lean month: expect ₹${M.fmt(m.gap)} short`, description: 'monsoon-wallet: your reserve covers this month.', start: { date: `${m.month}-01` }, end: { date: `${m.month}-02` } }) });
    done++;
  }
  const hol = await loadGoogleHolidays(token);
  res.json({ ok: true, events: done, holidays: hol });
}));

// ---- demo shortcuts
r.post('/demo/advance', wrap(async (req, res) => {
  if (!req.user.is_demo) return res.status(403).json({ error: 'Demo accounts only.' });
  const last = entriesOf(req.user.id).at(-1)?.date;
  const mode = req.body?.mode || 'day';
  let rows = [], scale = 1;
  if (mode === 'day') rows = nextDemoDays(req.user.id, last, 1);
  else if (mode === 'week') rows = nextDemoDays(req.user.id, last, 7);
  else if (mode === 'slow_week') { rows = nextDemoDays(req.user.id, last, 7); scale = 0.4; }
  else if (mode === 'to_lean') {
    const c = await buildCore(req.user.id);
    const avail = demoRange().last;
    const lean = c.plan.months.filter((m) => m.lean && m.month > monthKey(c.today) && `${m.month}-15` <= avail).sort((a, b) => b.gap - a.gap)[0];
    const target = lean ? addDays(`${lean.month}-01`, 14) : addDays(last, 30);
    rows = nextDemoDays(req.user.id, last, 400).filter((d) => d.date <= target);
  }
  if (!rows.length) return res.status(400).json({ error: `The demo data ends on ${demoRange().last}.` });
  addDemoDays(req.user.id, rows, scale);
  markBillsPaid(req.user.id, rows.at(-1).date);
  await generate(req.user.id, { email: false });
  res.json({ ok: true, added: rows.length, today: rows.at(-1).date });
}));
export default r;
