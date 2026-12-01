import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate, Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Home, PlusCircle, Receipt, CalendarDays, CloudSun, ScrollText, User, Bell, LogOut } from 'lucide-react';
import { useAuth } from '../App.jsx';
import { useT, LANGS } from '../i18n.jsx';
import { api } from '../api.js';

export const DashCtxEvent = 'mw:changed';
export const changed = () => window.dispatchEvent(new Event(DashCtxEvent));

export default function Layout() {
  const { user, setUser } = useAuth();
  const { t, lang, setLang } = useT();
  const nav = useNavigate(), loc = useLocation();
  const [unread, setUnread] = useState(0);
  const loadBell = () => api('/notifications').then((n) => setUnread(n.filter((x) => !x.read).length)).catch(() => {});
  useEffect(() => { loadBell(); const f = () => setTimeout(loadBell, 800); window.addEventListener(DashCtxEvent, f); return () => window.removeEventListener(DashCtxEvent, f); }, [loc.pathname]);
  const items = [['/app', Home, 'Home'], ['/app/add', PlusCircle, 'Add earnings'], ['/app/bills', Receipt, 'Bills'], ['/app/calendar', CalendarDays, 'Calendar'],
    ['/app/forecast', CloudSun, 'Forecast'], ['/app/history', ScrollText, 'Log history'], ['/app/profile', User, 'Profile']];
  const logout = async () => { await api('/auth/logout', { method: 'POST' }); setUser(null); nav('/'); };
  return (
    <>
      <header className="topbar"><div className="container in">
        <Link to="/" className="logo">☂️ monsoon<b>-</b>wallet</Link>
        <nav className="nav" style={{ marginLeft: 8 }}>
          {items.map(([to, Icon, label]) => (
            <NavLink key={to} to={to} end={to === '/app'} title={t(label)}>{({ isActive }) => (<>
              {isActive && <motion.i layoutId="navpill" className="pill" transition={{ type: 'spring', stiffness: 400, damping: 32 }} />}
              <Icon size={17} /><span className="t">{t(label)}</span></>)}</NavLink>))}
        </nav>
        <div style={{ flex: 1 }} />
        <div className="seg">{LANGS.map(([c, l]) => <button key={c} className={lang === c ? 'on' : ''} onClick={() => setLang(c)}>{l}</button>)}</div>
        <button className="iconbtn" onClick={() => nav('/app/notifications')} aria-label={t('Notifications')}><Bell size={19} />{unread > 0 && <span className="badge">{unread}</span>}</button>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {user?.avatar ? <img src={user.avatar} alt="" width={36} height={36} style={{ borderRadius: '50%' }} referrerPolicy="no-referrer" />
            : <div style={{ width: 36, height: 36, borderRadius: '50%', background: '#E3F4F8', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, color: 'var(--teal)' }}>{user?.name?.[0]}</div>}
          <div className="uname" style={{ lineHeight: 1.15 }}><b style={{ fontSize: 14 }}>{user?.name}</b>{user?.is_demo ? <div className="chip amber" style={{ padding: '1px 7px', fontSize: 10.5 }}>DEMO</div> : null}</div>
        </div>
        <button className="iconbtn" onClick={logout} title={t('Sign out')} aria-label={t('Sign out')}><LogOut size={18} /></button>
      </div></header>
      <AnimatePresence mode="wait">
        <motion.main key={loc.pathname} className="container page" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25 }}>
          <Outlet />
        </motion.main>
      </AnimatePresence>
      <div className="footer">{t('monsoon-wallet prototype · Team Quantum Leapers · demo data is synthetic')}</div>
    </>
  );
}
