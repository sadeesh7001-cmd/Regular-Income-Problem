// Real weather from Open-Meteo (free, no key): forecast for upcoming days, archive for past dates.
import { cacheGet, cacheSet } from '../db.js';
import { config } from '../config.js';
import { addDays, todayIST, diffDays } from './dates.js';

export const ZONES = {
  Koramangala: [12.935, 77.624], 'HSR Layout': [12.912, 77.638], 'BTM Layout': [12.916, 77.610],
  Indiranagar: [12.978, 77.640], Whitefield: [12.969, 77.750], 'Electronic City': [12.845, 77.660],
  Jayanagar: [12.925, 77.583], Marathahalli: [12.956, 77.701], Hebbal: [13.035, 77.597], Yelahanka: [13.100, 77.596],
  Other: [12.972, 77.594],
};
const WMO = { 0: 'Clear', 1: 'Mostly clear', 2: 'Partly cloudy', 3: 'Cloudy', 45: 'Fog', 48: 'Fog', 51: 'Drizzle', 53: 'Drizzle',
  55: 'Drizzle', 61: 'Light rain', 63: 'Rain', 65: 'Heavy rain', 80: 'Showers', 81: 'Showers', 82: 'Heavy showers', 95: 'Thunderstorm', 96: 'Thunderstorm', 99: 'Thunderstorm' };

async function get(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`Open-Meteo ${r.status}`);
  return r.json();
}
const rows = (j, source) => (j.daily?.time || []).map((date, i) => ({
  date, source, rain_mm: j.daily.precipitation_sum?.[i] ?? null, rain_prob: j.daily.precipitation_probability_max?.[i] ?? null,
  temp_max: j.daily.temperature_2m_max?.[i] ?? null, code: j.daily.weather_code?.[i] ?? null,
  text: WMO[j.daily.weather_code?.[i]] || '',
}));

// Weather for [start, end]. Returns { byDate: {date: row}, source, error }.
export async function weatherRange(zone, start, end) {
  const [lat, lon] = ZONES[zone] || ZONES.Other;
  const key = `wx:${lat}:${lon}:${start}:${end}`;
  const hit = cacheGet(key);
  if (hit) return hit;
  if (config.offline) return { byDate: {}, source: 'offline', error: 'OFFLINE=1' };
  const real = todayIST();
  const out = { byDate: {}, source: [], error: null };
  try {
    const daily = 'precipitation_sum,temperature_2m_max,weather_code';
    const archiveEnd = [end, addDays(real, -6)].sort()[0];
    if (start <= archiveEnd) {            // the archive lags ~5 days behind today
      const j = await get(`https://archive-api.open-meteo.com/v1/archive?latitude=${lat}&longitude=${lon}&start_date=${start}&end_date=${archiveEnd}&daily=${daily}&timezone=Asia%2FKolkata`);
      for (const r of rows(j, 'Open-Meteo archive (real past weather)')) out.byDate[r.date] = r;
      out.source.push('archive');
    }
    if (end > addDays(real, -6) && diffDays(real, end) <= 15) {
      const j = await get(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=${daily},precipitation_probability_max&timezone=Asia%2FKolkata&past_days=6&forecast_days=16`);
      for (const r of rows(j, 'Open-Meteo forecast')) if (r.date >= start && r.date <= end) out.byDate[r.date] = r;
      out.source.push('forecast');
    }
  } catch (e) { out.error = e.message; }
  out.source = out.source.join('+') || 'none';
  if (!out.error) cacheSet(key, out, 3 * 3600000);
  return out;
}
