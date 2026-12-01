import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { api, rs } from '../api.js';
import { useT } from '../i18n.jsx';
import { Card, PageHead, Skeleton } from '../components/ui.jsx';

const shift = (mk, n) => { const [y, m] = mk.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + n, 1)); return d.toISOString().slice(0, 7); };
const W = (s) => (new Date(s + 'T00:00:00Z').getUTCDay() + 6) % 7;

export default function Calendar() {
  const { t, monFull, dd, lang } = useT();
  const [month, setMonth] = useState(null); const [c, setC] = useState(null); const [sel, setSel] = useState(null); const [dir, setDir] = useState(1);
  useEffect(() => { api(`/calendar${month ? `?month=${month}` : ''}`).then((r) => { setC(r); if (!month) setMonth(r.month); }); }, [month]);
  if (!c) return <Skeleton h={500} />;
  const heads = { en: 'Mon Tue Wed Thu Fri Sat Sun', kn: 'ಸೋಮ ಮಂಗಳ ಬುಧ ಗುರು ಶುಕ್ರ ಶನಿ ಭಾನು', hi: 'सोम मंगल बुध गुरु शुक्र शनि रवि' }[lang].split(' ');
  const earned = c.days.reduce((a, d) => a + (d.logged ? d.actual?.net || 0 : 0), 0), toCome = c.days.reduce((a, d) => a + (d.predicted && !d.predicted.off ? d.predicted.expected : 0), 0);
  const go = (n) => { setDir(n); setC(null); setMonth(shift(month, n)); };
  const s = sel && c.days.find((d) => d.date === sel);
  return (
    <>
      <PageHead title={`${t('Calendar')} · ${monFull(c.month)} ${c.month.slice(0, 4)}`} purpose={t('What you earned each day, and what you will probably earn after today, with weather and holidays.')}
        right={<div style={{ display: 'flex', gap: 8 }}><button className="btn gh sm" onClick={() => go(-1)}><ChevronLeft size={16} /> {t('Prev')}</button><button className="btn gh sm" onClick={() => go(1)}>{t('Next')} <ChevronRight size={16} /></button></div>} />
      <div className="grid main-side">
        <Card>
          <div className="cal" style={{ marginBottom: 8 }}>{heads.map((h) => <div key={h} className="muted small" style={{ textAlign: 'center', fontWeight: 700 }}>{h}</div>)}</div>
          <AnimatePresence mode="wait"><motion.div key={c.month} className="cal" initial={{ opacity: 0, x: 30 * dir }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 * dir }}>
            {Array.from({ length: W(c.days[0].date) }).map((_, i) => <div key={'e' + i} className="day empty" />)}
            {c.days.map((d, i) => {
              const a = d.actual, p = d.predicted, isToday = d.date === c.today;
              const cls = d.logged ? (a?.saved > 0 ? 'saved' : a && a.net < c.need_daily ? 'slow' : '') : p ? 'pred' : '';
              return (
                <motion.div key={d.date} className={`day ${cls} ${isToday ? 'today' : ''}`} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: i * 0.008 }}
                  onClick={() => setSel(d.date)} style={{ cursor: 'pointer', outline: sel === d.date ? '2px solid var(--teal)' : 'none' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}><span className="muted" style={{ fontWeight: 700 }}>{Number(d.date.slice(8))}</span>
                    <span>{d.holiday ? '🪔' : ''}{d.weather?.rain_mm >= 2.5 ? (d.weather.rain_mm >= 15 ? '🌧️' : '🌦️') : ''}</span></div>
                  {d.logged ? <div style={{ fontWeight: 800, fontSize: 15, color: a?.net ? 'var(--navy)' : 'var(--muted)' }}>{a?.net ? rs(a.net) : t('Off')}</div>
                    : p ? <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--sky)' }}>{p.off ? t('Usually off') : `~${rs(p.expected)}`}</div> : d.date <= c.today ? <div className="muted small">{t('not logged')}</div> : null}
                  {a?.saved > 0 && <div className="small green" style={{ fontWeight: 700 }}>💰 +{rs(a.saved)}</div>}
                  {a?.released > 0 && <div className="small red" style={{ fontWeight: 700 }}>🛟 −{rs(a.released)}</div>}
                  {a?.borrowed > 0 && <div className="small red" style={{ fontWeight: 800 }}>⚠️ {t('borrowed')}</div>}
                </motion.div>);
            })}
          </motion.div></AnimatePresence>
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginTop: 14, fontSize: 12.5 }} className="muted">
            <span>🟩 {t('Saved to reserve')}</span><span>🟥 {t('Below daily need (reserve used)')}</span><span>▨ {t('Predicted')}</span><span>🌧️ {t('Rain (Open-Meteo)')}</span><span>🪔 {t('Holiday / festival')}</span><span style={{ color: '#B5761A' }}>◯ {t('Today')}</span></div>
        </Card>
        <div className="col">
          {s && <Card className="info"><div className="h2">{dd(s.date)}</div>
            {s.logged && s.actual && <div className="listrow"><span>{t('You kept')}</span><b>{rs(s.actual.net)}</b></div>}
            {s.actual?.saved > 0 && <div className="listrow"><span>{t('Saved to reserve')}</span><b className="green">{rs(s.actual.saved)}</b></div>}
            {s.actual?.released > 0 && <div className="listrow"><span>{t('From reserve')}</span><b className="red">{rs(s.actual.released)}</b></div>}
            {s.predicted && <div className="listrow"><span>{t('Expected')}</span><b>{s.predicted.off ? t('Usually off') : `~${rs(s.predicted.expected)}`}</b></div>}
            {s.weather && <div className="listrow"><span>{t('Weather')}</span><span>{s.weather.text} · {Math.round(s.weather.temp_max)}° · {s.weather.rain_mm} mm</span></div>}
            {s.holiday && <div className="listrow"><span>{t('Holiday')}</span><b>{s.holiday.name}</b></div>}
            {s.events.length > 0 && <div className="listrow"><span>{t('Effects')}</span><span>{s.events.map((e) => `${e.icon} ${t(e.label)} ${e.f > 1 ? '+' : ''}${Math.round((e.f - 1) * 100)}%`).join(' · ')}</span></div>}</Card>}
          <Card><div className="lbl">{t('Earned this month')}</div><div className="big">{rs(earned)}</div></Card>
          {toCome > 0 && <Card><div className="lbl">{t('Probably still to come')}</div><div className="big" style={{ color: 'var(--sky)' }}>~{rs(toCome)}</div></Card>}
          {c.outlook && <Card className={c.outlook.gap > 0 ? 'bad' : 'good'}><div className="lbl">{t('{m} outlook (slow case)', { m: monFull(c.month) })}</div><div className="big">{rs(c.outlook.slow)}</div>
            <div className="muted">{t('Need for the month: {x}', { x: rs(c.outlook.need) })}</div>{c.outlook.gap > 0 && <div className="red" style={{ fontWeight: 700, marginTop: 4 }}>{t('Lean month: about {x} short', { x: rs(c.outlook.gap) })}</div>}</Card>}
          <Card className="info small"><b>{t('Weather source')}:</b> {c.weather_error ? t('unavailable ({e})', { e: c.weather_error }) : c.weather_source}</Card>
        </div>
      </div>
    </>
  );
}
