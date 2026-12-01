import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Mail, CalendarPlus, Download, Trash2 } from 'lucide-react';
import { api, rs } from '../api.js';
import { useT, LANGS } from '../i18n.jsx';
import { useAuth } from '../App.jsx';
import { Card, PageHead, useToast } from '../components/ui.jsx';
import { changed } from '../components/Layout.jsx';

const ZONES = ['Koramangala', 'HSR Layout', 'BTM Layout', 'Indiranagar', 'Whitefield', 'Electronic City', 'Jayanagar', 'Marathahalli', 'Hebbal', 'Yelahanka', 'Other'];
export default function Profile() {
  const { t, lang, setLang } = useT(); const { user, setUser, google } = useAuth(); const toast = useToast(); const nav = useNavigate();
  const [f, setF] = useState({ ...user }); const [to, setTo] = useState(user.email || ''); const [mail, setMail] = useState(null);
  const save = async () => { const r = await api('/auth/me', { method: 'PUT', body: f }); setUser(r.user); toast(t('Profile saved'), '✅'); changed(); };
  const test = async () => { try { const r = await api('/notifications/test-email', { method: 'POST', body: { to } }); setMail(r); toast(r.mode === 'smtp' ? t('Email sent to {e}', { e: to }) : t('Test email created'), '📧'); } catch (e) { toast(e.message, '⚠️'); } };
  const del = async () => { if (!confirm(t('Delete your account and all your data? This cannot be undone.'))) return; await api('/auth/me', { method: 'DELETE' }); setUser(null); nav('/'); };
  const N = (k, l) => <div className="field"><label>{t(l)}</label><input className="input" type="number" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></div>;
  const previews = { en: ['Your reserve', "Today's advice", 'Add earnings'], kn: ['ನಿಮ್ಮ ಮೀಸಲು ನಿಧಿ', 'ಇಂದಿನ ಸಲಹೆ', 'ಗಳಿಕೆ ಸೇರಿಸಿ'], hi: ['आपका बचत कोष', 'आज की सलाह', 'कमाई जोड़ें'] };
  return (
    <>
      <PageHead title={t('Profile')} purpose={t('Your details and settings. Change them any time.')} />
      <div className="grid g2" style={{ alignItems: 'start' }}>
        <div className="col">
          <Card><div style={{ display: 'flex', gap: 16, alignItems: 'center', marginBottom: 14 }}>
            {user.avatar ? <img src={user.avatar} alt="" width={64} height={64} style={{ borderRadius: '50%' }} referrerPolicy="no-referrer" /> : <div style={{ width: 64, height: 64, borderRadius: '50%', background: '#E3F4F8', fontSize: 28, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>👤</div>}
            <div><div className="big">{user.name}</div><div className="muted">{user.email || t('No email')}{user.is_demo ? ` · ${t('demo account')}` : ''}</div>
              <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>{user.google_connected && <span className="chip">Google ✓</span>}{user.calendar_connected && <span className="chip green">{t('Calendar')} ✓</span>}</div></div></div>
            <div className="field"><label>{t('Name')}</label><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
            <div className="field"><label>{t('Area')}</label><select className="input" value={f.zone} onChange={(e) => setF({ ...f, zone: e.target.value })}>{ZONES.map((z) => <option key={z}>{z}</option>)}</select></div>
            <div className="grid g2">{N('work_days', 'Days a week')}{N('planned_hours', 'Hours a day')}</div>
            <div className="grid g2">{N('living_costs', 'Food & household per week (₹)')}{N('cycle_day', 'Month starts on day')}</div>
            <button className="btn pri" onClick={save}><Check size={16} /> {t('Save')}</button></Card>
          <Card><div className="h2" style={{ marginBottom: 6 }}>{t('Language · ಭಾಷೆ · भाषा')}</div><div className="muted" style={{ marginBottom: 12 }}>{t('Choose the language for the whole app. Voice entry works in all three.')}</div>
            <div className="grid g3">{LANGS.map(([c, l]) => (
              <button key={c} className="card" onClick={() => setLang(c)} style={{ padding: 14, textAlign: 'left', cursor: 'pointer', ...(lang === c ? { border: '2px solid var(--teal)', background: '#F2FAFB' } : {}) }}>
                <b style={{ fontSize: 16 }}>{l === 'EN' ? 'English' : l}</b>{lang === c && ' ✓'}<div className="muted small" style={{ lineHeight: 1.8, marginTop: 6 }}>💵 {previews[c][0]}<br />💡 {previews[c][1]}<br />➕ {previews[c][2]}</div></button>))}</div></Card>
        </div>
        <div className="col">
          <Card><div className="h2" style={{ marginBottom: 8 }}><Mail size={18} style={{ verticalAlign: -3 }} /> {t('Email alerts')}</div>
            <label style={{ display: 'flex', gap: 10, alignItems: 'center', cursor: 'pointer', marginBottom: 12 }}><input type="checkbox" checked={!!f.notify_email} onChange={async (e) => { const v = e.target.checked; setF({ ...f, notify_email: v }); const r = await api('/auth/me', { method: 'PUT', body: { notify_email: v } }); setUser(r.user); }} style={{ width: 18, height: 18, accentColor: 'var(--teal)' }} />
              {t('Email me about bills due, lean months ahead and my monthly stability')}</label>
            <div style={{ display: 'flex', gap: 8 }}><input className="input" value={to} onChange={(e) => setTo(e.target.value)} placeholder="you@example.com" /><button className="btn gh" onClick={test}>{t('Send test')}</button></div>
            {mail && <div className="card info small" style={{ padding: 12, marginTop: 10 }}>{mail.mode === 'smtp' ? t('Sent through your SMTP server.') : t('No SMTP set up, so this went to a free Ethereal test inbox.')} {mail.preview && <a className="teal" style={{ fontWeight: 700 }} href={mail.preview} target="_blank" rel="noreferrer">{t('Open the email')} ↗</a>}</div>}</Card>
          <Card><div className="h2" style={{ marginBottom: 8 }}><CalendarPlus size={18} style={{ verticalAlign: -3 }} /> {t('Calendar')}</div>
            <div className="muted" style={{ marginBottom: 12 }}>{t('Put bill due dates and lean-month warnings in your calendar.')}</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><a className="btn gh" href="/api/calendar.ics"><Download size={16} /> {t('Download .ics')}</a>
              {google ? <a className="btn pri" href="/api/auth/google?calendar=1"><CalendarPlus size={16} /> {user.calendar_connected ? t('Reconnect Google Calendar') : t('Connect Google Calendar')}</a>
                : <span className="muted small">{t('Google Calendar needs Google sign-in set up on the server (see README).')}</span>}</div></Card>
          <Card className="bad"><div className="h2" style={{ marginBottom: 8 }}>{t('Danger zone')}</div><button className="btn danger" onClick={del}><Trash2 size={16} /> {t('Delete my account')}</button></Card>
        </div>
      </div>
    </>
  );
}
