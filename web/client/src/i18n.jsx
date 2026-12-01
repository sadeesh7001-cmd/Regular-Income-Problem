// Language support: English, Kannada and Hindi. t('English text {x}', {x}) returns the text in the chosen language.
import { createContext, useContext } from 'react';
import { TEXT } from './text.js';

export const LangCtx = createContext({ lang: 'en', setLang: () => {} });
const WD = { en: 'Mon Tue Wed Thu Fri Sat Sun', kn: 'ಸೋಮ ಮಂಗಳ ಬುಧ ಗುರು ಶುಕ್ರ ಶನಿ ಭಾನು', hi: 'सोम मंगल बुध गुरु शुक्र शनि रवि' };
const WDF = { en: 'Monday Tuesday Wednesday Thursday Friday Saturday Sunday', kn: 'ಸೋಮವಾರ ಮಂಗಳವಾರ ಬುಧವಾರ ಗುರುವಾರ ಶುಕ್ರವಾರ ಶನಿವಾರ ಭಾನುವಾರ',
  hi: 'सोमवार मंगलवार बुधवार गुरुवार शुक्रवार शनिवार रविवार' };
const MON = { en: 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec', kn: 'ಜನ ಫೆಬ್ರ ಮಾರ್ಚ್ ಏಪ್ರಿ ಮೇ ಜೂನ್ ಜುಲೈ ಆಗ ಸೆಪ್ಟೆಂ ಅಕ್ಟೋ ನವೆಂ ಡಿಸೆಂ',
  hi: 'जन फ़र मार्च अप्रैल मई जून जुलाई अग सित अक्टू नव दिस' };
const MONF = { en: 'January February March April May June July August September October November December',
  kn: 'ಜನವರಿ ಫೆಬ್ರವರಿ ಮಾರ್ಚ್ ಏಪ್ರಿಲ್ ಮೇ ಜೂನ್ ಜುಲೈ ಆಗಸ್ಟ್ ಸೆಪ್ಟೆಂಬರ್ ಅಕ್ಟೋಬರ್ ನವೆಂಬರ್ ಡಿಸೆಂಬರ್', hi: 'जनवरी फ़रवरी मार्च अप्रैल मई जून जुलाई अगस्त सितंबर अक्टूबर नवंबर दिसंबर' };
const sp = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.split(' ')]));
const W = sp(WD), WF = sp(WDF), M = sp(MON), MF = sp(MONF);
const wdi = (s) => (new Date(s + 'T00:00:00Z').getUTCDay() + 6) % 7;

export function useT() {
  const { lang, setLang } = useContext(LangCtx);
  const t = (s, vars) => {
    let o = lang === 'en' ? s : TEXT[s]?.[lang] || s;
    if (vars) for (const [k, v] of Object.entries(vars)) o = o.split(`{${k}}`).join(v);
    return o;
  };
  return {
    t, lang, setLang,
    wd: (s) => W[lang][wdi(s)], wdFull: (s) => WF[lang][wdi(s)],
    db: (s) => `${Number(s.slice(8, 10))} ${M[lang][Number(s.slice(5, 7)) - 1]}`,
    dd: (s) => `${W[lang][wdi(s)]} ${Number(s.slice(8, 10))} ${M[lang][Number(s.slice(5, 7)) - 1]}`,
    mon: (mk) => M[lang][Number(mk.slice(5, 7)) - 1], monFull: (mk) => MF[lang][Number(mk.slice(5, 7)) - 1],
  };
}
export const LANGS = [['en', 'EN'], ['kn', 'ಕನ್ನಡ'], ['hi', 'हिन्दी']];
