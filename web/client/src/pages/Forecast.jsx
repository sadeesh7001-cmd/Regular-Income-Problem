import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { api, rs } from '../api.js';
import { useT } from '../i18n.jsx';
import { Card, PageHead, Ring, Tank, Bar, Skeleton } from '../components/ui.jsx';
import { YearChart, ReserveChart } from '../components/charts.jsx';

export default function Forecast() {
  const { t, mon, monFull, db } = useT();
  const [f, setF] = useState(null);
  useEffect(() => { api('/forecast').then(setF); }, []);
  if (!f) return <div className="grid g3"><Skeleton h={220} /><Skeleton h={220} /><Skeleton h={220} /></div>;
  const { forecast: fc, need, plan, stability: st } = f;
  const cur = plan.months[0];
  const lastKey = f.month_totals.map((m) => m.month).filter((m) => m < cur.month).at(-1);
  const lt = f.month_totals.find((m) => m.month === lastKey), ll = f.ledger_months.find((m) => m.month === lastKey) || {};
  const last = lt && { month: lt.month, earned: lt.earned, worked: lt.worked, need: Math.round(need.total / 7 * lt.days), saved: ll.saved || 0, released: ll.released || 0, free: ll.free || 0, borrowed: ll.borrowed || 0 };
  return (
    <>
      <PageHead title={t('Forecast')} purpose={t('Next week, this month, the year ahead with its lean months, and how stable you have been.')} />
      <div className="grid g3" style={{ marginBottom: 16 }}>
        <Card i={0} style={{ borderTop: '5px solid var(--teal)' }}><div className="lbl teal" style={{ fontWeight: 800, letterSpacing: 1.2 }}>{t('NEXT WEEK')}</div>
          {fc.p50 == null ? <div className="muted" style={{ marginTop: 10 }}>{t('Needs at least one full week of earnings.')}</div> : (<>
            <div className="lbl" style={{ marginTop: 10 }}>{t("You'll probably earn")}</div><div className="huge teal">{rs(fc.p50)}</div>
            <div className="muted">{t('Slow case {a} · good case {b}', { a: rs(fc.p20), b: rs(fc.p80) })}</div>
            <div style={{ position: 'relative', height: 14, margin: '16px 0 6px', borderRadius: 7, background: 'linear-gradient(90deg,#F2A541,#12707A,#3FA7C9)' }}>
              <div style={{ position: 'absolute', top: -6, height: 26, borderLeft: '3px solid var(--navy)', left: `${Math.min(98, Math.max(2, (need.total - fc.p20) / Math.max(1, fc.p80 - fc.p20) * 100))}%` }} /></div>
            <div className="muted small">{t('Line = your weekly need {x}', { x: rs(need.total) })}</div>
            <div className={`card ${fc.p20 >= need.total ? 'good' : 'warn'}`} style={{ padding: 12, marginTop: 12 }}>{fc.p20 >= need.total ? t('✅ Even a slow week covers your need.') : t('⚠️ A slow week could fall {x} short. Your reserve covers it.', { x: rs(need.total - fc.p20) })}</div>
            <div className="muted small" style={{ marginTop: 8 }}>{t('From: {s}', { s: fc.source })}</div></>)}</Card>
        <Card i={1} style={{ borderTop: '5px solid var(--sky)' }}><div className="lbl" style={{ fontWeight: 800, letterSpacing: 1.2, color: 'var(--sky)' }}>{t('THIS MONTH')} · {monFull(cur.month)}</div>
          <div className="lbl" style={{ marginTop: 10 }}>{t('Likely total')}</div><div className="huge">~{rs(cur.p50)}</div>
          <div className="muted">{t('{a} earned + ~{b} still to come', { a: rs(cur.actual), b: rs(cur.p50 - cur.actual) })}</div>
          <div style={{ margin: '14px 0 6px' }}><Bar pct={cur.p50 / cur.need * 100} color={cur.lean ? 'var(--amber)' : 'var(--green)'} h={12} /></div>
          <div className="muted small">{t('Need for the month: {x}', { x: rs(cur.need) })}</div>
          <div className={`card ${cur.lean ? 'warn' : 'good'}`} style={{ padding: 12, marginTop: 12 }}>{cur.lean ? t('⚠️ A lean month. The reserve covers about {x}.', { x: rs(cur.gap) }) : t('✅ On track. Save the extra for the lean months.')}</div></Card>
        <Card i={2} style={{ borderTop: '5px solid #8A9AA2' }}><div className="lbl" style={{ fontWeight: 800, letterSpacing: 1.2 }}>{t('LAST MONTH')}{last ? ` · ${monFull(last.month)}` : ''}</div>
          {last ? (<><div className="lbl" style={{ marginTop: 10 }}>{t('You earned')}</div><div className="huge">{rs(last.earned)}</div><div className="muted small">{t('{n} days worked', { n: last.worked })} · {last.earned >= last.need ? t('above your need ✓') : t('below your need')}</div>
            {[['Need', last.need], ['Saved to reserve', last.saved], ['Taken from reserve', -last.released], ['Spendable extra', last.free], ['Borrowed', -last.borrowed]].filter(([, v]) => Math.abs(v) >= 1).map(([k, v]) => (
              <div className="listrow" key={k}><span>{t(k)}</span><b className={v < 0 ? 'red' : ''}>{v < 0 ? '−' : ''}{rs(Math.abs(v))}</b></div>))}</>) : <div className="muted" style={{ marginTop: 10 }}>{t('No full month yet.')}</div>}</Card>
      </div>

      <Card style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}><div className="h2">🗺️ {t('The year ahead · lean months')}</div>
          <div style={{ display: 'flex', gap: 14, fontSize: 12.5 }}><span><b>- - -</b> {t('Monthly need')}</span><span><i className="dot" style={{ background: '#9FD3E3' }} />{t('Predicted (slow case)')}</span><span><i className="dot" style={{ background: '#E36B6B' }} />{t('Lean month')}</span></div></div>
        <div className="grid main-side" style={{ marginTop: 10 }}>
          <YearChart months={plan.months} current={cur.month} height={270} />
          <div className="col" style={{ gap: 10 }}>
            {[['Year income (predicted)', plan.year_p50, ''], ['Year need', plan.year_need, ''], ['Year surplus', plan.year_surplus, plan.year_surplus >= 0 ? 'green' : 'red'], ['Lean-month gap', plan.lean_gap, 'red']].map(([k, v, c]) => (
              <div key={k} style={{ background: '#F7FBFC', borderRadius: 14, padding: '10px 14px' }}><div className="lbl">{t(k)}</div><b className={c} style={{ fontSize: 20 }}>{k === 'Year surplus' && v > 0 ? '+' : ''}{rs(v)}</b></div>))}
          </div></div>
        <div className="muted small" style={{ marginTop: 8 }}>{t('How it works: your recent earnings, adjusted by the month-by-month seasonal pattern learned from {n} riders, and planned on the slow case so the plan holds even in a bad version of each month.', { n: f.outlook.season.riders })}</div>
      </Card>

      <div className="grid main-side" style={{ marginBottom: 16 }}>
        <Card><div className="h2" style={{ marginBottom: 10 }}>🛟 {t('Reserve plan')}</div>
          <div style={{ display: 'flex', gap: 20, alignItems: 'center', marginBottom: 12 }}><Tank pct={plan.readiness * 100} w={96} h={140} />
            <div><div className="big">{rs(plan.reserve)} <span className="muted" style={{ fontSize: 15, fontWeight: 400 }}>{t('of {x}', { x: rs(plan.target) })}</span></div>
              <div className="muted">{t('Target = lean-month need {a} + one week cushion {b}', { a: rs(plan.lean_need), b: rs(plan.cushion) })}</div>
              {plan.deadline && plan.readiness < 1 && <div className="amber" style={{ fontWeight: 700, marginTop: 6 }}>{t('Fill it by {d}', { d: db(plan.deadline) })}</div>}
              {plan.uncovered > 0 && <div className="red small" style={{ marginTop: 4 }}>{t('Good months alone can’t cover {x}. Extra hours or lower spending needed.', { x: rs(plan.uncovered) })}</div>}</div></div>
          <table className="t"><thead><tr><th>{t('Month')}</th><th>{t('Plan')}</th><th style={{ textAlign: 'right' }}>{t('Amount')}</th></tr></thead><tbody>
            {plan.months.filter((m) => m.harvest > 0 || m.lean).map((m) => (<tr key={m.month}><td><b>{monFull(m.month)}</b></td>
              <td>{m.lean ? <span className="chip red">{t('Release')}</span> : <span className="chip green">{t('Harvest')}</span>} <span className="muted small">{m.lean ? t('reserve tops you up') : t('save from good days')}</span></td>
              <td style={{ textAlign: 'right' }}><b className={m.lean ? 'red' : 'green'}>{m.lean ? `−${rs(m.gap)}` : `+${rs(m.harvest)}`}</b></td></tr>))}</tbody></table></Card>
        <Card><div className="h2">📏 {t('Stability report')}</div>
          <div style={{ display: 'flex', gap: 16, alignItems: 'center', margin: '12px 0' }}><Ring value={st.stable} total={st.total} size={110} label={t('months')} />
            <div className="muted" style={{ lineHeight: 1.6 }}>{t('A month is stable only if all three are true:')}<br />🧾 {t('Every bill and daily need covered')}<br />🚫 {t('No borrowing from loan apps or moneylenders')}<br />🛟 {t('Reserve never runs empty')}</div></div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6,1fr)', gap: 6 }}>{st.months.map((m) => (
            <motion.div key={m.month} whileHover={{ scale: 1.06 }} title={m.stable ? t('Stable') : t('Borrowed {x}', { x: rs(m.borrowed) })}
              style={{ borderRadius: 12, padding: '8px 4px', textAlign: 'center', background: !m.complete ? '#F7FBFC' : m.stable ? '#EAF7F0' : '#FFF1F1', border: `1.5px solid ${!m.complete ? '#E3ECEF' : m.stable ? '#BDE5CF' : '#F2B8B8'}` }}>
              <b style={{ fontSize: 12.5 }}>{mon(m.month)}</b><div style={{ fontSize: 18 }}>{!m.complete ? '⏳' : m.stable ? '✅' : '⚠️'}</div></motion.div>))}</div>
          <div className="lbl" style={{ marginTop: 14 }}>{t('Reserve at month end')}</div><ReserveChart months={f.ledger_months} height={150} /></Card>
      </div>
    </>
  );
}
