// Authentication: email + password, Google sign-in (OAuth 2.0), demo account. JWT in an httpOnly cookie.
import jwt from 'jsonwebtoken';
import passport from 'passport';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import { config, googleEnabled } from './config.js';
import { db, Users, json } from './db.js';
import { todayIST } from './lib/dates.js';

const COOKIE = 'mw_token';
export function setSession(res, uid) {
  const token = jwt.sign({ uid }, config.jwtSecret, { expiresIn: '30d' });
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: config.baseUrl.startsWith('https'), maxAge: 30 * 86400000 });
}
export const clearSession = (res) => res.clearCookie(COOKIE);
export function requireAuth(req, res, next) {
  try {
    const { uid } = jwt.verify(req.cookies?.[COOKIE] || '', config.jwtSecret);
    const u = Users.get(uid);
    if (!u) throw new Error('no user');
    req.user = u; next();
  } catch { res.status(401).json({ error: 'Please log in.' }); }
}

export const CAL_SCOPE = 'https://www.googleapis.com/auth/calendar.events';
if (googleEnabled()) {
  passport.use(new GoogleStrategy({ clientID: config.google.clientId, clientSecret: config.google.clientSecret,
    callbackURL: `${config.baseUrl}/api/auth/google/callback`, passReqToCallback: true },
  (req, accessToken, refreshToken, params, profile, done) => {
    const email = profile.emails?.[0]?.value?.toLowerCase() || null;
    let u = Users.byGoogle(profile.id) || (email ? Users.byEmail(email) : null);
    const old = json(u?.google_tokens, {});
    const tokens = { access_token: accessToken, refresh_token: refreshToken || old.refresh_token || null, scope: params?.scope || old.scope || '',
      expires_at: Date.now() + (params?.expires_in || 3600) * 1000 };
    if (!u) {
      const r = db.prepare(`INSERT INTO users (email, name, google_id, google_tokens, avatar, start_date, onboarded) VALUES (?, ?, ?, ?, ?, ?, 0)`)
        .run(email, profile.displayName || 'Rider', profile.id, JSON.stringify(tokens), profile.photos?.[0]?.value || null, todayIST());
      u = Users.get(r.lastInsertRowid);
    } else Users.update(u.id, { google_id: profile.id, google_tokens: JSON.stringify(tokens), avatar: u.avatar || profile.photos?.[0]?.value || null });
    done(null, Users.get(u.id));
  }));
}

// Fresh Google access token for API calls (refreshes it when expired).
export async function googleToken(u) {
  const t = json(u.google_tokens, null);
  if (!t?.access_token) return null;
  if (t.expires_at > Date.now() + 60000) return t.access_token;
  if (!t.refresh_token || !googleEnabled()) return null;
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: config.google.clientId, client_secret: config.google.clientSecret, refresh_token: t.refresh_token, grant_type: 'refresh_token' }) });
  if (!r.ok) return null;
  const j = await r.json();
  Users.update(u.id, { google_tokens: JSON.stringify({ ...t, access_token: j.access_token, expires_at: Date.now() + j.expires_in * 1000, scope: j.scope || t.scope }) });
  return j.access_token;
}
export { passport };
