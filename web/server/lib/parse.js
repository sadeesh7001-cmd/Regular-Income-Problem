// Text understanding with regular expressions:
//   1. Voice/typed sentences in Kannada, Hindi or English  -> earned, hours, orders, petrol, food, repairs, other
//   2. Bank / UPI / platform SMS messages                   -> credits and debits to import
//   3. Input validation (mobile, email, PIN, amounts)
export const RX = {
  mobile: /^(?:\+?91[-\s]?)?([6-9]\d{9})$/,
  email: /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/,
  pin: /^\d{4}$/,
  password: /^(?=.*[A-Za-z])(?=.*\d).{8,}$/,
  amount: /^\d{1,7}(\.\d{1,2})?$/,
};
export const cleanMobile = (s) => { const m = String(s || '').replace(/[\s-]/g, '').match(RX.mobile); return m ? m[1] : null; };

// ---------------- numbers said as words
const EN = Object.fromEntries('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ').map((w, i) => [w, i]));
'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ').forEach((w, i) => { EN[w] = (i + 2) * 10; });
Object.assign(EN, { hundred: 100, thousand: 1000, lakh: 100000, half: 0.5 });
const HI_WORDS = ('एक दो तीन चार पांच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस चालीस इकतालीस बयालीस तैंतालीस चवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास इक्यावन बावन तिरेपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ इकसठ बासठ तिरेसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उन्यासी अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी नब्बे इक्यानवे बानवे तिरानवे चौरानवे पचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे').split(' ');
const HI = Object.fromEntries(HI_WORDS.map((w, i) => [w, i + 1]));
Object.assign(HI, { 'पाँच': 5, 'छः': 6, 'छे': 6, 'पन्द्रह': 15, 'सौ': 100, 'हज़ार': 1000, 'हजार': 1000, 'लाख': 100000, 'डेढ़': 1.5, 'डेढ': 1.5, 'ढाई': 2.5, 'आधा': 0.5 });
const KN = { 'ಒಂದ': 1, 'ಎರಡ': 2, 'ಮೂರ': 3, 'ನಾಲ್ಕ': 4, 'ಐದ': 5, 'ಆರ': 6, 'ಏಳ': 7, 'ಎಂಟ': 8, 'ಒಂಬತ್ತ': 9, 'ಹತ್ತ': 10, 'ಹನ್ನೊಂದ': 11, 'ಹನ್ನೆರಡ': 12,
  'ಹದಿಮೂರ': 13, 'ಹದಿನಾಲ್ಕ': 14, 'ಹದಿನೈದ': 15, 'ಹದಿನಾರ': 16, 'ಹದಿನೇಳ': 17, 'ಹದಿನೆಂಟ': 18, 'ಹತ್ತೊಂಬತ್ತ': 19, 'ಇಪ್ಪತ್ತ': 20, 'ಇಪ್ಪತ್': 20,
  'ಮೂವತ್ತ': 30, 'ಮೂವತ್': 30, 'ನಲವತ್ತ': 40, 'ನಲವತ್': 40, 'ನಲ್ವತ್ತ': 40, 'ಐವತ್ತ': 50, 'ಐವತ್': 50, 'ಅರವತ್ತ': 60, 'ಅರವತ್': 60, 'ಎಪ್ಪತ್ತ': 70,
  'ಎಪ್ಪತ್': 70, 'ಎಂಬತ್ತ': 80, 'ಎಂಬತ್': 80, 'ತೊಂಬತ್ತ': 90, 'ತೊಂಬತ್': 90, 'ನೂರ': 100, 'ಇನ್ನೂರ': 200, 'ಮುನ್ನೂರ': 300, 'ನಾನೂರ': 400, 'ನಾಲ್ಕುನೂರ': 400,
  'ಐನೂರ': 500, 'ಆರುನೂರ': 600, 'ಆರ್ನೂರ': 600, 'ಏಳುನೂರ': 700, 'ಏಳ್ನೂರ': 700, 'ಎಂಟುನೂರ': 800, 'ಎಂಟ್ನೂರ': 800, 'ಒಂಬೈನೂರ': 900, 'ಸಾವಿರ': 1000, 'ಲಕ್ಷ': 100000 };
const KN_KEYS = Object.keys(KN).sort((a, b) => b.length - a.length);
const KN_VOWEL = { 'ೈ': 'ಐ', 'ೊ': 'ಒ', 'ೆ': 'ಎ', 'ಾ': 'ಆ', 'ೇ': 'ಏ', 'ೋ': 'ಓ', 'ಿ': 'ಇ', 'ೀ': 'ಈ', 'ು': 'ಉ', 'ೂ': 'ಊ' };
function knValue(tok) {
  let half = 0;
  if (/ವರೆ$/.test(tok)) { half = 0.5; tok = tok.replace(/ವರೆ$/, ''); }      // ಎಂಟೂವರೆ = 8½
  for (const s of KN_KEYS) {
    if (!tok.startsWith(s)) continue;
    let v = KN[s], rest = tok.slice(s.length);
    if (rest.startsWith('್')) continue;                                         // ಆರ್ಡರ್ (order) is not ಆರು (six)
    if (v >= 20 && v <= 90 && rest) { if (KN_VOWEL[rest[0]]) rest = KN_VOWEL[rest[0]] + rest.slice(1); const sub = knValue(rest); if (sub != null && sub < 10) v += sub; }
    return v + half;
  }
  return null;
}
const wordValue = (t) => EN[t] ?? HI[t] ?? knValue(t);
function combine(vals) {
  let total = 0, cur = 0, half = false;
  for (let v of vals) {
    if (v === 'HALF') { half = true; continue; }
    if (half && v < 100) { v += 0.5; half = false; }
    if (v === 0.5 && cur) cur += 0.5; else if (v === 100) cur = (cur || 1) * 100; else if (v >= 1000) { total += (cur || 1) * v; cur = 0; } else cur += v;
  }
  return total + cur;
}
const DIGITS = { '०': 0, '१': 1, '२': 2, '३': 3, '४': 4, '५': 5, '६': 6, '७': 7, '८': 8, '९': 9, '೦': 0, '೧': 1, '೨': 2, '೩': 3, '೪': 4, '೫': 5, '೬': 6, '೭': 7, '೮': 8, '೯': 9 };
const BOUNDARY = new Set([',', '.', 'and', 'और', 'ಮತ್ತು', 'then', 'फिर', 'ಆಮೇಲೆ', '?', '!', '।']);

export function tokenize(text) {
  let t = String(text).replace(/[०-९೦-೯]/g, (c) => DIGITS[c]).replace(/[‌‍]/g, '').replace(/₹/g, ' ').replace(/\b(?:rs|inr)\.?(?=\s*\d)/gi, ' ').toLowerCase();
  t = t.replace(/(\d),(\d)/g, '$1$2').replace(/and a half/g, 'half').replace(/साढ़े/g, ' साढ़े ').replace(/(\d+(?:\.\d+)?)\s*k\b/g, (m, n) => String(Number(n) * 1000));
  const toks = t.match(/\d+(?:\.\d+)?|[,.?!।]|[^\s,.?!।\d]+/g) || [];
  const out = [], run = [];
  const flush = () => { if (run.length) { out.push(['num', combine(run)]); run.length = 0; } };
  for (const tk of toks) {
    if (/^\d+(\.\d+)?$/.test(tk)) { flush(); out.push(['num', Number(tk)]); }
    else if (tk === 'साढ़े') run.push('HALF');
    else {
      const v = wordValue(tk);
      if ((tk === 'half' || tk === 'आधा') && !run.length && out.at(-1)?.[0] === 'num') out.at(-1)[1] += 0.5;
      else if (v != null) run.push(v);
      else { flush(); out.push([BOUNDARY.has(tk) ? 'bnd' : 'w', tk]); }
    }
  }
  flush();
  return out;
}

const KEYS = {
  earned: /earn|got|made|income|collect|कमा|मिल|ಗಳಿಸ|ಸಿಕ್ಕ|ಸಿಕ್ತ|ಸಂಪಾದ|ಬಂತು|ಬಂದಿದೆ|ಆದಾಯ/,
  hours: /hour|hrs?\b|घंट|ಗಂಟ/,
  orders: /order|deliver|trip|ऑर्डर|आर्डर|डिलीवरी|ಆರ್ಡರ್|ಡೆಲಿವರಿ/,
  petrol: /petrol|fuel|diesel|charg|पेट्रोल|डीज़ल|डीजल|चार्ज|ಪೆಟ್ರೋಲ|ಡೀಸೆಲ್|ಚಾರ್ಜ್|ಇಂಧನ/,
  food: /food|lunch|dinner|breakfast|meal|tea|snack|khana|खाना|खाने|नाश्त|चाय|भोजन|ಊಟ|ತಿಂಡಿ|ಟೀ|ಕಾಫಿ|ಆಹಾರ/,
  repairs: /repair|puncture|service|tyre|tire|मरम्मत|रिपेयर|पंक्चर|सर्विस|ರಿಪೇರಿ|ಪಂಕ್ಚರ್|ಸರ್ವೀಸ್|ಸರ್ವಿಸ್/,
  other: /other|parking|recharge|toll|बाकी|पार्किंग|रिचार्ज|ಇತರ|ಪಾರ್ಕಿಂಗ್|ರೀಚಾರ್ಜ್/,
};
const GENERIC = /spent|spend|expense|cost|खर्च|ಖರ್ಚ/;
const NEGATIVE = /^(no|nothing|none|zero|nope|nahi|नहीं|नही|ना|कुछ|ಇಲ್ಲ.*|ಏನೂ|ಬೇಡ)$/;
export const EXPENSES = ['petrol', 'food', 'repairs', 'other'];

function fieldOf(w) {
  for (const [f, rx] of Object.entries(KEYS)) if (rx.test(w)) return [f, 0];
  return GENERIC.test(w) ? ['other', 2] : null;
}
export function parseSentence(text) {
  const toks = tokenize(text), values = {}, loose = [];
  toks.forEach(([k, v], i) => {
    if (k !== 'num') return;
    let best = null;
    toks.forEach(([k2, w], j) => {
      if (k2 !== 'w') return;
      const fw = fieldOf(w); if (!fw) return;
      const [lo, hi] = [Math.min(i, j), Math.max(i, j)];
      let cross = 0; for (let q = lo + 1; q < hi; q++) if (toks[q][0] === 'bnd' || toks[q][0] === 'num') cross++;
      const score = Math.abs(i - j) + fw[1] + 3 * cross;
      if (score <= 6 && (!best || score < best[0])) best = [score, fw[0]];
    });
    if (best) { let f = best[1]; if (f === 'hours' && v > 20) f = 'earned'; values[f] = EXPENSES.includes(f) ? (values[f] || 0) + v : v; }
    else loose.push(v);
  });
  const words = toks.filter((t) => t[0] === 'w').map((t) => t[1]);
  return { values, loose, negative: !Object.keys(values).length && !loose.length && words.some((w) => NEGATIVE.test(w)) };
}

// ---------------- voice conversation
export const Q = {
  greet: { en: 'Hello {name}! How much did you earn today?', kn: 'ನಮಸ್ಕಾರ {name}! ಇಂದು ನೀವು ಎಷ್ಟು ಗಳಿಸಿದಿರಿ?', hi: 'नमस्ते {name}! आज आपने कितना कमाया?' },
  earned: { en: 'How much did you earn today in total?', kn: 'ಇಂದು ಒಟ್ಟು ಎಷ್ಟು ಗಳಿಸಿದಿರಿ?', hi: 'आज कुल कितना कमाया?' },
  hours: { en: 'How many hours did you work?', kn: 'ಎಷ್ಟು ಗಂಟೆ ಕೆಲಸ ಮಾಡಿದಿರಿ?', hi: 'आपने कितने घंटे काम किया?' },
  expenses: { en: 'Nice! How much did you spend today? On what?', kn: 'ಚೆನ್ನಾಗಿದೆ! ಇಂದು ಖರ್ಚು ಎಷ್ಟು ಆಯಿತು? ಯಾವುದಕ್ಕೆ?', hi: 'बढ़िया! आज कितना खर्च हुआ? किस पर?' },
  more: { en: 'Any other expense? Like bike repair?', kn: 'ಬೇರೆ ಏನಾದರೂ ಖರ್ಚು ಇದೆಯಾ? ಬೈಕ್ ರಿಪೇರಿ?', hi: 'कोई और खर्च? जैसे बाइक रिपेयर?' },
  done: { en: 'Okay! You keep ₹{keep} today. Check the form and press Save.', kn: 'ಸರಿ! ಇಂದು ನೀವು ₹{keep} ಉಳಿಸಿಕೊಂಡಿರಿ. ಫಾರ್ಮ್ ನೋಡಿ, ಉಳಿಸಿ ಒತ್ತಿ.', hi: 'ठीक है! आज आपके पास ₹{keep} बचे। फ़ॉर्म देखकर सेव दबाइए।' },
  again: { en: "Sorry, I didn't catch an amount. Please say it again.", kn: 'ಕ್ಷಮಿಸಿ, ಮೊತ್ತ ಕೇಳಿಸಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಹೇಳಿ.', hi: 'माफ़ कीजिए, रकम समझ नहीं आई। कृपया फिर से बोलिए।' },
};
export const SAMPLES = {
  kn: { earned: 'ಇಂದು ಸಾವಿರದ ನಾನೂರು ರೂಪಾಯಿ ಸಿಕ್ತು, ಒಂಬತ್ತು ಗಂಟೆ ಕೆಲಸ ಮಾಡಿದೆ', hours: 'ಒಂಬತ್ತು ಗಂಟೆ', expenses: 'ಪೆಟ್ರೋಲ್‌ಗೆ ಇನ್ನೂರ ಐವತ್ತು, ಊಟಕ್ಕೆ ಎಂಬತ್ತು', more: 'ಇಲ್ಲ, ಬೇರೆ ಏನೂ ಇಲ್ಲ' },
  hi: { earned: 'आज चौदह सौ रुपये कमाए, नौ घंटे काम किया', hours: 'नौ घंटे', expenses: 'पेट्रोल में ढाई सौ, खाने पर अस्सी', more: 'नहीं, कुछ नहीं' },
  en: { earned: 'I earned one thousand four hundred rupees and worked 9 hours', hours: '9 hours', expenses: '250 on petrol and 80 for food', more: 'No, nothing else' },
};
const FIELDS = ['earned', 'hours', 'orders', ...EXPENSES];
export function newSession(lang, name) {
  return { lang, fields: Object.fromEntries(FIELDS.map((f) => [f, null])), asked_exp: false, asked_more: false, expect: 'earned', done: false, turn: 0,
    chat: [['bot', Q.greet[lang].replace('{name}', name)]] };
}
const keep = (f) => (f.earned || 0) - EXPENSES.reduce((s, k) => s + (f[k] || 0), 0);
function next(s) {
  const f = s.fields, L = s.lang;
  if (f.earned == null) { s.expect = 'earned'; return Q.earned[L]; }
  if (f.hours == null) { s.expect = 'hours'; return Q.hours[L]; }
  if (!s.asked_exp && EXPENSES.every((k) => f[k] == null)) { s.expect = 'expenses'; return Q.expenses[L]; }
  if (!s.asked_more) { s.expect = 'more'; return Q.more[L]; }
  EXPENSES.forEach((k) => { if (f[k] == null) f[k] = 0; });
  s.done = true; s.expect = null;
  return Q.done[L].replace('{keep}', keep(f).toLocaleString('en-IN'));
}
export function answer(s, text) {
  s = structuredClone(s); s.turn += 1; s.chat.push(['me', text]);
  const r = parseSentence(text), f = s.fields, exp = s.expect;
  Object.assign(f, r.values);
  const loose = [...r.loose];
  if (loose.length && exp) {
    const tgt = { earned: 'earned', hours: 'hours', expenses: 'other', more: 'other' }[exp];
    f[tgt] = tgt === 'other' ? (f[tgt] || 0) + loose.shift() : loose.shift();
    if (exp === 'earned' && loose.length && f.hours == null && loose[0] <= 16) f.hours = loose.shift();
  }
  const understood = Object.keys(r.values).length || r.loose.length || r.negative;
  if (exp === 'expenses' && understood) s.asked_exp = true;
  if (exp === 'more' && understood) s.asked_more = true;
  if (!understood && (exp === 'earned' || exp === 'hours')) { s.chat.push(['bot', Q.again[s.lang]]); return s; }
  if (exp === 'expenses' && r.negative) s.asked_more = true;
  s.chat.push(['bot', next(s)]);
  return s;
}

// ---------------- SMS / UPI / platform messages
const AMT = String.raw`(?:rs\.?|inr|₹)\s*([\d,]+(?:\.\d{1,2})?)`;
const SMS_RULES = [
  { kind: 'credit', rx: new RegExp(String.raw`${AMT}[^.]{0,60}?\b(?:credited|received|deposited|added)\b`, 'i') },
  { kind: 'credit', rx: new RegExp(String.raw`\b(?:credited|received|deposited)\b[^.]{0,40}?${AMT}`, 'i') },
  { kind: 'credit', rx: new RegExp(String.raw`\b(?:payout|settlement|weekly earnings|earnings of|incentive)\b[^.]{0,40}?${AMT}`, 'i') },
  { kind: 'debit', rx: new RegExp(String.raw`${AMT}[^.]{0,60}?\b(?:debited|spent|paid|sent|withdrawn)\b`, 'i') },
  { kind: 'debit', rx: new RegExp(String.raw`\b(?:debited|spent|paid|sent)\b[^.]{0,40}?${AMT}`, 'i') },
];
const PLATFORM = /swiggy|zomato|zepto|blinkit|uber|ola|rapido|dunzo|porter|bigbasket|amazon flex|flipkart/i;
const DATE_RX = /\b(\d{1,2})[-/ ](\d{1,2}|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[-/ ](\d{2,4})\b/i;
const MONS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const CATEGORY = [[/petrol|fuel|hp |indian oil|iocl|bpcl|shell|hpcl/i, 'petrol'], [/hotel|restaurant|cafe|food|tea|darshini|swiggy instamart/i, 'food'],
  [/repair|garage|service|tyre|puncture|spares/i, 'repairs']];

export function parseSms(text, fallbackDate) {
  const msgs = String(text).split(/\n\s*\n|\r?\n(?=\S)/).map((m) => m.trim()).filter(Boolean);
  return msgs.map((m) => {
    let hit = null;
    for (const r of SMS_RULES) { const x = m.match(r.rx); if (x) { hit = { kind: r.kind, amount: Number(x[1].replace(/,/g, '')) }; break; } }
    if (!hit) return { text: m, ok: false };
    const d = m.match(DATE_RX);
    let date = fallbackDate;
    if (d) { const mo = MONS[d[2].slice(0, 3).toLowerCase()] || Number(d[2]); const y = d[3].length === 2 ? 2000 + Number(d[3]) : Number(d[3]);
      date = `${y}-${String(mo).padStart(2, '0')}-${String(d[1]).padStart(2, '0')}`; }
    const platform = (m.match(PLATFORM) || [])[0] || null;
    const category = hit.kind === 'debit' ? (CATEGORY.find(([rx]) => rx.test(m))?.[1] || 'other') : 'earned';
    const work = hit.kind === 'credit' ? !!platform || /payout|settlement|earnings|incentive/i.test(m) : category !== 'other';
    return { text: m, ok: true, ...hit, date, platform, category, work };
  });
}
export const SMS_SAMPLE = `Rs.1,450.00 credited to A/c XX4821 on 14-06-25 by SWIGGY payout. Avl Bal Rs.6,210.50

INR 250.00 debited from A/c XX4821 on 14-06-25 at INDIAN OIL PETROL PUMP UPI Ref 51623

Your Zomato weekly earnings of Rs 3,980 have been settled to your bank account on 15/06/2025.

Rs 80 paid to SRI DARSHINI HOTEL via UPI on 14-06-25.`;
