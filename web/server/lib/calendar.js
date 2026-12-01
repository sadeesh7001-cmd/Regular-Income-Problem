// Demand signals for Bengaluru: holidays and festivals, match nights, payday and month-end, plus .ics export.
import { addDays, weekday, parse } from './dates.js';
import { cacheGet, cacheSet } from '../db.js';
import { config } from '../config.js';

// Karnataka holidays. 2025: approximate list used to build the synthetic data.
// 2026: Karnataka government list announced Nov 2025 (as reported in the press). Lunar dates may shift.
const KA = {
  '2025-01-14': ['Makara Sankranti', 'festival'], '2025-01-26': ['Republic Day', 'national'],
  '2025-02-26': ['Maha Shivaratri', 'festival'], '2025-03-30': ['Ugadi', 'festival'],
  '2025-03-31': ['Ramzan (Eid al-Fitr)', 'festival'], '2025-04-14': ['Ambedkar Jayanti', 'national'],
  '2025-04-18': ['Good Friday', 'festival'], '2025-05-01': ['May Day', 'national'], '2025-06-07': ['Bakrid', 'festival'],
  '2025-08-15': ['Independence Day', 'national'], '2025-08-27': ['Ganesh Chaturthi', 'festival'],
  '2025-10-01': ['Mahanavami', 'festival'], '2025-10-02': ['Vijayadashami / Gandhi Jayanti', 'festival'],
  '2025-10-20': ['Naraka Chaturdashi (Deepavali)', 'festival'], '2025-10-22': ['Balipadyami (Deepavali)', 'festival'],
  '2025-11-01': ['Kannada Rajyotsava', 'festival'], '2025-12-25': ['Christmas', 'festival'],
  '2026-01-15': ['Makara Sankranti', 'festival'], '2026-01-26': ['Republic Day', 'national'],
  '2026-03-19': ['Ugadi', 'festival'], '2026-05-01': ['May Day', 'national'], '2026-05-27': ['Bakrid', 'festival'],
  '2026-06-26': ['Muharram', 'festival'], '2026-08-15': ['Independence Day', 'national'],
  '2026-08-25': ['Eid-e-Milad', 'festival'], '2026-10-21': ['Vijayadashami', 'festival'],
  '2026-10-26': ['Maharshi Valmiki Jayanti', 'national'], '2026-11-01': ['Kannada Rajyotsava', 'festival'],
  '2026-11-08': ['Naraka Chaturdashi (Deepavali)', 'festival'], '2026-11-10': ['Balipadyami (Deepavali)', 'festival'],
  '2026-11-27': ['Kanakadasa Jayanti', 'national'], '2026-12-25': ['Christmas', 'festival'],
};
let extraHolidays = {};   // filled from Google Calendar (Indian holidays) when available

export function holiday(d) {
  const h = KA[d] || extraHolidays[d];
  return h ? { name: h[0], kind: h[1], source: KA[d] ? 'Karnataka list' : 'Google Calendar' } : null;
}

// Match nights: a sample cricket season schedule (Mar–May evenings). Replace with a real fixtures feed.
export function isMatchNight(d) {
  const m = Number(d.slice(5, 7));
  if (m < 3 || m > 5) return false;
  const n = Number(d.slice(8, 10)) + m * 31;
  return n % 4 === 1;                       // roughly every 4th evening in season
}

export const EFFECTS = { rain_light: 1.15, rain_heavy: 1.30, festival_eve: 1.15, festival: 0.90,
  long_weekend: 0.85, match: 1.20, payday: 1.08, month_end: 0.93 };

// Effect of events on a day's orders; weather is {rain_mm} for that day if known.
export function dayEvents(d, weather) {
  const out = [];
  if (weather && weather.rain_mm != null) {
    if (weather.rain_mm >= 15) out.push({ key: 'rain_heavy', icon: '🌧️', label: 'Heavy rain', f: EFFECTS.rain_heavy });
    else if (weather.rain_mm >= 2.5) out.push({ key: 'rain_light', icon: '🌦️', label: 'Rain likely', f: EFFECTS.rain_light });
  }
  const h = holiday(d), hNext = holiday(addDays(d, 1));
  if (h && h.kind === 'festival') out.push({ key: 'festival', icon: '🪔', label: h.name, f: EFFECTS.festival });
  else if (hNext && hNext.kind === 'festival') out.push({ key: 'festival_eve', icon: '🎉', label: `${hNext.name} eve`, f: EFFECTS.festival_eve });
  if (h && h.kind === 'national') {
    const wd = weekday(d);
    out.push(wd === 0 || wd === 4 ? { key: 'long_weekend', icon: '🧳', label: `${h.name} long weekend`, f: EFFECTS.long_weekend }
                                  : { key: 'holiday', icon: '🏖️', label: h.name, f: 1.0 });
  }
  if (isMatchNight(d)) out.push({ key: 'match', icon: '🏏', label: 'Match night', f: EFFECTS.match });
  const day = Number(d.slice(8, 10));
  if (day <= 5) out.push({ key: 'payday', icon: '💸', label: 'Payday week', f: EFFECTS.payday });
  if (day >= 25) out.push({ key: 'month_end', icon: '📉', label: 'Month-end', f: EFFECTS.month_end });
  return out;
}
export const factorOf = (events) => events.reduce((f, e) => f * e.f, 1);

// Indian public holidays from Google's public calendar (needs GOOGLE_API_KEY or a signed-in user's token).
export async function loadGoogleHolidays(accessToken) {
  if (config.offline || (!config.google.apiKey && !accessToken)) return { ok: false, reason: 'no Google key or token' };
  const cached = cacheGet('gholidays');
  if (cached) { extraHolidays = cached; return { ok: true, cached: true, count: Object.keys(cached).length }; }
  const cal = encodeURIComponent('en.indian#holiday@group.v.calendar.google.com');
  const y = new Date().getUTCFullYear();
  const url = `https://www.googleapis.com/calendar/v3/calendars/${cal}/events?singleEvents=true&timeMin=${y - 1}-01-01T00:00:00Z&timeMax=${y + 1}-12-31T00:00:00Z&maxResults=500`
    + (config.google.apiKey && !accessToken ? `&key=${config.google.apiKey}` : '');
  try {
    const r = await fetch(url, { headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {}, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return { ok: false, reason: `Google ${r.status}` };
    const j = await r.json();
    const map = {};
    for (const e of j.items || []) if (e.start?.date) map[e.start.date] = [e.summary, /independence|republic|gandhi|labour|may day/i.test(e.summary) ? 'national' : 'festival'];
    extraHolidays = map; cacheSet('gholidays', map, 7 * 86400000);
    return { ok: true, count: Object.keys(map).length };
  } catch (e) { return { ok: false, reason: e.message }; }
}

// --- .ics calendar export (works with Google Calendar, Apple and Outlook) ---
const esc = (s) => String(s).replace(/[\;,]/g, (m) => '\\' + m).replace(/\n/g, '\\n');
const stamp = (d) => d.replace(/-/g, '');
export function icsCalendar(name, events) {
  const now = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//monsoon-wallet//EN', 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${esc(name)}`];
  for (const e of events) {
    lines.push('BEGIN:VEVENT', `UID:${e.uid}@monsoon-wallet`, `DTSTAMP:${now}`, `DTSTART;VALUE=DATE:${stamp(e.date)}`,
      `DTEND;VALUE=DATE:${stamp(addDays(e.date, 1))}`, `SUMMARY:${esc(e.title)}`, `DESCRIPTION:${esc(e.description || '')}`);
    if (e.rrule) lines.push(`RRULE:${e.rrule}`);
    if (e.alarmDays != null) lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(e.title)}`, `TRIGGER:-P${e.alarmDays}D`, 'END:VALARM');
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}
export const isPast = (d, today) => parse(d) < parse(today);
