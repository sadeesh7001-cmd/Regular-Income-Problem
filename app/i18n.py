"""App language: English, Kannada and Hindi.

t("English text {x}", x=...) returns the text in the current rider's language (falls back to English).
The language is kept per Streamlit session thread, so two riders can use different languages at once.
Translations live in i18n_text.py. They are written for this prototype and should be checked by native speakers.
"""
from __future__ import annotations

import threading

from i18n_text import TEXT

LANG_NAMES = {"English": "en", "ಕನ್ನಡ": "kn", "हिन्दी": "hi"}
_local = threading.local()

WD = {"en": "Mon Tue Wed Thu Fri Sat Sun".split(), "kn": "ಸೋಮ ಮಂಗಳ ಬುಧ ಗುರು ಶುಕ್ರ ಶನಿ ಭಾನು".split(),
      "hi": "सोम मंगल बुध गुरु शुक्र शनि रवि".split()}
WDF = {"en": "Monday Tuesday Wednesday Thursday Friday Saturday Sunday".split(),
       "kn": "ಸೋಮವಾರ ಮಂಗಳವಾರ ಬುಧವಾರ ಗುರುವಾರ ಶುಕ್ರವಾರ ಶನಿವಾರ ಭಾನುವಾರ".split(),
       "hi": "सोमवार मंगलवार बुधवार गुरुवार शुक्रवार शनिवार रविवार".split()}
MON = {"en": "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(),
       "kn": "ಜನ ಫೆಬ್ರ ಮಾರ್ಚ್ ಏಪ್ರಿ ಮೇ ಜೂನ್ ಜುಲೈ ಆಗ ಸೆಪ್ಟೆಂ ಅಕ್ಟೋ ನವೆಂ ಡಿಸೆಂ".split(),
       "hi": "जन फ़र मार्च अप्रैल मई जून जुलाई अग सित अक्टू नव दिस".split()}
MONF = {"en": "January February March April May June July August September October November December".split(),
        "kn": "ಜನವರಿ ಫೆಬ್ರವರಿ ಮಾರ್ಚ್ ಏಪ್ರಿಲ್ ಮೇ ಜೂನ್ ಜುಲೈ ಆಗಸ್ಟ್ ಸೆಪ್ಟೆಂಬರ್ ಅಕ್ಟೋಬರ್ ನವೆಂಬರ್ ಡಿಸೆಂಬರ್".split(),
        "hi": "जनवरी फ़रवरी मार्च अप्रैल मई जून जुलाई अगस्त सितंबर अक्टूबर नवंबर दिसंबर".split()}


def set_lang(code: str) -> None:
    _local.lang = code if code in ("en", "kn", "hi") else "en"


def lang() -> str:
    return getattr(_local, "lang", "en")


def t(text: str, /, **kw) -> str:
    L = lang()
    out = text if L == "en" else (TEXT.get(text, {}).get(L) or text)
    return out.format(**kw) if kw else out


def wd(d) -> str: return WD[lang()][d.weekday()]
def wdfull(d) -> str: return WDF[lang()][d.weekday()]
def mon(d) -> str: return MON[lang()][d.month - 1]
def monfull(m: int) -> str: return MONF[lang()][m - 1]
def db(d) -> str: return f"{d.day} {mon(d)}"                 # 14 Jun
def dd(d) -> str: return f"{wd(d)} {d.day} {mon(d)}"         # Sat 14 Jun
