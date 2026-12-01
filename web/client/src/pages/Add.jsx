import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Mic, Send, RotateCcw, Volume2, VolumeX, MessageSquareText, Check } from 'lucide-react';
import confetti from 'canvas-confetti';
import { api, rs } from '../api.js';
import { useT } from '../i18n.jsx';
import { Card, PageHead, useToast } from '../components/ui.jsx';
import { adviceText } from '../components/advice.jsx';
import { changed } from '../components/Layout.jsx';
import { useDashboard, DemoBar } from './Home.jsx';
import { useAuth } from '../App.jsx';

const STT = { en: 'en-IN', kn: 'kn-IN', hi: 'hi-IN' };
const SR = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
const addDay = (s, n) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const blank = (date) => ({ date, hours: 8, orders: 0, earned: 0, petrol: 0, food: 0, repairs: 0, other: 0, source: 'manual' });

export default function Add() {
  const { t, lang } = useT(); const toast = useToast(); const { user } = useAuth();
  const { d } = useDashboard();
  const [form, setForm] = useState(null);
  const [vlang, setVlang] = useState(lang);
  const [s, setS] = useState(null); const [sample, setSample] = useState('');
  const [typed, setTyped] = useState(''); const [listening, setListening] = useState(false); const [speak, setSpeak] = useState(true);
  const [busy, setBusy] = useState(false); const [result, setResult] = useState(null);
  const rec = useRef(null), chatEnd = useRef(null);

  const nextDate = d ? (user?.is_demo ? addDay(d.today, 1) : d.today) : null;
  useEffect(() => { if (nextDate && !form) setForm(blank(nextDate)); }, [nextDate]);
  useEffect(() => { setVlang(lang); }, [lang]);
  const startVoice = (l = vlang) => api('/parse/voice', { method: 'POST', body: { lang: l } }).then((r) => { setS(r.state); setSample(r.sample); });
  useEffect(() => { startVoice(vlang); }, [vlang]);
  useEffect(() => { chatEnd.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, [s?.chat?.length]);

  const say = (text) => { if (!speak || !window.speechSynthesis) return; const u = new SpeechSynthesisUtterance(text); u.lang = STT[vlang]; window.speechSynthesis.cancel(); window.speechSynthesis.speak(u); };
  const send = async (text) => {
    if (!text?.trim()) return;
    const r = await api('/parse/voice', { method: 'POST', body: { lang: vlang, state: s, text } });
    setS(r.state); setSample(r.sample); setTyped('');
    const f = r.state.fields;
    setForm((x) => ({ ...x, source: 'voice', ...Object.fromEntries(Object.entries(f).filter(([, v]) => v != null)) }));
    say(r.state.chat.at(-1)[1]);
  };
  const listen = () => {
    if (!SR) { toast(t('Voice input needs Chrome or Edge. Type your answer instead.'), '🎤'); return; }
    if (listening) { rec.current?.stop(); return; }
    const r = new SR(); r.lang = STT[vlang]; r.interimResults = false; r.maxAlternatives = 1;
    r.onresult = (e) => send(e.results[0][0].transcript);
    r.onerror = (e) => toast(e.error === 'not-allowed' ? t('Allow microphone access to use voice.') : t("Couldn't hear that. Try again or type it."), '⚠️');
    r.onend = () => setListening(false);
    rec.current = r; setListening(true); r.start();
  };
  const keep = form ? form.earned - form.petrol - form.food - form.repairs - form.other : 0;
  const save = async () => {
    setBusy(true);
    try {
      const r = await api('/entries', { method: 'POST', body: form });
      setResult(r);
      if (r.advice?.kind === 'save' || r.advice?.kind === 'free') confetti({ particleCount: 90, spread: 70, origin: { y: 0.7 }, colors: ['#F2A541', '#1E9E62', '#3FA7C9'] });
      toast(t('Saved {d}', { d: form.date }), '✅'); changed();
      setForm(blank(user?.is_demo ? addDay(form.date, 1) : form.date)); startVoice();
    } catch (e) { toast(e.message, '⚠️'); } finally { setBusy(false); }
  };
  if (!form) return <PageHead title={t('Add earnings')} />;
  const F = (k, label, step = 10) => (
    <div className="field" style={{ marginBottom: 10 }}><label>{t(label)}</label>
      <input className="input" type="number" min="0" step={step} value={form[k]} onChange={(e) => setForm({ ...form, [k]: Number(e.target.value) })} /></div>);
  const ra = result && adviceText(result.advice, t);
  return (
    <>
      <PageHead title={t('Add earnings')} purpose={t('Log a day by speaking, typing, or pasting your bank SMS. Everything fills the same form.')} />
      {user?.is_demo ? <div style={{ marginBottom: 16 }}><DemoBar /></div> : null}
      <AnimatePresence>{result && (
        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="card good" style={{ marginBottom: 16, display: 'flex', gap: 14, alignItems: 'center' }}>
          <div style={{ fontSize: 34 }}>{result.advice?.icon}</div><div style={{ flex: 1 }}><b style={{ fontSize: 18 }}>{ra.title}</b><div className="muted">{ra.body}</div></div>
          <div style={{ textAlign: 'right' }}><div className="muted small">{t('Reserve')}</div><b style={{ fontSize: 20 }}>{rs(result.reserve.balance)}</b></div>
          <button className="btn gh sm" onClick={() => setResult(null)}>✕</button></motion.div>)}</AnimatePresence>

      <div className="grid g2" style={{ alignItems: 'start' }}>
        <Card i={0} style={{ border: '1.5px solid #BFDDE5' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><div className="h2">🎤 {t('Voice entry')}</div><span className="chip amber">{t('Quickest')}</span></div>
          <div className="muted" style={{ margin: '4px 0 12px' }}>{t('Speak your day. The app asks about anything missing and fills the form.')}</div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 10 }}><span className="small muted">{t('Speak in')}</span>
            <div className="seg">{[['kn', 'ಕನ್ನಡ'], ['hi', 'हिन्दी'], ['en', 'English']].map(([c, l]) => <button key={c} className={vlang === c ? 'on' : ''} onClick={() => setVlang(c)}>{l}</button>)}</div>
            <div style={{ flex: 1 }} /><button className="iconbtn" onClick={() => setSpeak(!speak)} title={t('Read questions aloud')}>{speak ? <Volume2 size={17} /> : <VolumeX size={17} />}</button>
            <button className="iconbtn" onClick={() => startVoice()} title={t('Start over')}><RotateCcw size={17} /></button></div>
          <div style={{ background: '#F7FBFC', borderRadius: 16, padding: '6px 12px', maxHeight: 300, overflowY: 'auto' }}>
            <AnimatePresence initial={false}>{s?.chat.map(([who, txt], i) => (
              <motion.div key={i} className={`bubble ${who}`} initial={{ opacity: 0, y: 8, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }}>{who === 'bot' ? '🔊 ' : ''}{txt}</motion.div>))}</AnimatePresence>
            <div ref={chatEnd} /></div>
          {s && !s.done ? (<>
            <div style={{ textAlign: 'center', margin: '18px 0 10px' }}>
              <button className={`mic ${listening ? 'live' : ''}`} onClick={listen} aria-label={t('Tap and speak')}><Mic size={44} color="#0B2230" /></button>
              <div className="muted small" style={{ marginTop: 8 }}>{listening ? t('Listening…') : t('Tap and speak')}</div></div>
            <div style={{ display: 'flex', gap: 8 }}><input className="input" value={typed} placeholder={sample || t("Or type what you'd say")} onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send(typed)} />
              <button className="btn pri" onClick={() => send(typed)}><Send size={16} /></button></div>
            {sample && <button className="btn gh sm block" style={{ marginTop: 8 }} onClick={() => send(sample)}>▶ {t('Use a sample answer (demo)')}</button>}
          </>) : s && <div className="card good" style={{ padding: 12, marginTop: 12 }}>✅ {t('All filled in. Check the form and press Save.')}</div>}
        </Card>

        <Card i={1}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><div className="h2">⌨️ {t('Manual entry')}</div>
            <span className={`chip ${form.source === 'voice' ? 'amber' : form.source === 'sms' ? 'green' : 'grey'}`}>{form.source === 'voice' ? t('Filled by voice') : form.source === 'sms' ? t('Filled from SMS') : t('Type it in')}</span></div>
          <div className="grid g2" style={{ marginTop: 10 }}>
            <div className="field" style={{ marginBottom: 10 }}><label>{t('Date')}</label><input className="input" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></div>
            {F('hours', 'Hours worked', 0.5)}{F('earned', 'Total earned (₹) · incl. surge & tips', 50)}{F('orders', 'Orders delivered (optional)', 1)}</div>
          <div className="lbl" style={{ marginTop: 4 }}>{t('Today’s expenses (₹)')}</div>
          <div className="grid g4">{F('petrol', '⛽ Petrol')}{F('food', '🍚 Food')}{F('repairs', '🔧 Repairs')}{F('other', '➕ Other')}</div>
          <motion.div layout style={{ background: '#F2FBF6', borderRadius: 14, padding: '14px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '6px 0 14px' }}>
            <span>{t('You keep today')}</span><motion.b key={keep} initial={{ scale: 1.2 }} animate={{ scale: 1 }} style={{ fontSize: 26, color: keep >= 0 ? 'var(--green)' : 'var(--red)' }}>{rs(keep)}</motion.b></motion.div>
          {d && <div className="muted small" style={{ marginBottom: 12 }}>{t('Your daily need is about {x}.', { x: rs(d.need.total / 7) })} {keep >= d.need.total / 7 ? t('A good day: the extra goes to your reserve.') : keep > 0 ? t('Below your daily need: the reserve covers the gap.') : ''}</div>}
          <button className="btn pri block" onClick={save} disabled={busy}><Check size={18} /> {busy ? t('Saving…') : t('Save this day')}</button>
          <div className="muted small" style={{ marginTop: 8 }}>{t('Made a mistake? Edit any day in Log history. Log days off too (as ₹0).')}</div>
        </Card>
      </div>
      <SmsImport onFill={(f) => setForm((x) => ({ ...x, ...f, source: 'sms' }))} date={form.date} />
    </>
  );
}

function SmsImport({ onFill, date }) {
  const { t } = useT(); const toast = useToast();
  const [text, setText] = useState(''); const [items, setItems] = useState(null);
  const parse = async (txt = text) => { const r = await api('/parse/sms', { method: 'POST', body: { text: txt, date } }); setItems(r.items); };
  const loadSample = async () => { const r = await api('/parse/sms-sample'); setText(r.text); parse(r.text); };
  const use = () => {
    const ok = items.filter((x) => x.ok && x.work && x.date === date);
    if (!ok.length) { toast(t('No work earnings or costs found for {d}.', { d: date }), 'ℹ️'); return; }
    const f = { earned: 0, petrol: 0, food: 0, repairs: 0, other: 0 };
    for (const x of ok) { if (x.kind === 'credit') f.earned += x.amount; else f[x.category] += x.amount; }
    onFill(f); toast(t('Form filled from {n} messages', { n: ok.length }), '📩');
  };
  return (
    <Card i={2} style={{ marginTop: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <div><div className="h2"><MessageSquareText size={19} style={{ verticalAlign: -3 }} /> {t('Paste bank / UPI SMS')}</div><div className="muted">{t('Paste payout and UPI messages. We pick out amounts, dates and categories with pattern matching. Nothing is sent anywhere else.')}</div></div>
        <button className="btn gh sm" onClick={loadSample}>{t('Try sample messages')}</button></div>
      <div className="grid g2" style={{ marginTop: 12 }}>
        <textarea className="input" rows={7} value={text} onChange={(e) => setText(e.target.value)} placeholder="Rs.1,450.00 credited to A/c XX4821 on 14-06-25 by SWIGGY payout…" />
        <div>{items ? (<>
          <table className="t"><thead><tr><th>{t('Date')}</th><th>{t('Type')}</th><th>{t('Amount')}</th><th>{t('Category')}</th></tr></thead><tbody>
            {items.map((x, i) => x.ok ? <tr key={i}><td>{x.date}</td><td><span className={`chip ${x.kind === 'credit' ? 'green' : 'red'}`}>{x.kind === 'credit' ? t('Credit') : t('Debit')}</span></td><td><b>{rs(x.amount)}</b></td>
              <td>{x.kind === 'credit' ? (x.platform || t('Earnings')) : t(x.category)}{!x.work && <span className="muted small"> · {t('not work')}</span>}</td></tr>
              : <tr key={i}><td colSpan={4} className="muted small">{t('Not understood:')} {x.text.slice(0, 60)}…</td></tr>)}</tbody></table>
          <button className="btn pri sm" style={{ marginTop: 10 }} onClick={use}>{t('Fill the form for {d}', { d: date })}</button></>)
          : <div className="muted" style={{ padding: 20, textAlign: 'center' }}>{t('Results appear here.')}<br /><button className="btn gh sm" style={{ marginTop: 10 }} onClick={() => parse()} disabled={!text.trim()}>{t('Read messages')}</button></div>}</div>
      </div>
    </Card>
  );
}
