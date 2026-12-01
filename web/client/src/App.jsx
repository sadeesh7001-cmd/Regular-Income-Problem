import { createContext, useContext, useEffect, useState, lazy, Suspense } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import { api } from './api.js';
import { LangCtx } from './i18n.jsx';
import { ToastProvider, Skeleton } from './components/ui.jsx';
import Layout from './components/Layout.jsx';
import Landing from './pages/Landing.jsx';
import { Login, Signup, Onboarding } from './pages/Auth.jsx';
import Home from './pages/Home.jsx';
import Add from './pages/Add.jsx';
import Bills from './pages/Bills.jsx';
import Calendar from './pages/Calendar.jsx';
import Forecast from './pages/Forecast.jsx';
import History from './pages/History.jsx';
import Notifications from './pages/Notifications.jsx';
import Profile from './pages/Profile.jsx';
import NotFound from './pages/NotFound.jsx';

export const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);

export default function App() {
  const [user, setUser] = useState(undefined);
  const [google, setGoogle] = useState(false);
  const [lang, setLangState] = useState(() => localStorage.getItem('mw_lang') || 'en');
  const loc = useLocation();
  const refresh = () => api('/auth/me').then((r) => { setUser(r.user); setGoogle(r.google); if (r.user?.language) setLangState(r.user.language); }).catch(() => setUser(null));
  useEffect(() => { refresh(); api('/status').then((s) => setGoogle(s.google)).catch(() => {}); }, []);
  const setLang = (l) => { setLangState(l); try { localStorage.setItem('mw_lang', l); } catch {} if (user) api('/auth/me', { method: 'PUT', body: { language: l } }).then((r) => setUser(r.user)); };
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  const guard = (el) => user === undefined ? <div className="container page"><Skeleton h={400} /></div>
    : !user ? <Navigate to="/login" replace state={{ from: loc.pathname }} /> : !user.onboarded ? <Navigate to="/onboarding" replace /> : el;
  return (
    <LangCtx.Provider value={{ lang, setLang }}>
      <AuthCtx.Provider value={{ user, setUser, refresh, google }}>
        <ToastProvider>
          <AnimatePresence mode="wait">
            <Routes location={loc} key={loc.pathname.startsWith('/app') ? 'app' : loc.pathname}>
              <Route path="/" element={<Landing />} />
              <Route path="/login" element={user ? <Navigate to="/app" replace /> : <Login />} />
              <Route path="/signup" element={user ? <Navigate to="/app" replace /> : <Signup />} />
              <Route path="/onboarding" element={user === null ? <Navigate to="/login" /> : <Onboarding />} />
              <Route path="/app" element={guard(<Layout />)}>
                <Route index element={<Home />} />
                <Route path="add" element={<Add />} />
                <Route path="bills" element={<Bills />} />
                <Route path="calendar" element={<Calendar />} />
                <Route path="forecast" element={<Forecast />} />
                <Route path="history" element={<History />} />
                <Route path="notifications" element={<Notifications />} />
                <Route path="profile" element={<Profile />} />
              </Route>
              <Route path="*" element={<NotFound />} />
            </Routes>
          </AnimatePresence>
        </ToastProvider>
      </AuthCtx.Provider>
    </LangCtx.Provider>
  );
}
