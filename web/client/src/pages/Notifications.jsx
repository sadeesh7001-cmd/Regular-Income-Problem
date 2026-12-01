import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { RefreshCw, Mail } from 'lucide-react';
import { api } from '../api.js';
import { useT } from '../i18n.jsx';
import { Card, PageHead, useToast } from '../components/ui.jsx';
import { changed } from '../components/Layout.jsx';

const ICON = { bill: '🧾', lean: '🌧️', good: '🎉', warn: '⚠️', plan: '⏱️' };
export default function Notifications() {
  const { t } = useT(); const toast = useToast();
  const [list, setList] = useState([]);
  const load = () => api('/notifications').then(setList);
  useEffect(() => { load().then(() => api('/notifications/read', { method: 'POST' }).then(changed)); }, []);
  const refresh = async () => { const r = await api('/notifications/refresh', { method: 'POST' }); toast(t('{n} new alerts', { n: r.created }), '🔔'); load(); };
  return (
    <>
      <PageHead title={t('Notifications')} purpose={t('Alerts for bills due, lean months ahead and your monthly stability. They are also emailed when email alerts are on.')}
        right={<button className="btn gh sm" onClick={refresh}><RefreshCw size={15} /> {t('Check now')}</button>} />
      {!list.length && <Card className="info">{t('No alerts yet. They appear as bills come due and lean months approach.')}</Card>}
      <div className="col">{list.map((n, i) => (
        <motion.div key={n.id} className="card" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.03 }} style={{ display: 'flex', gap: 14, alignItems: 'flex-start', ...(n.read ? {} : { borderLeft: '4px solid var(--amber)', borderRadius: 0 }) }}>
          <div style={{ fontSize: 26 }}>{ICON[n.kind] || '🔔'}</div>
          <div style={{ flex: 1 }}><b style={{ fontSize: 16 }}>{n.title}</b><div className="muted" style={{ marginTop: 3 }}>{n.body}</div>
            <div className="muted small" style={{ marginTop: 6 }}>{n.created_at.slice(0, 16)} UTC {n.emailed ? <span className="chip green" style={{ marginLeft: 6 }}><Mail size={12} /> {t('emailed')}</span> : null}
              {n.preview_url && <a href={n.preview_url} target="_blank" rel="noreferrer" className="teal" style={{ marginLeft: 8, fontWeight: 700 }}>{t('View email')} ↗</a>}</div></div></motion.div>))}</div>
    </>
  );
}
