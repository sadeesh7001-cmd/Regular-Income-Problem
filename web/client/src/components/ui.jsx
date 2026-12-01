import { useEffect, useRef, useState, createContext, useContext, useCallback } from 'react';
import { motion, AnimatePresence, animate, useInView } from 'framer-motion';

export const fade = { initial: { opacity: 0, y: 16 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.45, ease: [0.2, 0.8, 0.2, 1] } };
export const stagger = (i, base = 0) => ({ initial: { opacity: 0, y: 18 }, animate: { opacity: 1, y: 0 }, transition: { delay: base + i * 0.06, duration: 0.45, ease: [0.2, 0.8, 0.2, 1] } });

export function Card({ className = '', children, i = 0, hover = false, style, ...rest }) {
  return <motion.div className={`card ${hover ? 'hover' : ''} ${className}`} style={style} {...stagger(i)} {...rest}>{children}</motion.div>;
}

export function Num({ value, prefix = '₹', decimals = 0, duration = 1.1 }) {
  const ref = useRef(null), prev = useRef(0);
  const inView = useInView(ref, { once: true });
  useEffect(() => {
    if (!inView || value == null) return;
    const c = animate(prev.current, value, { duration, ease: 'easeOut', onUpdate: (v) => { if (ref.current) ref.current.textContent = prefix + Number(v.toFixed(decimals)).toLocaleString('en-IN'); } });
    prev.current = value; return () => c.stop();
  }, [value, inView]);
  return <span ref={ref}>{prefix}0</span>;
}

export function Ring({ value, total, size = 104, color = 'var(--green)', label }) {
  const pct = total ? value / total : 0;
  return (
    <div className="ring" style={{ width: size, height: size, background: `conic-gradient(${color} ${pct * 360}deg, #E3ECEF 0)` }}>
      <div style={{ width: size - 22, height: size - 22, borderRadius: '50%', background: '#fff', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        <b style={{ fontSize: size > 90 ? 24 : 18 }}>{value}/{total}</b>{label && <span className="muted" style={{ fontSize: 10.5 }}>{label}</span>}
      </div>
    </div>
  );
}

export function Tank({ pct, w = 88, h = 132 }) {
  const [p, setP] = useState(0);
  useEffect(() => { const id = setTimeout(() => setP(Math.max(0, Math.min(100, pct))), 120); return () => clearTimeout(id); }, [pct]);
  return (
    <div className="tank" style={{ width: w, height: h }}>
      <div className="water" style={{ height: `${p}%` }}><div className="wave" /></div>
      <div className="pct" style={{ color: p > 55 ? '#fff' : 'var(--navy)' }}>{Math.round(pct)}%</div>
    </div>
  );
}

export function Bar({ pct, color = 'var(--teal)', h = 10 }) {
  return <div className="bar" style={{ height: h }}><motion.i initial={{ width: 0 }} animate={{ width: `${Math.max(2, Math.min(100, pct))}%` }} transition={{ duration: 1, ease: 'easeOut' }} style={{ background: color }} /></div>;
}

export function Rain({ n = 60, style }) {
  const drops = useRef(Array.from({ length: n }, (_, k) => ({ left: (k * 37) % 100, delay: -((k * 0.37) % 3), dur: 0.9 + ((k * 7) % 10) / 10, h: 18 + ((k * 13) % 30), o: 0.25 + (k % 5) / 10 }))).current;
  return <div className="rain" style={style}>{drops.map((d, i) => <i key={i} className="drop" style={{ left: `${d.left}%`, height: d.h, opacity: d.o, animationDuration: `${d.dur}s`, animationDelay: `${d.delay}s` }} />)}</div>;
}

export function Skeleton({ h = 120, style }) { return <div className="skeleton" style={{ height: h, ...style }} />; }

export function PageHead({ title, purpose, right }) {
  return (
    <motion.div {...fade} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap' }}>
      <div><div className="h1">{title}</div>{purpose && <div className="purpose">{purpose}</div>}</div>
      {right && <div style={{ marginBottom: 22 }}>{right}</div>}
    </motion.div>
  );
}

const ToastCtx = createContext(() => {});
export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const push = useCallback((text, icon = '✅') => {
    const id = Math.random(); setItems((x) => [...x, { id, text, icon }]);
    setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), 4200);
  }, []);
  return (
    <ToastCtx.Provider value={push}>{children}
      <div className="toasts"><AnimatePresence>{items.map((t) => (
        <motion.div key={t.id} className="toast" initial={{ opacity: 0, x: 60 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 60 }}>
          <span style={{ fontSize: 20 }}>{t.icon}</span><span>{t.text}</span></motion.div>))}</AnimatePresence></div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

export function Modal({ open, onClose, children, width = 460 }) {
  return (
    <AnimatePresence>{open && (
      <motion.div onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        style={{ position: 'fixed', inset: 0, background: 'rgba(11,34,48,.45)', backdropFilter: 'blur(4px)', zIndex: 90, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
        <motion.div onClick={(e) => e.stopPropagation()} className="card" initial={{ scale: 0.92, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, opacity: 0 }}
          style={{ width, maxWidth: '100%', padding: 26 }}>{children}</motion.div>
      </motion.div>)}</AnimatePresence>
  );
}
