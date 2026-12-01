// Notifications: in-app alerts plus email (nodemailer), generated daily by a cron job and after each change.
import { db, Users } from '../db.js';
import { buildDashboard } from './dashboard.js';
import { sendMail } from './mailer.js';
import { fmt, monthName, hourText } from './money.js';
import { config } from '../config.js';
import { diffDays } from './dates.js';

function add(uid, key, kind, title, body) {
  const r = db.prepare('INSERT OR IGNORE INTO notifications (user_id, key, kind, title, body) VALUES (?, ?, ?, ?, ?)').run(uid, key, kind, title, body);
  return r.changes ? r.lastInsertRowid : null;
}

export async function generate(uid, { email = true } = {}) {
  const d = await buildDashboard(uid);
  const u = Users.get(uid);
  const made = [];
  const push = (key, kind, title, body) => { const id = add(uid, key, kind, title, body); if (id) made.push({ id, kind, title, body }); };
  for (const b of d.bills) {
    if (b.days_left <= 3 && b.days_left >= 0) push(`bill:${b.id}:${b.due}`, 'bill', `${b.name} is due in ${b.days_left} day${b.days_left === 1 ? '' : 's'}`,
      `₹${fmt(b.amount)} is due on ${b.due}. Collected so far: ₹${fmt(b.collected)}.${b.collected < b.amount ? ` You can top it up from your reserve in Bills.` : ' It\'s ready to pay.'}`);
    if (b.overdue) push(`overdue:${b.id}:${b.due}`, 'bill', `${b.name} is overdue`, `₹${fmt(b.amount)} was due on ${b.due}. Mark it as paid in Bills once you've paid it.`);
  }
  const lean = d.plan.months.find((m) => m.lean);
  if (lean) {
    const days = diffDays(d.today, `${lean.month}-01`);
    if (days <= 45) push(`lean:${lean.month}`, 'lean', `${monthName(lean.month)} looks like a lean month`,
      `We expect about ₹${fmt(lean.gap)} less than you need in ${monthName(lean.month)}. Your reserve is ${Math.round(d.plan.readiness * 100)}% ready (₹${fmt(d.reserve.balance)} of ₹${fmt(d.reserve.target)}).`);
  }
  if (d.plan.readiness >= 1 && d.plan.lean_months.length) push(`ready:${d.plan.lean_months[0]}`, 'good', 'Your reserve is ready for the lean months 🎉',
    `₹${fmt(d.reserve.balance)} is set aside, enough to cover ${d.plan.lean_months.map(monthName).join(', ')} without borrowing.`);
  if (d.hours && d.hours.mode === 'catch_up' && !d.hours.too_much) push(`catchup:${d.today.slice(0, 7)}`, 'plan', `Work ${hourText(d.hours.extra)} extra hours a day to catch up`,
    `You're ₹${fmt(d.hours.short)} short this month. ${hourText(d.hours.extra)} extra hours on each of your ${d.hours.days} working days closes the gap.`);
  const lastM = d.stability.months.filter((m) => m.complete).at(-1);
  if (lastM) push(`stab:${lastM.month}`, lastM.stable ? 'good' : 'warn', `${monthName(lastM.month)}: ${lastM.stable ? 'a stable month ✅' : 'not a stable month'}`,
    lastM.stable ? `Every bill and daily need was covered without borrowing. Stability: ${d.stability.stable} of the last ${d.stability.total} months.`
                 : `You had to borrow ₹${fmt(lastM.borrowed)}. Building the reserve in good months prevents this.`);
  if (email && u.email && u.notify_email && !u.is_demo && made.length) {
    for (const n of made) {
      try {
        const r = await sendMail(u.email, n.title, `<p>${n.body}</p>`, { url: `${config.baseUrl}/app`, label: 'Open monsoon-wallet' });
        db.prepare('UPDATE notifications SET emailed = 1, preview_url = ? WHERE id = ?').run(r.preview, n.id);
      } catch (e) { console.warn('mail failed:', e.message); }
    }
  }
  return made;
}

export async function runAll() {
  const users = db.prepare('SELECT id FROM users WHERE is_demo = 0').all();
  let n = 0;
  for (const u of users) { try { n += (await generate(u.id)).length; } catch (e) { console.warn('notify', u.id, e.message); } }
  return n;
}
