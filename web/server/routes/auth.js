import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { db, Users } from '../db.js';
import { setSession, clearSession, requireAuth, passport, CAL_SCOPE } from '../auth.js';
import { googleEnabled } from '../config.js';
import { RX, cleanMobile } from '../lib/parse.js';
import { createDemoUser } from '../lib/demo.js';
import { publicUser } from '../lib/dashboard.js';
import { sendMail } from '../lib/mailer.js';
import { generate } from '../lib/notify.js';
import { todayIST } from '../lib/dates.js';
import { ZONES } from '../lib/weather.js';

const r = Router();
const limiter = rateLimit({ windowMs: 15 * 60000, limit: 50, standardHeaders: true, legacyHeaders: false });
const LANGS = ['en', 'kn', 'hi'], FREQ = ['monthly', 'weekly', 'every_28_days', 'june_december'];
const VEHICLES = ['petrol_bike', 'ev_rental', 'bicycle'];

function profileFields(b) {
  const out = {}, num = (v, lo, hi) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : undefined; };
  if (b.name != null) out.name = String(b.name).trim().slice(0, 60);
  if (LANGS.includes(b.language)) out.language = b.language;
  if (ZONES[b.zone]) out.zone = b.zone;
  if (VEHICLES.includes(b.vehicle)) out.vehicle = b.vehicle;
  if (Array.isArray(b.platforms)) out.platforms = JSON.stringify(b.platforms.map(String).slice(0, 8));
  for (const [k, lo, hi] of [['work_days', 1, 7], ['planned_hours', 1, 16], ['living_costs', 0, 100000], ['starting_savings', 0, 10000000], ['debt', 0, 10000000], ['cycle_day', 1, 28]]) {
    const v = num(b[k], lo, hi); if (v !== undefined) out[k] = v;
  }
  if (b.notify_email != null) out.notify_email = b.notify_email ? 1 : 0;
  return out;
}
function saveBills(uid, bills) {
  if (!Array.isArray(bills)) return;
  const st = db.prepare('INSERT INTO bills (user_id, name, amount, frequency, due_day) VALUES (?, ?, ?, ?, ?)');
  for (const b of bills.slice(0, 20)) if (b.name && Number(b.amount) > 0)
    st.run(uid, String(b.name).slice(0, 40), Number(b.amount), FREQ.includes(b.frequency) ? b.frequency : 'monthly', Math.min(31, Math.max(1, Number(b.due_day) || 1)));
}

r.post('/signup', limiter, async (req, res) => {
  const b = req.body || {};
  const email = String(b.email || '').trim().toLowerCase(), mobile = b.mobile ? cleanMobile(b.mobile) : null;
  if (!String(b.name || '').trim()) return res.status(400).json({ error: 'Please enter your name.', field: 'name' });
  if (!RX.email.test(email)) return res.status(400).json({ error: 'Please enter a valid email address.', field: 'email' });
  if (b.mobile && !mobile) return res.status(400).json({ error: 'Please enter a valid 10-digit Indian mobile number.', field: 'mobile' });
  if (!RX.password.test(b.password || '')) return res.status(400).json({ error: 'Password needs at least 8 characters, with a letter and a number.', field: 'password' });
  if (Users.byEmail(email)) return res.status(409).json({ error: 'This email already has an account. Log in instead.', field: 'email' });
  if (mobile && Users.byMobile(mobile)) return res.status(409).json({ error: 'This mobile number already has an account.', field: 'mobile' });
  const info = db.prepare('INSERT INTO users (email, mobile, name, password_hash, start_date) VALUES (?, ?, ?, ?, ?)')
    .run(email, mobile, String(b.name).trim(), await bcrypt.hash(b.password, 10), todayIST());
  const uid = info.lastInsertRowid;
  Users.update(uid, profileFields(b));
  saveBills(uid, b.bills);
  setSession(res, uid);
  sendMail(email, `Welcome to monsoon-wallet, ${String(b.name).trim().split(' ')[0]}!`,
    `<p>Your account is ready. Log each day's earnings (by voice or typing) and monsoon-wallet will show you which months look lean and how much to set aside in good months to get through them.</p>`,
    { url: `${req.protocol}://${req.get('host')}/app/add`, label: "Add today's earnings" }).catch(() => {});
  res.json({ user: publicUser(Users.get(uid)) });
});

r.post('/login', limiter, async (req, res) => {
  const id = String(req.body?.email || '').trim().toLowerCase();
  const u = RX.email.test(id) ? Users.byEmail(id) : Users.byMobile(cleanMobile(id) || '-');
  if (!u || !u.password_hash || !(await bcrypt.compare(req.body?.password || '', u.password_hash)))
    return res.status(401).json({ error: "That email and password don't match an account." });
  setSession(res, u.id);
  generate(u.id, { email: false }).catch(() => {});
  res.json({ user: publicUser(u) });
});

r.post('/demo', (req, res) => {
  const uid = createDemoUser(LANGS.includes(req.body?.language) ? req.body.language : 'en');
  setSession(res, uid);
  generate(uid, { email: false }).catch(() => {});
  res.json({ user: publicUser(Users.get(uid)) });
});
r.post('/logout', (req, res) => { clearSession(res); res.json({ ok: true }); });
r.get('/me', requireAuth, (req, res) => res.json({ user: publicUser(req.user), google: googleEnabled() }));
r.put('/me', requireAuth, (req, res) => {
  Users.update(req.user.id, profileFields(req.body || {}));
  if (req.body?.onboarded) { Users.update(req.user.id, { onboarded: 1 }); saveBills(req.user.id, req.body.bills); }
  res.json({ user: publicUser(Users.get(req.user.id)) });
});
r.delete('/me', requireAuth, (req, res) => { db.prepare('DELETE FROM users WHERE id = ?').run(req.user.id); clearSession(res); res.json({ ok: true }); });

// ---- Google sign-in
r.get('/google', (req, res, next) => {
  if (!googleEnabled()) return res.redirect('/login?error=google_not_configured');
  const calendar = req.query.calendar === '1';
  passport.authenticate('google', { session: false, scope: ['profile', 'email', ...(calendar ? [CAL_SCOPE] : [])],
    accessType: 'offline', prompt: calendar ? 'consent' : 'select_account', includeGrantedScopes: true, state: calendar ? 'calendar' : 'login' })(req, res, next);
});
r.get('/google/callback', (req, res, next) => {
  passport.authenticate('google', { session: false }, (err, user) => {
    if (err || !user) return res.redirect('/login?error=google_failed');
    setSession(res, user.id);
    res.redirect(!user.onboarded ? '/onboarding' : req.query.state === 'calendar' ? '/app/bills?calendar=connected' : '/app');
  })(req, res, next);
});
export default r;
