import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Pencil, Trash2, Check, X, Download } from 'lucide-react';
import { api, rs } from '../api.js';
import { useT } from '../i18n.jsx';
import { Card, PageHead, Skeleton, useToast } from '../components/ui.jsx';
import { changed } from '../components/Layout.jsx';

const SRC = { voice: '🎤', sms: '📩', manual: '⌨️', demo: '🧪' };
export default function History() {
  const { t, dd, monFull } = useT(); const toast = useToast();
  const [rows, setRows] = useState(null); const [month, setMonth] = useState(''); const [edit, setEdit] = useState(null);
  const load = () => api('/entries').then((r) => { setRows(r); if (!month && r.length) setMonth(r[0].date.slice(0, 7)); });
  useEffect(() => { load(); }, []);
  const months = useMemo(() => [...new Set((rows || []).map((r) => r.date.slice(0, 7)))], [rows]);
  if (!rows) return <Skeleton h={400} />;
  const list = rows.filter((r) => r.date.startsWith(month));
  const save = async () => { await api('/entries', { method: 'POST', body: edit }); setEdit(null); toast(t('Saved {d}', { d: edit.date }), '✅'); load(); changed(); };
  const del = async (d) => { if (!confirm(t('Delete {d}?', { d }))) return; await api(`/entries/${d}`, { method: 'DELETE' }); load(); changed(); };
  const csv = () => { const h = 'date,hours,orders,earned,petrol,food,repairs,other,costs,kept,source';
    const b = new Blob([[h, ...rows.map((r) => [r.date, r.hours, r.orders, r.earned, r.petrol, r.food, r.repairs, r.other, r.costs, r.net, r.source].join(','))].join('\n')], { type: 'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'monsoon-wallet-log.csv'; a.click(); };
  const num = (k) => <input className="input" type="number" style={{ padding: '6px 8px', width: 84 }} value={edit[k]} onChange={(e) => setEdit({ ...edit, [k]: Number(e.target.value) })} />;
  return (
    <>
      <PageHead title={t('Log history')} purpose={t('Every day you logged. Edit or delete any day; your reserve, plan and stability update automatically.')}
        right={<button className="btn gh sm" onClick={csv}><Download size={15} /> {t('Export CSV')}</button>} />
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>{months.map((m) => <button key={m} className={`pick ${m === month ? 'on' : ''}`} onClick={() => setMonth(m)}>{monFull(m)} {m.slice(0, 4)}</button>)}</div>
      <Card>
        {!list.length ? <div className="muted">{t('Nothing logged yet.')}</div> : (<>
          <div className="muted small" style={{ marginBottom: 8 }}>{t('{n} days logged · {k} kept', { n: list.length, k: rs(list.reduce((a, r) => a + r.net, 0)) })}</div>
          <div style={{ overflowX: 'auto' }}><table className="t"><thead><tr>{['Date', 'Hours', 'Orders', 'Earned', 'Petrol', 'Food', 'Repairs', 'Other', 'You kept', ''].map((h) => <th key={h}>{t(h)}</th>)}</tr></thead>
            <tbody><AnimatePresence>{list.map((r) => edit?.date === r.date ? (
              <tr key={r.date} style={{ background: '#F7FBFC' }}><td><b>{dd(r.date)}</b></td><td>{num('hours')}</td><td>{num('orders')}</td><td>{num('earned')}</td><td>{num('petrol')}</td><td>{num('food')}</td><td>{num('repairs')}</td><td>{num('other')}</td>
                <td><b className="green">{rs(edit.earned - edit.petrol - edit.food - edit.repairs - edit.other)}</b></td>
                <td style={{ whiteSpace: 'nowrap' }}><button className="iconbtn" style={{ width: 34, height: 34 }} onClick={save}><Check size={15} /></button> <button className="iconbtn" style={{ width: 34, height: 34 }} onClick={() => setEdit(null)}><X size={15} /></button></td></tr>
            ) : (
              <motion.tr key={r.date} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <td><b>{dd(r.date)}</b> <span title={r.source}>{SRC[r.source] || ''}</span></td><td>{r.hours}</td><td>{r.orders}</td><td>{rs(r.earned)}</td><td>{rs(r.petrol)}</td><td>{rs(r.food)}</td><td>{rs(r.repairs)}</td><td>{rs(r.other)}</td>
                <td><b>{rs(r.net)}</b></td><td style={{ whiteSpace: 'nowrap' }}><button className="iconbtn" style={{ width: 34, height: 34 }} onClick={() => setEdit({ ...r, source: r.source === 'demo' ? 'manual' : r.source })}><Pencil size={14} /></button> <button className="iconbtn" style={{ width: 34, height: 34 }} onClick={() => del(r.date)}><Trash2 size={14} /></button></td></motion.tr>))}
            </AnimatePresence></tbody></table></div></>)}
      </Card>
    </>
  );
}
