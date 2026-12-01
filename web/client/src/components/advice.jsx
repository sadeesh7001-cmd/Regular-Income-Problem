// Advice text in the rider's language, built from the advice kind and amount the server sends.
import { rs } from '../api.js';
export function adviceText(a, t, ctx = {}) {
  if (!a) return { title: '', body: '' };
  const m = (x) => rs(x);
  switch (a.kind) {
    case 'slow': return { title: t('Slow day: use {x} from your reserve', { x: m(a.amount) }), body: t('This is what the reserve is for, so there is no need to borrow.') };
    case 'short': return { title: t('Short today: your reserve can’t cover it all'), body: t('Pay rent and EMI first, delay flexible spending, and avoid loan apps.') };
    case 'save': return { title: t('Great day! Save {x} today', { x: m(a.amount) }), body: t('It goes to your reserve for the lean months{m}.', { m: ctx.lean ? ` (${ctx.lean})` : '' }) };
    case 'free': return { title: t('Reserve is ready. {x} is yours to spend', { x: m(a.amount) }), body: t('Your daily need is covered and the lean-month reserve is full.') };
    default: return { title: t("Log today's earnings to get today's advice"), body: '' };
  }
}
export const ADV_STYLE = { save: ['good', 'var(--green)'], slow: ['info', 'var(--teal)'], short: ['bad', 'var(--red)'], free: ['warn', '#9A6100'], none: ['', 'var(--grey)'] };
