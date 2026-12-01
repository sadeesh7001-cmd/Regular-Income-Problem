// End-to-end API smoke test: node server/test/smoke.js  (uses a throwaway database, no outside calls)
process.env.DB_FILE = process.env.DB_FILE || '/tmp/mw-smoke.db';
process.env.CRON = 'off'; process.env.OFFLINE = '1';
import fs from 'node:fs';
for (const f of [process.env.DB_FILE, process.env.DB_FILE + '-wal', process.env.DB_FILE + '-shm']) if (fs.existsSync(f)) fs.rmSync(f);
const { default: app } = await import('../index.js');
const server = app.listen(0); const base = `http://127.0.0.1:${server.address().port}`;
let cookie = '';
async function call(method, path, body) {
  const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', cookie }, body: body ? JSON.stringify(body) : undefined });
  const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
  const text = await r.text(); let j; try { j = JSON.parse(text); } catch { j = text; }
  if (!r.ok) throw new Error(`${method} ${path} -> ${r.status} ${text.slice(0, 200)}`);
  return j;
}
const ok = (c, m) => { if (!c) throw new Error('FAIL: ' + m); console.log('  ✓', m); };
try {
  const demo = await call('POST', '/api/auth/demo', { language: 'en' });
  ok(demo.user.name === 'Ravi', 'demo login');
  let d = await call('GET', '/api/dashboard');
  ok(d.need.total > 0 && d.logged_days > 100, `dashboard: need ₹${d.need.total}/wk, ${d.logged_days} days, today ${d.today}`);
  console.log('    reserve', d.reserve, '\n    lean', d.plan.lean_months, 'target', d.plan.target, 'readiness', d.plan.readiness.toFixed(2));
  console.log('    months', d.plan.months.map((m) => `${m.month}:${m.slow}/${m.need}${m.lean ? '*' : ''} h${m.harvest}`).join(' '));
  console.log('    stability', d.stability.stable, '/', d.stability.total, '| advice:', d.advice.title, '| hours:', JSON.stringify(d.hours));
  console.log('    forecast', d.forecast, '| bills', d.bills.map((b) => `${b.name} due ${b.due} ${b.collected}/${b.amount}`).join('; '));
  const add = await call('POST', '/api/entries', { date: '2025-06-16', earned: 1600, hours: 9, petrol: 250, food: 80, source: 'voice' });
  ok(add.advice?.title, `add entry -> "${add.advice.title}"`);
  const bills = await call('GET', '/api/bills');
  const b = bills.bills.find((x) => x.collected < x.amount);
  if (b) { const t = await call('POST', `/api/bills/${b.id}/topup`, { amount: Math.min(100, b.amount - b.collected) }); ok(t.ok, `top up ${b.name}`); }
  const pay = await call('POST', `/api/bills/${bills.bills[0].id}/pay`); ok(pay.ok, `pay bill (from reserve ₹${pay.from_reserve})`);
  const cal = await call('GET', '/api/calendar?month=2025-07'); ok(cal.days.length === 31, `calendar July: ${cal.days.filter((x) => x.predicted).length} predicted days`);
  const fc = await call('GET', '/api/forecast'); ok(fc.plan.months.length === 12, 'forecast + year outlook');
  let v = await call('POST', '/api/parse/voice', { lang: 'hi' });
  for (let i = 0; i < 3 && v.sample; i++) v = await call('POST', '/api/parse/voice', { lang: 'hi', state: v.state, text: v.sample });
  ok(v.state.done && v.state.fields.earned === 1400, 'Hindi voice conversation');
  const sms = await call('POST', '/api/parse/sms', { text: (await call('GET', '/api/parse/sms-sample')).text, date: '2025-06-16' });
  ok(sms.items.filter((x) => x.ok).length === 4, 'SMS regex parser');
  const adv = await call('POST', '/api/demo/advance', { mode: 'to_lean' }); ok(adv.added > 0, `demo fast-forward to lean month (+${adv.added} days, now ${adv.today})`);
  d = await call('GET', '/api/dashboard');
  console.log('    after: reserve', d.reserve.balance, 'month', d.plan.months[0].month, 'lean?', d.plan.months[0].lean, '| advice', d.advice.title, '| stab', d.stability.stable, '/', d.stability.total);
  const n = await call('GET', '/api/notifications'); ok(Array.isArray(n), `notifications: ${n.length}`); n.slice(0, 4).forEach((x) => console.log('     -', x.title));
  const ics = await call('GET', '/api/calendar.ics'); ok(String(ics).startsWith('BEGIN:VCALENDAR'), 'ics export');
  await call('POST', '/api/auth/logout');
  const su = await call('POST', '/api/auth/signup', { name: 'Asha', email: 'asha@example.com', password: 'rider2025', mobile: '9845012345', living_costs: 2500,
    bills: [{ name: 'Rent', amount: 6000, frequency: 'monthly', due_day: 5 }] });
  ok(su.user.email === 'asha@example.com', 'signup');
  d = await call('GET', '/api/dashboard'); ok(d.need.total > 0 && d.forecast.p50 === null, 'new user dashboard (no history yet)');
  await call('POST', '/api/auth/logout');
  ok((await call('POST', '/api/auth/login', { email: 'asha@example.com', password: 'rider2025' })).user, 'login');
  console.log('\nAll smoke tests passed.');
} catch (e) { console.error(e); process.exitCode = 1; } finally { server.close(); process.exit(); }
