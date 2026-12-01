import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, useScroll, useTransform } from 'framer-motion';
import { CloudRain, Receipt, LifeBuoy, Mic, Gauge, CalendarClock, ShieldCheck, Languages, Mail, ArrowRight, Play } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../App.jsx';
import { useT, LANGS } from '../i18n.jsx';
import { Rain, Num } from '../components/ui.jsx';

const MONTHS = [['Jan', 0.85], ['Feb', 1.02], ['Mar', 1.06], ['Apr', 1.08], ['May', 1.14], ['Jun', 1.04], ['Jul', 0.91], ['Aug', 1.01], ['Sep', 1.02], ['Oct', 1.16], ['Nov', 0.85], ['Dec', 0.88]];

export default function Landing() {
  const { t, lang, setLang } = useT();
  const { user, refresh } = useAuth();
  const nav = useNavigate();
  const [busy, setBusy] = useState(false);
  const { scrollY } = useScroll();
  const phoneY = useTransform(scrollY, [0, 600], [0, -60]);
  const demo = async () => { setBusy(true); try { await api('/auth/demo', { method: 'POST', body: { language: lang } }); await refresh(); nav('/app'); } finally { setBusy(false); } };

  const features = [
    [Gauge, 'See lean months coming', 'A 12-month outlook from your own earnings, the season, festivals and weather marks the months that will fall short.'],
    [LifeBuoy, 'A reserve sized to your lean months', 'Not a generic "save 3 months". The target is exactly what your predicted lean months will be short, plus a small cushion.'],
    [CloudRain, 'Harvest in good months', 'On good days the app tells you how much to set aside, so the reserve is full before the first lean month arrives.'],
    [Receipt, 'Bills that never bounce', 'Rent, EMI and recharges are collected a little every day. Short? Top them up from the reserve in one tap.'],
    [Mic, 'Just say it', 'Log your day by voice in Kannada, Hindi or English. The app asks what you spent and on what.'],
    [ShieldCheck, 'Stability you can measure', 'A month is stable when bills are paid without borrowing and the reserve never runs empty. We count it every month.'],
    [CalendarClock, 'Real weather and holidays', 'Live Open-Meteo weather and the Karnataka holiday calendar feed every prediction. Sync bill dates to Google Calendar.'],
    [Mail, 'Alerts before trouble', 'Email and in-app alerts for bills due, lean months ahead and when the reserve is ready.'],
    [Languages, 'Kannada · हिन्दी · English', 'The whole app, and voice entry, in your language.'],
  ];
  return (
    <div>
      <section className="hero" style={{ paddingBottom: 90 }}>
        <Rain n={90} />
        <div className="container" style={{ position: 'relative' }}>
          <div style={{ display: 'flex', alignItems: 'center', height: 76, gap: 20 }}>
            <div className="logo" style={{ color: '#fff' }}>☂️ monsoon<b>-</b>wallet</div>
            <div style={{ flex: 1 }} />
            <a href="#how" style={{ opacity: 0.85 }} className="hide-sm">{t('How it works')}</a>
            <a href="#features" style={{ opacity: 0.85 }} className="hide-sm">{t('Features')}</a>
            <div className="seg" style={{ background: 'rgba(255,255,255,.12)' }}>{LANGS.map(([c, l]) => <button key={c} onClick={() => setLang(c)} style={{ color: lang === c ? 'var(--navy)' : 'rgba(255,255,255,.8)', background: lang === c ? '#fff' : 'none' }}>{l}</button>)}</div>
            {user ? <Link to="/app" className="btn glass sm">{t('Open app')}</Link> : <Link to="/login" className="btn glass sm">{t('Log in')}</Link>}
          </div>
          <div className="grid g2" style={{ alignItems: 'center', marginTop: 50, gap: 40 }}>
            <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7 }}>
              <span className="tag">🛵 {t('For gig workers with irregular income · Bengaluru')}</span>
              <h1 style={{ fontSize: 'clamp(40px, 5.4vw, 62px)', fontWeight: 800, letterSpacing: -2, lineHeight: 1.04, margin: '20px 0' }}>
                {t('Your year has enough.')}<br /><span className="gradtext">{t('Your lean months will too.')}</span></h1>
              <p style={{ fontSize: 19, opacity: 0.86, lineHeight: 1.55, maxWidth: 560 }}>{t('Gig income swings from month to month. monsoon-wallet predicts your lean months, tells you how much to save in the good ones, and keeps every bill paid, without a moneylender.')}</p>
              <div style={{ display: 'flex', gap: 12, marginTop: 30, flexWrap: 'wrap' }}>
                <Link to="/signup" className="btn amb" style={{ padding: '16px 26px', fontSize: 16 }}>{t('Create free account')} <ArrowRight size={18} /></Link>
                <button className="btn glass" style={{ padding: '16px 26px', fontSize: 16 }} onClick={demo} disabled={busy}><Play size={17} /> {busy ? t('Opening…') : t('Try the demo')}</button>
              </div>
              <div style={{ display: 'flex', gap: 22, marginTop: 26, fontSize: 14, opacity: 0.85, flexWrap: 'wrap' }}>
                <span>🔒 {t('No Aadhaar or bank passwords')}</span><span>🗣️ Kannada · हिन्दी · English</span><span>💸 {t('Free')}</span></div>
            </motion.div>
            <motion.div style={{ y: phoneY, display: 'flex', justifyContent: 'center' }} initial={{ opacity: 0, scale: 0.9, rotate: -3 }} animate={{ opacity: 1, scale: 1, rotate: 0 }} transition={{ duration: 0.8, delay: 0.15 }}>
              <Phone t={t} />
            </motion.div>
          </div>
        </div>
      </section>

      <section className="container" style={{ padding: '80px 24px 30px' }}>
        <motion.div initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.12 }} style={{ textAlign: 'center' }}>
          <div className="lbl teal" style={{ letterSpacing: 1.5, fontWeight: 800 }}>{t('THE PROBLEM')}</div>
          <div style={{ fontSize: 38, fontWeight: 800, letterSpacing: -1, margin: '6px 0 10px' }}>{t('Enough over the year. Short in the lean months.')}</div>
          <p className="muted" style={{ fontSize: 17, maxWidth: 760, margin: '0 auto' }}>{t('Riders, drivers, vendors and farmers earn on a seasonal rhythm. Rent and EMIs come every month. So people who earn enough over the year still run short in bad months, and borrow at high interest.')}</p>
        </motion.div>
        <div className="grid g2" style={{ marginTop: 36 }}>
          <YearDemo t={t} mode="without" />
          <YearDemo t={t} mode="with" />
        </div>
      </section>

      <section id="features" className="container" style={{ padding: '60px 24px' }}>
        <div style={{ textAlign: 'center', marginBottom: 30 }}><div className="lbl teal" style={{ letterSpacing: 1.5, fontWeight: 800 }}>{t('FEATURES')}</div>
          <div style={{ fontSize: 36, fontWeight: 800, letterSpacing: -1 }}>{t('Built for the months when you earn less')}</div></div>
        <div className="grid g3">{features.map(([Icon, a, b], i) => (
          <motion.div key={a} className="card hover" initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.12 }} transition={{ delay: (i % 3) * 0.08 }}>
            <div style={{ width: 50, height: 50, borderRadius: 14, background: '#E3F4F8', color: 'var(--teal)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon size={24} /></div>
            <div style={{ fontWeight: 800, fontSize: 18, margin: '14px 0 6px' }}>{t(a)}</div><div className="muted" style={{ lineHeight: 1.6 }}>{t(b)}</div></motion.div>))}</div>
      </section>

      <section id="how" className="container" style={{ padding: '20px 24px 60px' }}>
        <motion.div className="card dark" style={{ padding: 44, borderRadius: 28 }} initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.12 }}>
          <Rain n={30} />
          <div style={{ position: 'relative' }}>
            <div style={{ fontSize: 32, fontWeight: 800, marginBottom: 28 }}>{t('How it works')}</div>
            <div className="grid g4">{[['1', 'Sign up in 2 minutes', 'Your bills and weekly costs. No Aadhaar, no bank passwords.'], ['2', 'Log each day', 'Speak, type, or paste your bank SMS. 20 seconds.'],
              ['3', 'See your lean months', 'A 12-month outlook and a reserve target sized to them.'], ['4', 'Save in good months', 'Daily advice fills the reserve before the lean months arrive.']].map(([n, a, b], i) => (
              <motion.div key={n} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.12 }} transition={{ delay: i * 0.12 }} style={{ display: 'flex', gap: 14 }}>
                <div style={{ width: 44, height: 44, borderRadius: '50%', background: 'var(--amber)', color: 'var(--navy)', fontWeight: 800, fontSize: 19, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{n}</div>
                <div><div style={{ fontWeight: 800, fontSize: 17 }}>{t(a)}</div><div style={{ opacity: 0.75, fontSize: 14.5, marginTop: 4, lineHeight: 1.5 }}>{t(b)}</div></div></motion.div>))}</div>
          </div>
        </motion.div>
      </section>

      <section className="container" style={{ padding: '0 24px 40px' }}>
        <div className="card" style={{ borderRadius: 28, padding: 40, background: 'linear-gradient(135deg,#F2A541,#F7C27A)', border: 'none', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 20, flexWrap: 'wrap' }}>
          <div><div style={{ fontSize: 32, fontWeight: 800, color: 'var(--navy)', letterSpacing: -0.8 }}>{t('Saving for a rainy day, literally.')}</div>
            <div style={{ color: '#5A3F10', marginTop: 6 }}>{t("Set up takes 2 minutes. Or try Ravi's demo account first.")}</div></div>
          <div style={{ display: 'flex', gap: 12 }}><Link to="/signup" className="btn" style={{ background: 'var(--navy)', color: '#fff', padding: '16px 24px' }}>{t('Create free account')}</Link>
            <button className="btn gh" style={{ padding: '16px 24px' }} onClick={demo}>▶ {t('Try the demo')}</button></div>
        </div>
      </section>
      <div className="footer">☂️ monsoon-wallet · Team Quantum Leapers · The Big Hack 2.0 · {t('Prototype · demo data is synthetic')}</div>
    </div>
  );
}

function Phone({ t }) {
  return (
    <div style={{ width: 340, background: '#fff', borderRadius: 36, padding: 16, border: '8px solid #0E2A38', boxShadow: '0 30px 70px rgba(0,0,0,.4)', color: 'var(--ink)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}><b style={{ fontSize: 14 }}>☂️ monsoon-wallet</b><span className="small muted">Hi Ravi 👋</span></div>
      <div style={{ background: 'linear-gradient(135deg,#12707A,#3FA7C9)', borderRadius: 18, padding: 16, color: '#fff', display: 'flex', gap: 14, alignItems: 'center' }}>
        <div style={{ width: 54, height: 80, border: '2.5px solid #fff', borderRadius: '9px 9px 14px 14px', position: 'relative', overflow: 'hidden' }}>
          <motion.div initial={{ height: '10%' }} animate={{ height: '78%' }} transition={{ duration: 2.4, delay: 0.6, ease: 'easeOut' }} style={{ position: 'absolute', bottom: 0, left: 0, right: 0, background: '#F2A541' }} /></div>
        <div><div style={{ fontSize: 12, opacity: 0.85 }}>{t('Reserve for lean months')}</div><div style={{ fontSize: 30, fontWeight: 800 }}><Num value={12260} /></div>
          <div style={{ fontSize: 11.5, opacity: 0.85 }}>{t('78% ready for November')}</div></div>
      </div>
      <div style={{ display: 'flex', gap: 3, alignItems: 'flex-end', height: 70, margin: '14px 4px 4px' }}>{MONTHS.map(([m, v], i) => (
        <motion.div key={m} initial={{ height: 0 }} animate={{ height: `${(v - 0.6) * 130}%` }} transition={{ delay: 0.4 + i * 0.05, duration: 0.6 }}
          style={{ flex: 1, borderRadius: '4px 4px 0 0', background: v < 0.95 ? '#E36B6B' : '#9FD3E3' }} />))}</div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9.5, color: 'var(--muted)', padding: '0 2px' }}>{MONTHS.map(([m]) => <span key={m}>{m[0]}</span>)}</div>
      <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
        <div style={{ flex: 1, background: '#F2FBF6', borderRadius: 14, padding: 10 }}><div className="small muted">{t("Today's advice")}</div><b style={{ fontSize: 13, color: 'var(--green)' }}>{t('Save ₹340 today')} 💰</b></div>
        <div style={{ flex: 1, background: '#EEF8FB', borderRadius: 14, padding: 10 }}><div className="small muted">{t('Stability')}</div><b style={{ fontSize: 13 }}>11/12 {t('months')} ✅</b></div></div>
      <div style={{ marginTop: 10, background: '#F7FBFC', borderRadius: 14, padding: 10, display: 'flex', gap: 10, alignItems: 'center' }}>
        <motion.div animate={{ scale: [1, 1.12, 1] }} transition={{ repeat: Infinity, duration: 1.6 }} style={{ width: 34, height: 34, borderRadius: '50%', background: 'var(--amber)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>🎤</motion.div>
        <div style={{ fontSize: 12 }}><b>"ಇಂದು ಸಾವಿರದ ನಾನೂರು ಸಿಕ್ತು"</b><div className="muted" style={{ fontSize: 11 }}>{t('Logged ₹1,400 by voice')}</div></div></div>
    </div>
  );
}

function YearDemo({ t, mode }) {
  const need = 1.0, w = mode === 'with';
  return (
    <motion.div className="card" style={w ? { border: '2px solid var(--teal)' } : {}} initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.12 }}>
      <div className="lbl" style={{ fontWeight: 800, color: w ? 'var(--teal)' : 'var(--red)' }}>{w ? t('WITH monsoon-wallet') : t('WITHOUT monsoon-wallet')}</div>
      <div style={{ position: 'relative', height: 150, display: 'flex', gap: 6, alignItems: 'flex-end', margin: '14px 0' }}>
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: `${(need - 0.6) * 220}px`, borderTop: '2px dashed var(--navy)', zIndex: 2 }} />
        {MONTHS.map(([m, v], i) => {
          const val = w ? need : v, lean = !w && v < 0.95;
          return <motion.div key={m} initial={{ height: 0 }} whileInView={{ height: (val - 0.6) * 220 }} viewport={{ once: true, amount: 0.12 }} transition={{ delay: i * 0.05, duration: 0.6 }}
            style={{ flex: 1, borderRadius: '6px 6px 0 0', background: w ? (v < 0.95 ? 'var(--sky)' : 'var(--teal)') : lean ? '#F4B9B9' : '#CFE0E6' }} />;
        })}
      </div>
      <div className="muted">{w ? t('The same safe amount every month. Good months fill the reserve, lean months draw from it.') : t('Spend freely in good months, borrow at high interest in lean ones.')}</div>
    </motion.div>
  );
}
