// Date helpers that work on 'YYYY-MM-DD' strings in UTC, so there are no timezone surprises.
export const iso = (d) => d.toISOString().slice(0, 10);
export const parse = (s) => new Date(s + 'T00:00:00Z');
export const addDays = (s, n) => { const d = parse(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
export const diffDays = (a, b) => Math.round((parse(b) - parse(a)) / 86400000);
export const weekday = (s) => (parse(s).getUTCDay() + 6) % 7;            // Mon = 0 … Sun = 6
export const monthKey = (s) => s.slice(0, 7);
export const daysInMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate(); // m is 1-12
export const monthStart = (s) => s.slice(0, 8) + '01';
export const monthEnd = (s) => { const [y, m] = s.split('-').map(Number); return `${s.slice(0, 8)}${String(daysInMonth(y, m)).padStart(2, '0')}`; };
export const addMonths = (s, n) => { const [y, m] = s.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1 + n, 1)); return iso(t); };
export const range = (a, b) => { const out = []; for (let d = a; d <= b; d = addDays(d, 1)) out.push(d); return out; };
export const todayIST = () => iso(new Date(Date.now() + 5.5 * 3600000));
export const weekStart = (s) => addDays(s, -weekday(s));
