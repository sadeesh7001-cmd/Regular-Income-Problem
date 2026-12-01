import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { api, rs } from '../api.js';
import { useT } from '../i18n.jsx';
import { Card, Num, Ring, Tank, Bar, Skeleton, PageHead, useToast } from '../components/ui.jsx';
import { WeeklyChart, YearChart } from '../components/charts.jsx';
import { adviceText, ADV_STYLE } from '../components/advice.jsx';
import { DashCtxEvent, changed } from '../components/Layout.jsx';
import { useAuth } from '../App.jsx';

export function useDashboard() {
  const [d, setD] = useState(null), [err, setErr] = useState('');
  const load = () => api('/dashboard').then(setD).catch((e) => setErr(e.message));
  useEffect(() => { load(); window.addEventListener(DashCtxEvent, load); return () => window.removeEventListener(DashCtxEvent, load); }, []);
  return { d, err, load };
}
const hourText = (h) => { const w = Math.floor(h), half = h - w >= 0.5; return (w ? String(w) : '') + (half ? '½' : '') || '½'; };

export function DemoBar({ onDone }) {
  const { t } = useT(); const toast = useToast(); const [busy, setBusy] = useState('');
  const go = async (mode) => { setBusy(mode); try { const r = await api('/demo/advance', { method: 'POST', body: { mode } }); toast(t('Demo moved to {d}', { d: r.today }), '⏩'); changed(); onDone?.(); }
    catch (e) { toast(e.message, '⚠️'); } finally { setBusy(''); } };
  return (
    <Card className="warn" style={{ padding: 14, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
      <b>🎬 {t('Demo controls')}</b><span className="muted small" style={{ flex: 1 }}>{t('Ravi is a synthetic rider. Move time forward to see the plan work.')}</span>
      {[['day', '⚡ Next day'], ['week', '⚡ Next week'], ['slow_week', '🤒 A slow week'], ['to_lean', '⏩ Jump into a lean month']].map(([m, l]) => (
        <button key={m} className={`btn sm ${m === 'to_lean' ? 'pri' : 'gh'}`} disabled={!!busy} onClick={() => go(m)}>{busy === m ? '…' : t(l)}</button>))}
    </Card>
  );
}

export default function Home() {
  const { t, dd, db, mon, monFull } = useT();
  const { user } = useAuth();
  const { d, err } = useDashboard();
  if (err) return <div className="card bad">{err}</div>;
  if (!d) return <div className="grid g4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} h={130} />)}<Skeleton h={300} style={{ gridColumn: '1/-1' }} /></div>;

  const { need, plan, reserve, stability: st, hours } = d;
  const leanNames = plan.lean_months.slice(0, 3).map(monFull).join(', ') + (plan.lean_months.length > 3 ? ` +${plan.lean_months.length - 3}` : '');
  const adv = adviceText(d.advice, t, { lean: leanNames });
  const [advCls, advCol] = ADV_STYLE[d.advice.kind] || ADV_STYLE.none;
  const cur = plan.months[0];
  const inLean = cur?.lean;
  const firstLean = plan.months.find((m) => m.lean && m.month !== cur.month) || (inLean ? cur : null);
  const leanTotal = plan.months.filter((m) => m.lean).reduce((a, m) => a + m.gap, 0);
  const lw = d.last_week;
  return (
    <>
      <PageHead title={t('Home')} purpose={inLean ? t('A lean month. Your earnings dropped, but your bills are still covered.') : t('Your weekly earnings against what you need, today’s advice, and how to get through this year’s lean months.')}
        right={<span className="chip grey">📅 {t('Today')}: {dd(d.today)} {d.today.slice(0, 4)}</span>} />
      {user?.is_demo ? <div style={{ marginBottom: 16 }}><DemoBar /></div> : null}
      {d.logged_days === 0 && (
        <Card className="info" style={{ marginBottom: 16, display: 'flex', gap: 16, alignItems: 'center' }}>
          <div style={{ fontSize: 40 }}>👋</div><div style={{ flex: 1 }}><b style={{ fontSize: 18 }}>{t('Welcome! Log your first day to get started.')}</b>
            <div className="muted">{t('Your forecast, lean-month plan and advice appear as you log your days. Log days off too.')}</div></div>
          <Link to="/app/add" className="btn pri">🎤 {t("Add today's earnings")}</Link></Card>)}

      <div className="grid g4" style={{ marginBottom: 16 }}>
        <Card i={0}><div className="lbl">🎯 {t('Weekly need')}</div><div className="big"><Num value={need.total} /></div>
          <div className="muted small">{t('{b} bills + {p} personal', { b: rs(need.billsWk), p: rs(need.personal) })}</div></Card>
        <Card i={1}><div className="lbl">💼 {t('Last week earned')}{lw ? ` · ${db(lw.week_start)}` : ''}</div><div className="big">{lw ? <Num value={lw.net} /> : '—'}</div>
          {lw && <div className={`small ${lw.net >= need.total ? 'green' : 'red'}`}>{lw.net >= need.total ? t('{x} above your need ✓', { x: rs(lw.net - need.total) }) : t('{x} below need · taken from reserve', { x: rs(need.total - lw.net) })}</div>}</Card>
        <Card i={2} className="tealg">
          <div className="lbl">🛟 {t('Reserve')}{inLean ? ` · ${t('releasing')}` : ''}</div>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}><div className="big"><Num value={reserve.balance} /></div><span className="small" style={{ opacity: 0.9 }}>{t('target {x}', { x: rs(reserve.target) })}</span></div>
          <div style={{ margin: '8px 0 6px' }}><Bar pct={reserve.readiness * 100} color="var(--amber)" h={8} /></div>
          <div className="small" style={{ opacity: 0.92 }}>{plan.lean_months.length ? t('{p}% ready for the lean months', { p: Math.round(reserve.readiness * 100) }) : t('No lean months ahead · emergency cushion')}</div>
          {reserve.borrowed > 0 && <div className="small" style={{ marginTop: 4 }}>⚠️ {t('Owed to lenders: {x}', { x: rs(reserve.borrowed) })}</div>}</Card>
        <Card i={3} style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
          <Ring value={st.stable} total={st.total || 0} size={92} label={t('months')} />
          <div><div className="lbl">📏 {t('Stability')}</div><b style={{ fontSize: 15.5 }}>{t('{a} of {b} months stable', { a: st.stable, b: st.total })}</b>
            <div className="muted small" style={{ marginTop: 3 }}>{t('Bills paid, no borrowing, reserve never empty')}</div></div></Card>
      </div>

      <div className="grid main-side">
        <div className="col">
          <div className="grid g2">
            <Card i={4} className={advCls}><div className="lbl">{t('Today’s advice')} · {dd(d.today)}</div>
              <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}><motion.div initial={{ rotate: -20, scale: 0.5 }} animate={{ rotate: 0, scale: 1 }} style={{ fontSize: 38 }}>{d.advice.icon}</motion.div>
                <div><div style={{ fontSize: 19, fontWeight: 800, color: advCol, lineHeight: 1.25 }}>{adv.title}</div><div className="muted" style={{ marginTop: 4 }}>{adv.body}</div></div></div>
              {d.advice.kind === 'none' && <Link to="/app/add" className="btn pri sm" style={{ marginTop: 12 }}>{t("Add today's earnings")}</Link>}</Card>
            <Card i={5}>
              <div className="lbl">🗓️ {inLean ? t('{m} · lean month', { m: monFull(cur.month) }) : t('{m} saving plan', { m: monFull(cur.month) })}</div>
              {inLean ? (<><div style={{ fontSize: 21, fontWeight: 800 }}>{t('{a} of {b} used', { a: rs(d.month?.released || 0), b: rs(cur.gap) })}</div>
                <div style={{ margin: '10px 0 8px' }}><Bar pct={(d.month?.released || 0) / Math.max(1, cur.gap) * 100} color="linear-gradient(90deg,#3FA7C9,#12707A)" h={12} /></div>
                <div className="muted">{t('The reserve tops you up this month. No need to borrow.')}</div></>)
                : (<><div style={{ fontSize: 21, fontWeight: 800 }}>{t('{a} of {b} saved', { a: rs(d.month?.saved || 0), b: rs(Math.max(cur.harvest, d.month?.saved || 0)) })}</div>
                <div style={{ margin: '10px 0 8px' }}><Bar pct={cur.harvest ? (d.month?.saved || 0) / cur.harvest * 100 : 100} color="linear-gradient(90deg,#12707A,#1E9E62)" h={12} /></div>
                <div className="muted">{cur.harvest ? t('All of it goes to the reserve for {m}.', { m: leanNames || t('slow months') }) : plan.readiness >= 1 ? t('Reserve is ready. Extra is yours to spend.') : t('Save on good days to build your reserve.')}</div></>)}
            </Card>
          </div>
          {d.weeks.length > 0 && <Card i={6}>
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}><div className="h2">{t('Weekly earnings')}</div>
              <div style={{ display: 'flex', gap: 14, fontSize: 12.5, flexWrap: 'wrap' }}><span><b>- - -</b> {t('Weekly need')} {rs(need.total)}</span><span><i className="dot" style={{ background: '#12707A' }} />{t('Bills & personal')}</span>
                <span><i className="dot" style={{ background: '#F2A541' }} />{t('Extra → reserve')}</span><span><i className="dot" style={{ background: '#FBD3D3', border: '1.5px dashed #D64545' }} />{t('Short')}</span></div></div>
            <WeeklyChart weeks={d.weeks} need={need.total} /></Card>}
          {d.logged_days > 0 && <Card i={7}>
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}><div className="h2">🗺️ {t('This year, month by month')}</div>
              <div style={{ display: 'flex', gap: 14, fontSize: 12.5 }}><span><b>- - -</b> {t('Monthly need')}</span><span><i className="dot" style={{ background: '#9FD3E3' }} />{t('Predicted (slow case)')}</span><span><i className="dot" style={{ background: '#E36B6B' }} />{t('Lean month')}</span></div></div>
            <YearChart months={plan.months} current={cur.month} height={210} />
            <Link to="/app/forecast" className="small teal" style={{ fontWeight: 700 }}>{t('See the full year plan →')}</Link></Card>}
        </div>

        <div className="col">
          {firstLean && (
            <Card i={4} style={{ border: '2px solid #E36B6B', background: '#FFF8F8' }}>
              <div style={{ fontSize: 12.5, fontWeight: 800, color: 'var(--red)', letterSpacing: 0.5 }}>⚠️ {inLean ? t('YOU ARE IN A LEAN MONTH') : t('LEAN MONTHS AHEAD')}</div>
              <div style={{ fontSize: 23, fontWeight: 800, lineHeight: 1.25, margin: '8px 0' }}>{leanNames}:<br />{t('{x} short', { x: rs(leanTotal) })}</div>
              <div className="muted" style={{ lineHeight: 1.55 }}>{plan.year_surplus > 0 ? t('Your year earns {x} more than you need, but not in these months. Save in the good months so the reserve covers them.', { x: rs(plan.year_surplus) })
                : t('Your year is tight. The reserve, plus extra hours in good months, keeps you out of debt.')}</div>
              <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
                {plan.months.filter((m) => m.harvest > 0).slice(0, 2).map((m) => <div key={m.month} style={{ flex: 1, background: '#fff', borderRadius: 12, padding: 10, textAlign: 'center' }}><div className="muted small">{monFull(m.month)}</div><b>{rs(m.harvest)}</b></div>)}
                <div style={{ flex: 1, background: '#E3F4F8', borderRadius: 12, padding: 10, textAlign: 'center' }}><div className="muted small">{t('Ready')}</div><b className="teal">{Math.round(plan.readiness * 100)}%</b></div></div>
            </Card>)}
          {hours && (
            <Card i={5} style={{ background: '#FFFBF4', border: '1.5px solid var(--amber)', textAlign: 'center' }}>
              <div className="amber" style={{ fontSize: 13, fontWeight: 700 }}>⏱️ {hours.mode === 'catch_up' ? t('Recovery plan · {x} short this month', { x: rs(hours.short) }) : t('Get ready faster')}</div>
              {hours.too_much ? (<><div style={{ fontSize: 19, fontWeight: 800, margin: '8px 0' }}>{t('Too much to make up by working longer')}</div><div className="muted small">{t('Your reserve will cover the gap. Rest well and stay safe.')}</div></>)
                : hours.mode === 'faster' ? (<><div style={{ fontSize: 20, fontWeight: 800, margin: '6px 0' }}>{t('+1 hour on weekend evenings')}</div><div className="muted small">{t('fills the reserve sooner. Busy evenings pay about {r} an hour.', { r: rs(hours.rate) })}</div></>)
                : (<><div style={{ fontSize: 24, fontWeight: 800, margin: '6px 0' }}>{t('Work {h} hours extra each day', { h: hourText(hours.extra) })}</div><div className="muted small">{t('on your next {n} working days, by {d}', { n: hours.days, d: db(hours.by) })}</div></>)}
            </Card>)}
          {d.next_days.length > 0 && <Card i={6}><div className="h2">📅 {t('What’s coming up')}</div><div className="muted small" style={{ marginBottom: 6 }}>{t('Expected · your usual range that day')}{d.weather.source !== 'none' && d.weather.source !== 'offline' ? ` · 🌦️ ${t('live weather')}` : ''}</div>
            {d.next_days.map((p) => (
              <div className="listrow" key={p.date}>
                <div><b>{dd(p.date)}</b> {p.off ? <span className="muted">· 😴 {t('Day off')}</span> : p.events.filter((e) => e.key !== 'payday' || true).slice(0, 2).map((e) => <span key={e.key} title={e.label}> · {e.icon} {t(e.label)}</span>)}
                  {p.effect_pct !== 0 && !p.off && <b className={p.effect_pct > 0 ? 'green' : 'red'}> {p.effect_pct > 0 ? '+' : ''}{p.effect_pct}%</b>}
                  {p.weather && <span className="muted small"> · {Math.round(p.weather.temp_max)}° {p.weather.rain_mm != null ? `${p.weather.rain_mm}mm` : ''}</span>}</div>
                <div style={{ textAlign: 'right' }}><b>{p.off ? '—' : `~${rs(p.expected)}`}</b><div className="muted small">{p.hi && !p.off ? `${rs(p.lo)}–${rs(p.hi)}` : ''}</div></div>
              </div>))}</Card>}
          {d.later_events.length > 0 && <Card i={7}><div className="h2">🎉 {t('Big days later')}</div>
            {d.later_events.map((e) => <div className="listrow" key={e.date}><span><b>{dd(e.date)}</b> · {e.name}</span><span className="chip grey">{e.kind === 'festival' ? '🪔' : '🏛️'}</span></div>)}</Card>}
          <Card i={8} className="info"><div className="lbl">🧾 {t('Next bills')}</div>
            {d.bills.slice().sort((a, b) => a.due.localeCompare(b.due)).slice(0, 4).map((b) => <div className="listrow" key={b.id}><span><b>{b.name}</b> · {db(b.due)}</span><span>{rs(b.collected)} / {rs(b.amount)}</span></div>)}
            <Link to="/app/bills" className="small teal" style={{ fontWeight: 700 }}>{t('Manage bills →')}</Link></Card>
        </div>
      </div>
    </>
  );
}
