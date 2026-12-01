import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Plus, CalendarPlus, Download, Pencil, Trash2, ArrowUpRight, Check } from 'lucide-react';
import { api, rs } from '../api.js';
import { useT } from '../i18n.jsx';
import { useAuth } from '../App.jsx';
import { Card, PageHead, Bar, Modal, useToast, Skeleton } from '../components/ui.jsx';
import { changed } from '../components/Layout.jsx';

const ICON = [[/rent|house|room/i, '🏠'], [/emi|bike|loan/i, '🏍️'], [/phone|recharge|mobile/i, '📱'], [/school|fee/i, '🎓'], [/home|family|send/i, '🏡'], [/ev|charge/i, '⚡'], [/insur/i, '🛡️']];
const icon = (n) => (ICON.find(([rx]) => rx.test(n)) || [0, '🧾'])[1];
const FREQ = [['monthly', 'Monthly'], ['weekly', 'Weekly'], ['every_28_days', 'Every 28 days'], ['june_december', 'Twice a year (Jun & Dec)']];

export default function Bills() {
  const { t, db } = useT(); const toast = useToast(); const { user } = useAuth(); const [q] = useSearchParams();
  const [data, setData] = useState(null); const [moves, setMoves] = useState([]);
  const [topup, setTopup] = useState(null); const [amt, setAmt] = useState(0); const [edit, setEdit] = useState(null);
  const load = () => { api('/bills').then(setData); api('/reserve/moves').then(setMoves); };
  useEffect(() => { load(); if (q.get('calendar') === 'connected') toast(t('Google Calendar connected. Press Sync to add your bills.'), '📅'); }, []);
  if (!data) return <div className="grid g2"><Skeleton h={200} /><Skeleton h={200} /></div>;

  const pay = async (b) => { const r = await api(`/bills/${b.id}/pay`, { method: 'POST' }); toast(r.from_reserve ? t('{b} paid. {x} came from your reserve.', { b: b.name, x: rs(r.from_reserve) }) : t('{b} paid. Collecting starts again.', { b: b.name }), '✅'); load(); changed(); };
  const doTopup = async () => { try { await api(`/bills/${topup.id}/topup`, { method: 'POST', body: { amount: amt } }); toast(t('{x} moved from your reserve to {b}', { x: rs(amt), b: topup.name }), '↗️'); setTopup(null); load(); changed(); } catch (e) { toast(e.message, '⚠️'); } };
  const saveBill = async () => { try { if (edit.id) await api(`/bills/${edit.id}`, { method: 'PUT', body: edit }); else await api('/bills', { method: 'POST', body: edit }); setEdit(null); load(); changed(); } catch (e) { toast(e.message, '⚠️'); } };
  const del = async (b) => { if (!confirm(t('Delete {b}?', { b: b.name }))) return; await api(`/bills/${b.id}`, { method: 'DELETE' }); load(); changed(); };
  const sync = async () => { try { const r = await api('/google/calendar-sync', { method: 'POST' }); toast(t('{n} events added to Google Calendar', { n: r.events }), '📅'); load(); }
    catch (e) { if (e.data?.connect) window.location.href = e.data.connect; else toast(e.message, '⚠️'); } };
  const needLeft = topup ? topup.amount - topup.collected : 0;
  return (
    <>
      <PageHead title={t('Bills')} purpose={t('Each bill fills up a little every day. Short before the due date? Top it up from your reserve. When you pay, tap Mark as paid.')}
        right={<div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <a className="btn gh sm" href="/api/calendar.ics"><Download size={15} /> {t('Calendar file (.ics)')}</a>
          <button className="btn gh sm" onClick={sync}><CalendarPlus size={15} /> {user?.calendar_connected ? t('Sync to Google Calendar') : t('Connect Google Calendar')}</button>
          <button className="btn pri sm" onClick={() => setEdit({ name: '', amount: '', frequency: 'monthly', due_day: 5 })}><Plus size={15} /> {t('Add bill')}</button></div>} />
      <Card className="tealg" style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div><div className="lbl">🛟 {t('Reserve available for top-ups')}</div><div className="big">{rs(data.reserve)}</div></div>
        <div className="small" style={{ maxWidth: 420, opacity: 0.9 }}>{t('Topping up a bill moves money between envelopes in the app. Your money stays with you; a bank link would move real money in a later version.')}</div></Card>
      {!data.bills.length && <Card className="info">{t('No bills yet. Add rent, EMIs and recharges so they are set aside automatically.')}</Card>}
      <div className="grid g2">
        {data.bills.map((b, i) => {
          const pct = Math.round(b.collected / Math.max(1, b.amount) * 100), short = b.amount - b.collected;
          const urgent = b.overdue || b.days_left <= 7;
          return (
            <Card key={b.id} i={i} hover>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}><div style={{ width: 52, height: 52, borderRadius: 14, background: '#EEF6F8', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 26 }}>{icon(b.name)}</div>
                  <div><div style={{ fontWeight: 800, fontSize: 18 }}>{b.name}</div><div className="muted small">{rs(b.amount)} · {t(b.label)} · {t('about {x}/week', { x: rs(b.per_week) })}</div></div></div>
                <div style={{ textAlign: 'right' }}><span className={`chip ${b.overdue ? 'red' : b.days_left <= 5 ? 'amber' : ''}`}>{b.overdue ? t('Overdue · was due {d}', { d: db(b.due) }) : t('Due {d} · in {n} days', { d: db(b.due), n: b.days_left })}</span>
                  <div style={{ marginTop: 6, display: 'flex', gap: 4, justifyContent: 'flex-end' }}><button className="iconbtn" style={{ width: 32, height: 32 }} onClick={() => setEdit({ ...b })}><Pencil size={14} /></button>
                    <button className="iconbtn" style={{ width: 32, height: 32 }} onClick={() => del(b)}><Trash2 size={14} /></button></div></div></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 12 }}>
                <div><div className="lbl">{t('Collected so far')}</div><div style={{ fontSize: 24, fontWeight: 800 }}>{rs(b.collected)} <span className="muted" style={{ fontWeight: 400 }}>{t('of {a}', { a: rs(b.amount) })}</span></div></div><b className="muted">{pct}%</b></div>
              <div style={{ margin: '8px 0 10px' }}><Bar pct={pct} color={pct >= 80 ? 'var(--green)' : 'var(--sky)'} /></div>
              <div className="muted small" style={{ marginBottom: 12 }}>{short > 0 ? t('{x} more needed by {d}', { x: rs(short), d: db(b.due) }) : t('Fully collected ✓ Ready to pay')}{b.topups > 0 ? ` · ${t('{x} topped up from reserve', { x: rs(b.topups) })}` : ''}{b.last_paid ? ` · ${t('last paid {d}', { d: db(b.last_paid) })}` : ''}</div>
              <div style={{ display: 'flex', gap: 8 }}>
                {short > 0 && <button className="btn gh sm" style={{ flex: 1 }} onClick={() => { setTopup(b); setAmt(Math.min(short, data.reserve)); }} disabled={data.reserve <= 0}><ArrowUpRight size={15} /> {t('Top up from reserve')}</button>}
                <button className={`btn sm ${urgent ? 'pri' : 'gh'}`} style={{ flex: 1 }} onClick={() => pay(b)}><Check size={15} /> {t('Mark as paid')}</button></div>
            </Card>);
        })}
      </div>
      {moves.length > 0 && <Card style={{ marginTop: 16 }}><div className="h2" style={{ marginBottom: 6 }}>{t('Reserve history')}</div>
        {moves.slice(0, 10).map((m) => <div className="listrow" key={m.id}><span><b>{db(m.date)}</b> · {m.kind === 'bill_topup' ? t('Top-up for {b}', { b: m.bill }) : t('{b} paid (shortfall)', { b: m.bill })}</span><b className="red">{rs(m.amount)}</b></div>)}</Card>}

      <Modal open={!!topup} onClose={() => setTopup(null)}>
        {topup && <>
          <div className="h2">↗️ {t('Top up {b} from your reserve', { b: topup.name })}</div>
          <div className="muted" style={{ margin: '6px 0 16px' }}>{t('{b} needs {x} more by {d}.', { b: topup.name, x: rs(needLeft), d: db(topup.due) })}</div>
          <div className="field"><label>{t('Amount')}</label><input className="input" type="number" min="1" max={Math.min(needLeft, data.reserve)} value={amt} onChange={(e) => setAmt(Number(e.target.value))} />
            <input type="range" min="0" max={Math.min(needLeft, data.reserve)} value={amt} onChange={(e) => setAmt(Number(e.target.value))} style={{ accentColor: 'var(--teal)' }} /></div>
          <div className="card info" style={{ padding: 14 }}>{t('Reserve')}: <b>{rs(data.reserve)}</b> → <b>{rs(data.reserve - amt)}</b>
            {data.reserve - amt < 0 && <div className="red small">{t('That is more than your reserve.')}</div>}</div>
          <div style={{ display: 'flex', gap: 10, marginTop: 16 }}><button className="btn gh" style={{ flex: 1 }} onClick={() => setTopup(null)}>{t('Cancel')}</button>
            <button className="btn pri" style={{ flex: 1 }} onClick={doTopup} disabled={amt <= 0 || amt > Math.min(needLeft, data.reserve)}>{t('Move {x}', { x: rs(amt) })}</button></div></>}
      </Modal>
      <Modal open={!!edit} onClose={() => setEdit(null)}>
        {edit && <>
          <div className="h2" style={{ marginBottom: 14 }}>{edit.id ? t('Edit bill') : t('Add bill')}</div>
          <div className="field"><label>{t('Bill')}</label><input className="input" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></div>
          <div className="grid g2"><div className="field"><label>{t('Amount (₹)')}</label><input className="input" type="number" value={edit.amount} onChange={(e) => setEdit({ ...edit, amount: e.target.value })} /></div>
            <div className="field"><label>{t('Due day')}</label><input className="input" type="number" min="1" max="31" value={edit.due_day} onChange={(e) => setEdit({ ...edit, due_day: e.target.value })} /></div></div>
          <div className="field"><label>{t('How often')}</label><select className="input" value={edit.frequency} onChange={(e) => setEdit({ ...edit, frequency: e.target.value })}>{FREQ.map(([k, l]) => <option key={k} value={k}>{t(l)}</option>)}</select></div>
          <button className="btn pri block" onClick={saveBill}>{t('Save bill')}</button></>}
      </Modal>
    </>
  );
}
