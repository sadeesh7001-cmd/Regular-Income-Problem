import { useState, useMemo } from 'react';
import { Link, useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, ArrowLeft, ArrowRight, Plus, Trash2 } from 'lucide-react';
import confetti from 'canvas-confetti';
import { api, rs } from '../api.js';
import { useAuth } from '../App.jsx';
import { useT, LANGS } from '../i18n.jsx';
import { Rain } from '../components/ui.jsx';

const ZONES = ['Koramangala', 'HSR Layout', 'BTM Layout', 'Indiranagar', 'Whitefield', 'Electronic City', 'Jayanagar', 'Marathahalli', 'Hebbal', 'Yelahanka', 'Other'];
const APPS = ['Swiggy', 'Zomato', 'Zepto', 'Blinkit', 'Uber', 'Rapido', 'Other'];
const VEH = [['petrol_bike', '🏍️', 'Petrol bike', 'Own or EMI'], ['ev_rental', '⚡', 'Rented EV', 'Daily rent'], ['bicycle', '🚲', 'Bicycle', 'No fuel']];
const FREQ = [['monthly', 'Monthly'], ['weekly', 'Weekly'], ['every_28_days', 'Every 28 days'], ['june_december', 'Twice a year (Jun & Dec)']];
const PER_WEEK = { monthly: 12 / 52, weekly: 1, every_28_days: 0.25, june_december: 2 / 52 };
const RX = { email: /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/, mobile: /^(?:\+?91[-\s]?)?[6-9]\d{9}$/, password: /^(?=.*[A-Za-z])(?=.*\d).{8,}$/ };

function Shell({ children, step, steps, title, sub }) {
  const { t, lang, setLang } = useT();
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(300px, 380px) 1fr', minHeight: '100vh' }} className="auth-grid">
      <div className="hero" style={{ padding: '30px 34px' }}><Rain n={45} />
        <div style={{ position: 'relative' }}>
          <Link to="/" className="logo" style={{ color: '#fff' }}>☂️ monsoon<b>-</b>wallet</Link>
          <div style={{ fontSize: 27, fontWeight: 800, margin: '44px 0 6px' }}>{title}</div><div style={{ opacity: 0.75, marginBottom: 30 }}>{sub}</div>
          {steps && steps.map((s, i) => (
            <div key={s} style={{ display: 'flex', gap: 14, marginBottom: 6 }}>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <motion.div animate={{ scale: i === step ? 1.08 : 1 }} style={{ width: 34, height: 34, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800,
                  background: i < step ? 'var(--green)' : i === step ? 'var(--amber)' : 'rgba(255,255,255,.12)', color: i === step ? 'var(--navy)' : '#fff', boxShadow: i === step ? '0 0 0 5px rgba(242,165,65,.25)' : 'none' }}>
                  {i < step ? <Check size={17} /> : i + 1}</motion.div>
                {i < steps.length - 1 && <div style={{ width: 2, height: 34, background: i < step ? 'var(--green)' : 'rgba(255,255,255,.18)' }} />}
              </div>
              <div style={{ paddingTop: 6, fontWeight: 700, opacity: i <= step ? 1 : 0.55 }}>{t(s)}</div>
            </div>))}
          <div style={{ marginTop: 34, background: 'rgba(255,255,255,.1)', borderRadius: 16, padding: 16, fontSize: 13.5, lineHeight: 1.6 }}>🔒 {t('We never ask for Aadhaar, bank passwords or card numbers.')}</div>
        </div>
      </div>
      <div style={{ padding: '28px 48px', maxWidth: 1000 }}>
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 20 }}><div className="seg">{LANGS.map(([c, l]) => <button key={c} className={lang === c ? 'on' : ''} onClick={() => setLang(c)}>{l}</button>)}</div></div>
        {children}
      </div>
      <style>{`@media (max-width: 800px) { .auth-grid { grid-template-columns: 1fr !important; } .auth-grid > div:first-child { display: none; } .auth-grid > div:last-child { padding: 20px !important; } }`}</style>
    </div>
  );
}

function GoogleBtn({ label }) {
  const { google } = useAuth(); const { t } = useT();
  return (
    <a href={google ? '/api/auth/google' : undefined} onClick={(e) => { if (!google) { e.preventDefault(); alert(t('Google sign-in is not set up on this server yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to .env (see README).')); } }}
      className="btn gh block" style={{ gap: 10 }}>
      <svg width="18" height="18" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
      {t(label)}</a>
  );
}

export function Login() {
  const { t, lang } = useT(); const { refresh } = useAuth();
  const nav = useNavigate(), loc = useLocation(); const [q] = useSearchParams();
  const [f, setF] = useState({ email: '', password: '' }); const [err, setErr] = useState(q.get('error') ? t('Google sign-in did not work. Please try again.') : ''); const [busy, setBusy] = useState(false);
  const submit = async (e) => { e.preventDefault(); setBusy(true); setErr('');
    try { await api('/auth/login', { method: 'POST', body: f }); await refresh(); nav(loc.state?.from || '/app'); } catch (x) { setErr(x.message); } finally { setBusy(false); } };
  const demo = async () => { setBusy(true); await api('/auth/demo', { method: 'POST', body: { language: lang } }); await refresh(); nav('/app'); };
  return (
    <Shell title={t('Welcome back')} sub={t('Log in to your wallet')}>
      <motion.form onSubmit={submit} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} style={{ maxWidth: 440, margin: '30px auto' }}>
        <div className="h1" style={{ marginBottom: 6 }}>{t('Log in')}</div><div className="purpose">{t('Use your email or mobile number.')}</div>
        <GoogleBtn label="Continue with Google" />
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '18px 0', color: 'var(--muted)', fontSize: 13 }}><div style={{ flex: 1, height: 1, background: 'var(--line)' }} />{t('or')}<div style={{ flex: 1, height: 1, background: 'var(--line)' }} /></div>
        <div className="field"><label>{t('Email or mobile number')}</label><input className="input" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} autoComplete="username" required /></div>
        <div className="field"><label>{t('Password')}</label><input className="input" type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} autoComplete="current-password" required /></div>
        <AnimatePresence>{err && <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0 }} className="card bad" style={{ padding: 12, marginBottom: 12, fontSize: 14 }}>{err}</motion.div>}</AnimatePresence>
        <button className="btn pri block" disabled={busy}>{busy ? t('Logging in…') : t('Log in')}</button>
        <div style={{ display: 'flex', gap: 10, marginTop: 12 }}><Link to="/signup" className="btn gh" style={{ flex: 1 }}>{t('Create an account')}</Link>
          <button type="button" className="btn gh" style={{ flex: 1 }} onClick={demo}>▶ {t('Try the demo')}</button></div>
      </motion.form>
    </Shell>
  );
}

function WorkStep({ f, set, t }) {
  const days = f.days || [false, true, true, true, true, true, true];
  return (<>
    <div className="h1">{t('Tell us about your work')}</div><div className="purpose">{t('This helps us predict your busy and slow days and months.')}</div>
    <div className="field"><label>{t('Where do you usually work?')}</label><div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>{ZONES.map((z) => <button type="button" key={z} className={`pick ${f.zone === z ? 'on' : ''}`} onClick={() => set({ zone: z })}>{f.zone === z ? '📍 ' : ''}{z}</button>)}</div></div>
    <div className="field"><label>{t('Which apps do you work on?')}</label><div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>{APPS.map((a) => { const on = f.platforms.includes(a);
      return <button type="button" key={a} className={`pick ${on ? 'on' : ''}`} onClick={() => set({ platforms: on ? f.platforms.filter((x) => x !== a) : [...f.platforms, a] })}>{on ? '✓ ' : ''}{a}</button>; })}</div></div>
    <div className="field"><label>{t('Your vehicle')}</label><div className="grid g3">{VEH.map(([k, i, n, s]) => (
      <motion.button whileHover={{ y: -3 }} type="button" key={k} className="card" onClick={() => set({ vehicle: k })} style={{ textAlign: 'center', cursor: 'pointer', padding: 16, ...(f.vehicle === k ? { border: '2px solid var(--teal)', background: '#F2FAFB' } : {}) }}>
        <div style={{ fontSize: 32 }}>{i}</div><b>{t(n)}</b><div className="muted small">{t(s)}</div></motion.button>))}</div></div>
    <div className="field"><label>{t('Days you usually work')}</label><div style={{ display: 'flex', gap: 6 }}>{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
      <button type="button" key={i} onClick={() => { const n = [...days]; n[i] = !n[i]; set({ days: n, work_days: n.filter(Boolean).length || 1 }); }}
        style={{ width: 44, height: 44, borderRadius: 12, border: 'none', fontWeight: 800, cursor: 'pointer', background: days[i] ? 'var(--teal)' : '#F1F6F8', color: days[i] ? '#fff' : 'var(--muted)' }}>{d}</button>))}</div></div>
    <div className="field"><label>{t('Hours a day')} <b className="teal" style={{ marginLeft: 8 }}>{f.planned_hours} h</b></label>
      <input type="range" min="2" max="14" step="0.5" value={f.planned_hours} onChange={(e) => set({ planned_hours: Number(e.target.value) })} style={{ accentColor: 'var(--teal)' }} /></div>
  </>);
}

function MoneyStep({ f, set, t }) {
  const billsWk = f.bills.reduce((s, b) => s + (Number(b.amount) || 0) * PER_WEEK[b.frequency], 0);
  const need = Math.round(billsWk + Number(f.living_costs || 0));
  const upd = (i, k, v) => set({ bills: f.bills.map((b, j) => (j === i ? { ...b, [k]: v } : b)) });
  return (<div className="grid main-side">
    <div>
      <div className="h1">{t('Your money and bills')}</div><div className="purpose">{t('Rough numbers are fine. You can change them any time.')}</div>
      <div className="grid g3">
        {[['starting_savings', 'Savings you have now (₹)'], ['living_costs', 'Food & household per week (₹)'], ['debt', 'Money you owe lenders (₹)']].map(([k, l]) => (
          <div className="field" key={k}><label>{t(l)}</label><input className="input" type="number" min="0" value={f[k]} onChange={(e) => set({ [k]: e.target.value })} /></div>))}
      </div>
      <div className="field"><label>{t('Your bills')}</label>
        {f.bills.map((b, i) => (
          <motion.div layout key={i} style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr 1.4fr .8fr auto', gap: 8, marginBottom: 8 }}>
            <input className="input" placeholder={t('Bill')} value={b.name} onChange={(e) => upd(i, 'name', e.target.value)} />
            <input className="input" type="number" placeholder="₹" value={b.amount} onChange={(e) => upd(i, 'amount', e.target.value)} />
            <select className="input" value={b.frequency} onChange={(e) => upd(i, 'frequency', e.target.value)}>{FREQ.map(([k, l]) => <option key={k} value={k}>{t(l)}</option>)}</select>
            <input className="input" type="number" min="1" max="31" title={t('Due day')} value={b.due_day} onChange={(e) => upd(i, 'due_day', e.target.value)} />
            <button type="button" className="iconbtn" onClick={() => set({ bills: f.bills.filter((_, j) => j !== i) })}><Trash2 size={16} /></button>
          </motion.div>))}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>{['Rent', 'Bike EMI', 'Phone recharge', 'School fees', 'Loan EMI', 'Insurance', 'Money sent home', 'Other'].map((n) => (
          <button type="button" key={n} className="pick" style={{ fontSize: 13 }} onClick={() => set({ bills: [...f.bills, { name: n, amount: '', frequency: 'monthly', due_day: 5 }] })}><Plus size={14} /> {t(n)}</button>))}</div>
      </div>
    </div>
    <div className="card dark" style={{ position: 'sticky', top: 20 }}>
      <div className="lbl">👀 {t('Live preview')}</div><div className="muted" style={{ marginTop: 8 }}>{t('You need every week')}</div>
      <div className="huge">{rs(need)}</div>
      <div style={{ display: 'flex', height: 12, borderRadius: 6, overflow: 'hidden', margin: '10px 0' }}><div style={{ flex: billsWk || 0.01, background: 'var(--amber)' }} /><div style={{ flex: Number(f.living_costs) || 0.01, background: '#8CD6EB' }} /></div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}><span>🟧 {t('Bills')} {rs(billsWk)}</span><span>🟦 {t('Food & home')} {rs(f.living_costs)}</span></div>
      <div className="muted" style={{ marginTop: 14, lineHeight: 1.5 }}>{t('About {x} a month. After you log a few weeks we will show which months look lean.', { x: rs(need / 7 * 30.4) })}</div>
    </div>
  </div>);
}

const blankBills = [{ name: 'Rent', amount: 6000, frequency: 'monthly', due_day: 5 }, { name: 'Bike EMI', amount: 3200, frequency: 'monthly', due_day: 7 }, { name: 'Phone recharge', amount: 299, frequency: 'every_28_days', due_day: 1 }];

export function Signup() {
  const { t, lang, setLang } = useT(); const { refresh } = useAuth(); const nav = useNavigate();
  const [step, setStep] = useState(0); const [err, setErr] = useState({}); const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ name: '', email: '', mobile: '', password: '', zone: 'Koramangala', platforms: ['Swiggy'], vehicle: 'petrol_bike', work_days: 6, planned_hours: 9,
    starting_savings: 2000, living_costs: 2500, debt: 0, cycle_day: 1, bills: blankBills });
  const set = (p) => setF((x) => ({ ...x, ...p }));
  const check0 = () => { const e = {};
    if (!f.name.trim()) e.name = t('Please enter your name.');
    if (!RX.email.test(f.email)) e.email = t('Please enter a valid email address.');
    if (f.mobile && !RX.mobile.test(f.mobile.replace(/\s/g, ''))) e.mobile = t('Please enter a valid 10-digit mobile number.');
    if (!RX.password.test(f.password)) e.password = t('At least 8 characters, with a letter and a number.');
    setErr(e); return !Object.keys(e).length; };
  const submit = async () => { setBusy(true);
    try { await api('/auth/signup', { method: 'POST', body: { ...f, language: lang, bills: f.bills.filter((b) => b.name && Number(b.amount) > 0) } }); await refresh(); setStep(3);
      confetti({ particleCount: 140, spread: 80, origin: { y: 0.6 }, colors: ['#12707A', '#F2A541', '#3FA7C9', '#1E9E62'] }); }
    catch (x) { setErr({ [x.data?.field || 'form']: x.message }); if (['email', 'password', 'name', 'mobile'].includes(x.data?.field)) setStep(0); } finally { setBusy(false); } };
  const steps = ['You', 'Your work', 'Money & bills', 'All set'];
  const Field = ({ k, label, type = 'text', ph, ac }) => (<div className="field"><label>{t(label)}</label>
    <input className={`input ${err[k] ? 'err' : ''}`} type={type} value={f[k]} placeholder={ph} autoComplete={ac} onChange={(e) => set({ [k]: e.target.value })} />{err[k] && <span className="err-text">{err[k]}</span>}</div>);
  return (
    <Shell step={step} steps={steps} title={t('Create your account')} sub={t('About 2 minutes · step {n} of 4', { n: step + 1 })}>
      <AnimatePresence mode="wait">
        <motion.div key={step} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} transition={{ duration: 0.25 }}>
          {step === 0 && (<div style={{ maxWidth: 560 }}>
            <div className="h1">{t("Let's start with you")}</div><div className="purpose">{t('So we know who you are and can keep your account safe.')}</div>
            <div className="field"><label>{t('Choose your language')}</label><div className="grid g3">{[['kn', 'ಕನ್ನಡ', 'ಇಂದಿನ ಸಲಹೆ'], ['hi', 'हिन्दी', 'आज की सलाह'], ['en', 'English', "Today's advice"]].map(([c, n, s]) => (
              <button type="button" key={c} className="card" onClick={() => setLang(c)} style={{ padding: '14px 16px', textAlign: 'left', cursor: 'pointer', ...(lang === c ? { border: '2px solid var(--teal)', background: '#F2FAFB' } : {}) }}>
                <b style={{ fontSize: 17 }}>{n}</b> {lang === c && <Check size={16} color="var(--teal)" />}<div className="muted small">{s}</div></button>))}</div></div>
            <GoogleBtn label="Sign up with Google" /><div style={{ height: 14 }} />
            {Field({ k: 'name', label: 'Your name', ac: 'name' })}
            <div className="grid g2">{Field({ k: 'email', label: 'Email', type: 'email', ac: 'email' })}{Field({ k: 'mobile', label: 'Mobile number (optional)', ph: '98450 12345', ac: 'tel' })}</div>
            {Field({ k: 'password', label: 'Choose a password', type: 'password', ac: 'new-password' })}
            <div className="muted small" style={{ marginTop: -6, marginBottom: 14 }}>{t("Don't use your bank or UPI PIN.")}</div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><Link to="/login" className="btn gh">{t('Back to log in')}</Link>
              <button className="btn pri" onClick={() => check0() && setStep(1)}>{t('Next: your work')} <ArrowRight size={17} /></button></div>
          </div>)}
          {step === 1 && (<div style={{ maxWidth: 720 }}><WorkStep f={f} set={set} t={t} />
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><button className="btn gh" onClick={() => setStep(0)}><ArrowLeft size={17} /> {t('Back')}</button>
              <button className="btn pri" onClick={() => setStep(2)}>{t('Next: money & bills')} <ArrowRight size={17} /></button></div></div>)}
          {step === 2 && (<><MoneyStep f={f} set={set} t={t} />
            {err.form && <div className="card bad" style={{ padding: 12, margin: '10px 0' }}>{err.form}</div>}
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 16 }}><button className="btn gh" onClick={() => setStep(1)}><ArrowLeft size={17} /> {t('Back')}</button>
              <button className="btn pri" onClick={submit} disabled={busy}>{busy ? t('Creating…') : t('Create my account')} <Check size={17} /></button></div></>)}
          {step === 3 && (<div style={{ maxWidth: 620, textAlign: 'center', margin: '20px auto' }}>
            <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 200 }} style={{ width: 100, height: 100, borderRadius: '50%', background: '#D9F5E7', margin: '0 auto', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 48 }}>🎉</motion.div>
            <div className="h1" style={{ marginTop: 18 }}>{t("You're all set, {name}!", { name: f.name.split(' ')[0] })}</div>
            <div className="purpose">{t("Log your days and we'll show which months look lean and how much to save before them.")}</div>
            <div className="card warn" style={{ textAlign: 'left', display: 'flex', gap: 14, alignItems: 'center' }}><div style={{ fontSize: 34 }}>🎤</div><div><b>{t('Log your first day now')}</b><div className="muted">{t('Speak, type, or paste your bank SMS.')}</div></div></div>
            <div style={{ display: 'flex', gap: 12, marginTop: 20 }}><button className="btn pri" style={{ flex: 2 }} onClick={() => nav('/app/add')}>🎤 {t("Add today's earnings")}</button>
              <button className="btn gh" style={{ flex: 1 }} onClick={() => nav('/app')}>{t('Go to Home')}</button></div>
          </div>)}
        </motion.div>
      </AnimatePresence>
    </Shell>
  );
}

export function Onboarding() {
  const { t } = useT(); const { user, setUser } = useAuth(); const nav = useNavigate();
  const [step, setStep] = useState(1); const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ zone: 'Koramangala', platforms: ['Swiggy'], vehicle: 'petrol_bike', work_days: 6, planned_hours: 9, starting_savings: 2000, living_costs: 2500, debt: 0, bills: blankBills });
  const set = (p) => setF((x) => ({ ...x, ...p }));
  const finish = async () => { setBusy(true); const r = await api('/auth/me', { method: 'PUT', body: { ...f, onboarded: 1, bills: f.bills.filter((b) => b.name && Number(b.amount) > 0) } }); setUser(r.user);
    confetti({ particleCount: 120, spread: 70, origin: { y: 0.6 } }); nav('/app/add'); };
  if (!user) return null;
  return (
    <Shell step={step} steps={['You', 'Your work', 'Money & bills', 'All set']} title={t('Welcome, {name}!', { name: user.name.split(' ')[0] })} sub={t('Signed in with Google. Two quick steps left.')}>
      <AnimatePresence mode="wait"><motion.div key={step} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }}>
        {step === 1 ? (<div style={{ maxWidth: 720 }}><WorkStep f={f} set={set} t={t} /><div style={{ textAlign: 'right' }}><button className="btn pri" onClick={() => setStep(2)}>{t('Next: money & bills')} <ArrowRight size={17} /></button></div></div>)
          : (<><MoneyStep f={f} set={set} t={t} /><div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 16 }}><button className="btn gh" onClick={() => setStep(1)}><ArrowLeft size={17} /> {t('Back')}</button>
            <button className="btn pri" onClick={finish} disabled={busy}>{t('Finish')} <Check size={17} /></button></div></>)}
      </motion.div></AnimatePresence>
    </Shell>
  );
}
