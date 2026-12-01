"""Voice entry: speech-to-text, a number/keyword parser for Kannada, Hindi and English, and the question flow.

Speech-to-text uses the free Google Web Speech service through the SpeechRecognition package (needs internet).
If it is not reachable, the rider can type the same sentence or use a sample answer; the parser is identical.
"""
from __future__ import annotations

import io
import re

LANGS = {"ಕನ್ನಡ": "kn", "हिन्दी": "hi", "English": "en"}
STT_CODE = {"kn": "kn-IN", "hi": "hi-IN", "en": "en-IN"}
FIELDS = ["earned", "hours", "orders", "petrol", "food", "repairs", "other"]
EXPENSES = ["petrol", "food", "repairs", "other"]

# ---------------------------------------------------------------- numbers
EN_NUM = {w: i for i, w in enumerate("zero one two three four five six seven eight nine ten eleven twelve thirteen "
                                      "fourteen fifteen sixteen seventeen eighteen nineteen".split())}
EN_NUM.update({w: 10 * (i + 2) for i, w in enumerate("twenty thirty forty fifty sixty seventy eighty ninety".split())})
EN_NUM.update({"hundred": 100, "thousand": 1000, "lakh": 100000, "half": 0.5})

HI_WORDS = ("एक दो तीन चार पांच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस इक्कीस बाईस "
            "तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस "
            "उनतालीस चालीस इकतालीस बयालीस तैंतालीस चवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास इक्यावन बावन "
            "तिरेपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ इकसठ बासठ तिरेसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर "
            "सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उन्यासी अस्सी इक्यासी बयासी तिरासी "
            "चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी नब्बे इक्यानवे बानवे तिरानवे चौरानवे पचानवे छियानवे सत्तानवे "
            "अट्ठानवे निन्यानवे").split()
HI_NUM = {w: i + 1 for i, w in enumerate(HI_WORDS)}
HI_NUM.update({"पाँच": 5, "छः": 6, "छे": 6, "पन्द्रह": 15, "सौ": 100, "हज़ार": 1000, "हजार": 1000, "लाख": 100000,
               "डेढ़": 1.5, "डेढ": 1.5, "ढाई": 2.5, "आधा": 0.5})

KN_STEMS = {  # prefixes, matched longest first (Kannada words take suffixes like ಸಾವಿರದ, ಇನ್ನೂರ)
    "ಒಂದ": 1, "ಎರಡ": 2, "ಮೂರ": 3, "ನಾಲ್ಕ": 4, "ಐದ": 5, "ಆರ": 6, "ಏಳ": 7, "ಎಂಟ": 8, "ಒಂಬತ್ತ": 9, "ಹತ್ತ": 10,
    "ಹನ್ನೊಂದ": 11, "ಹನ್ನೆರಡ": 12, "ಹದಿಮೂರ": 13, "ಹದಿನಾಲ್ಕ": 14, "ಹದಿನೈದ": 15, "ಹದಿನಾರ": 16, "ಹದಿನೇಳ": 17,
    "ಹದಿನೆಂಟ": 18, "ಹತ್ತೊಂಬತ್ತ": 19,
    "ಇಪ್ಪತ್ತ": 20, "ಇಪ್ಪತ್": 20, "ಮೂವತ್ತ": 30, "ಮೂವತ್": 30, "ನಲವತ್ತ": 40, "ನಲವತ್": 40, "ನಲ್ವತ್ತ": 40,
    "ಐವತ್ತ": 50, "ಐವತ್": 50, "ಅರವತ್ತ": 60, "ಅರವತ್": 60, "ಎಪ್ಪತ್ತ": 70, "ಎಪ್ಪತ್": 70, "ಎಂಬತ್ತ": 80, "ಎಂಬತ್": 80,
    "ತೊಂಬತ್ತ": 90, "ತೊಂಬತ್": 90,
    "ನೂರ": 100, "ಇನ್ನೂರ": 200, "ಮುನ್ನೂರ": 300, "ನಾನೂರ": 400, "ನಾಲ್ಕುನೂರ": 400, "ಐನೂರ": 500, "ಆರುನೂರ": 600,
    "ಆರ್ನೂರ": 600, "ಏಳುನೂರ": 700, "ಏಳ್ನೂರ": 700, "ಎಂಟುನೂರ": 800, "ಎಂಟ್ನೂರ": 800, "ಒಂಬೈನೂರ": 900, "ಒಂಬತ್ತುನೂರ": 900,
    "ಸಾವಿರ": 1000, "ಲಕ್ಷ": 100000,
}
KN_SORTED = sorted(KN_STEMS, key=len, reverse=True)
KN_VOWEL = {"ೈ": "ಐ", "ೊ": "ಒ", "ೆ": "ಎ", "ಾ": "ಆ", "ೇ": "ಏ", "ೋ": "ಓ", "ಿ": "ಇ", "ೀ": "ಈ", "ು": "ಉ", "ೂ": "ಊ"}
DIGITS = str.maketrans("०१२३४५६७८९೦೧೨೩೪೫೬೭೮೯", "01234567890123456789")


def _kn_value(tok: str):
    half = 0.0
    if tok.endswith("ವರೆ"):  # ಎಂಟೂವರೆ = 8½
        half, tok = 0.5, tok[:-3]
    for s in KN_SORTED:
        if tok.startswith(s):
            v, rest = KN_STEMS[s], tok[len(s):]
            if rest.startswith("್"):  # e.g. ಆರ್ಡರ್ (order) is not ಆರು (six)
                continue
            if 20 <= v <= 90 and rest:  # ಇಪ್ಪತ್ತೈದು = 20 + ಐದು
                rest = KN_VOWEL.get(rest[0], "") + rest[1:] if rest[0] in KN_VOWEL else rest
                sub = _kn_value(rest)
                if sub and sub[0] < 10:
                    v += sub[0]
            return v + half, s
    return None


def word_value(tok: str):
    if tok in EN_NUM:
        return EN_NUM[tok]
    if tok in HI_NUM:
        return HI_NUM[tok]
    r = _kn_value(tok)
    return r[0] if r else None


def _combine(vals):
    total, cur, half = 0.0, 0.0, False
    for v in vals:
        if v == "साढ़े":
            half = True; continue
        if half and v < 100:
            v, half = v + 0.5, False
        if v == 0.5 and cur:
            cur += 0.5
        elif v == 100:
            cur = (cur or 1) * 100
        elif v >= 1000:
            total += (cur or 1) * v; cur = 0
        else:
            cur += v
    return total + cur


BOUNDARY = {",", ".", "and", "और", "ಮತ್ತು", "then", "फिर", "ಆಮೇಲೆ", "?", "!", "।"}


def tokenize(text: str) -> list:
    text = text.translate(DIGITS).replace("‌", "").replace("‍", "").replace("₹", " ").lower()
    text = re.sub(r"(\d),(\d)", r"\1\2", text)
    text = re.sub(r"and a half", "half", text)
    text = text.replace("साढ़े", " साढ़े ")
    toks = re.findall(r"\d+(?:\.\d+)?|[,.?!।]|[^\s,.?!।\d]+", text)
    out, run = [], []

    def flush():
        if run:
            out.append(("num", _combine(run))); run.clear()

    for tk in toks:
        if re.fullmatch(r"\d+(?:\.\d+)?", tk):
            flush(); out.append(("num", float(tk)))
        elif tk == "साढ़े":
            run.append("साढ़े")
        else:
            v = word_value(tk)
            if tk in ("half", "आधा") and not run and out and out[-1][0] == "num":
                out[-1] = ("num", out[-1][1] + 0.5)
            elif v is not None:
                run.append(v)
            else:
                flush(); out.append(("bnd" if tk in BOUNDARY else "w", tk))
    flush()
    return out


# ---------------------------------------------------------------- keywords
KEYS = {
    "earned": ["earn", "got", "made", "income", "collect", "कमा", "मिल", "ಗಳಿಸ", "ಸಿಕ್ಕ", "ಸಿಕ್ತ", "ಸಂಪಾದ", "ಬಂತು", "ಬಂದಿದೆ", "ಆದಾಯ"],
    "hours": ["hour", "hr", "घंट", "ಗಂಟೆ", "ಗಂಟ"],
    "orders": ["order", "deliver", "trip", "ऑर्डर", "आर्डर", "डिलीवरी", "ಆರ್ಡರ್", "ಡೆಲಿವರಿ"],
    "petrol": ["petrol", "fuel", "diesel", "charg", "पेट्रोल", "डीज़ल", "डीजल", "चार्ज", "ಪೆಟ್ರೋಲ್", "ಪೆಟ್ರೋಲ", "ಡೀಸೆಲ್", "ಚಾರ್ಜ್", "ಇಂಧನ"],
    "food": ["food", "lunch", "dinner", "breakfast", "meal", "tea", "snack", "khana", "खाना", "खाने", "नाश्त", "चाय", "भोजन",
             "ಊಟ", "ತಿಂಡಿ", "ಟೀ", "ಕಾಫಿ", "ಆಹಾರ"],
    "repairs": ["repair", "puncture", "service", "tyre", "tire", "मरम्मत", "रिपेयर", "पंक्चर", "सर्विस", "ರಿಪೇರಿ", "ಪಂಕ್ಚರ್",
                "ಸರ್ವೀಸ್", "ಸರ್ವಿಸ್"],
    "other": ["other", "parking", "recharge", "toll", "बाकी", "पार्किंग", "रिचार्ज", "ಇತರ", "ಪಾರ್ಕಿಂಗ್", "ರೀಚಾರ್ಜ್"],
}
GENERIC_SPEND = ["spent", "spend", "expense", "cost", "खर्च", "ಖರ್ಚ"]
NEGATIVE = ["no", "nothing", "none", "zero", "nope", "nahi", "नहीं", "नही", "ना", "कुछ", "ಇಲ್ಲ", "ಏನೂ", "ಬೇಡ"]


def _field_of(word: str):
    for f, ks in KEYS.items():
        if any(k in word for k in ks):
            return f, 0
    if any(k in word for k in GENERIC_SPEND):
        return "other", 2  # generic "spent" is a weaker hint than a named category
    return None


def parse(text: str) -> dict:
    """Return {'values': {field: number}, 'loose': [numbers with no keyword], 'negative': bool}."""
    toks = tokenize(text)
    vals, loose = {}, []
    for i, (kind, v) in enumerate(toks):
        if kind != "num":
            continue
        best = None
        for j, (k2, w) in enumerate(toks):
            if k2 != "w":
                continue
            fw = _field_of(w)
            if not fw:
                continue
            lo, hi = sorted((i, j))
            crossings = sum(1 for k in range(lo + 1, hi) if toks[k][0] in ("bnd", "num"))
            score = abs(i - j) + fw[1] + 3 * crossings
            if score <= 6 and (best is None or score < best[0]):
                best = (score, fw[0])
        if best:
            f = best[1]
            if f == "hours" and v > 20:
                f = "earned"
            vals[f] = vals.get(f, 0) + v if f in EXPENSES else v
        else:
            loose.append(v)
    words = [w for k, w in toks if k == "w"]
    negative = any(w == n or w.startswith(n) for w in words for n in NEGATIVE) and not vals and not loose
    return dict(values=vals, loose=loose, negative=negative)


# ---------------------------------------------------------------- conversation
Q = {
    "greet":   {"en": "Hello {name}! How much did you earn today?", "kn": "ನಮಸ್ಕಾರ {name}! ಇಂದು ನೀವು ಎಷ್ಟು ಗಳಿಸಿದಿರಿ?",
                "hi": "नमस्ते {name}! आज आपने कितना कमाया?"},
    "earned":  {"en": "How much did you earn today in total?", "kn": "ಇಂದು ಒಟ್ಟು ಎಷ್ಟು ಗಳಿಸಿದಿರಿ?", "hi": "आज कुल कितना कमाया?"},
    "hours":   {"en": "How many hours did you work?", "kn": "ಎಷ್ಟು ಗಂಟೆ ಕೆಲಸ ಮಾಡಿದಿರಿ?", "hi": "आपने कितने घंटे काम किया?"},
    "expenses": {"en": "Nice! How much did you spend today? On what?", "kn": "ಚೆನ್ನಾಗಿದೆ! ಇಂದು ಖರ್ಚು ಎಷ್ಟು ಆಯಿತು? ಯಾವುದಕ್ಕೆ?",
                 "hi": "बढ़िया! आज कितना खर्च हुआ? किस पर?"},
    "more":    {"en": "Any other expense? Like bike repair?", "kn": "ಬೇರೆ ಏನಾದರೂ ಖರ್ಚು ಇದೆಯಾ? ಬೈಕ್ ರಿಪೇರಿ?",
                "hi": "कोई और खर्च? जैसे बाइक रिपेयर?"},
    "done":    {"en": "Okay! You keep ₹{keep} today. Check the form and press Save.",
                "kn": "ಸರಿ! ಇಂದು ನೀವು ₹{keep} ಉಳಿಸಿಕೊಂಡಿರಿ. ಫಾರ್ಮ್ ನೋಡಿ, ಉಳಿಸಿ ಒತ್ತಿ.",
                "hi": "ठीक है! आज आपके पास ₹{keep} बचे। फ़ॉर्म देखकर सेव दबाइए।"},
    "again":   {"en": "Sorry, I didn't catch an amount. Please say it again.", "kn": "ಕ್ಷಮಿಸಿ, ಮೊತ್ತ ಕೇಳಿಸಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಹೇಳಿ.",
                "hi": "माफ़ कीजिए, रकम समझ नहीं आई। कृपया फिर से बोलिए।"},
}
SAMPLES = {
    "kn": {"earned": "ಇಂದು ಸಾವಿರದ ನಾನೂರು ರೂಪಾಯಿ ಸಿಕ್ತು, ಒಂಬತ್ತು ಗಂಟೆ ಕೆಲಸ ಮಾಡಿದೆ", "hours": "ಒಂಬತ್ತು ಗಂಟೆ",
           "expenses": "ಪೆಟ್ರೋಲ್‌ಗೆ ಇನ್ನೂರ ಐವತ್ತು, ಊಟಕ್ಕೆ ಎಂಬತ್ತು", "more": "ಇಲ್ಲ, ಬೇರೆ ಏನೂ ಇಲ್ಲ"},
    "hi": {"earned": "आज चौदह सौ रुपये कमाए, नौ घंटे काम किया", "hours": "नौ घंटे",
           "expenses": "पेट्रोल में ढाई सौ, खाने पर अस्सी", "more": "नहीं, कुछ नहीं"},
    "en": {"earned": "I earned one thousand four hundred rupees and worked 9 hours", "hours": "9 hours",
           "expenses": "250 on petrol and 80 for food", "more": "No, nothing else"},
}


def new_session(lang: str, name: str) -> dict:
    s = dict(lang=lang, fields={f: None for f in FIELDS}, asked_exp=False, asked_more=False, expect="earned",
             chat=[], done=False, turn=0)
    s["chat"].append(("bot", Q["greet"][lang].format(name=name)))
    return s


def keep(s) -> float:
    f = s["fields"]
    return (f["earned"] or 0) - sum(f[k] or 0 for k in EXPENSES)


def _next(s):
    f, L = s["fields"], s["lang"]
    if f["earned"] is None:
        s["expect"] = "earned"; return Q["earned"][L]
    if f["hours"] is None:
        s["expect"] = "hours"; return Q["hours"][L]
    if not s["asked_exp"] and all(f[k] is None for k in EXPENSES):
        s["expect"] = "expenses"; return Q["expenses"][L]
    if not s["asked_more"]:
        s["expect"] = "more"; return Q["more"][L]
    for k in EXPENSES + ["orders"]:
        if f[k] is None and k != "orders":
            f[k] = 0
    s["done"], s["expect"] = True, None
    return Q["done"][L].format(keep=f"{keep(s):,.0f}")


def answer(s: dict, text: str) -> dict:
    """Apply one spoken/typed answer to the session and append the next question."""
    s["turn"] += 1
    s["chat"].append(("me", text))
    r = parse(text)
    f, exp = s["fields"], s["expect"]
    for k, v in r["values"].items():
        f[k] = v
    loose = list(r["loose"])
    if loose and exp:
        tgt = {"earned": "earned", "hours": "hours", "expenses": "other", "more": "other"}[exp]
        f[tgt] = (f[tgt] or 0) + loose.pop(0) if tgt == "other" else loose.pop(0)
        if exp == "earned" and loose and f["hours"] is None and loose[0] <= 16:
            f["hours"] = loose.pop(0)
    understood = bool(r["values"]) or bool(r["loose"]) or r["negative"]
    if exp == "expenses" and understood:
        s["asked_exp"] = True
    if exp == "more" and understood:
        s["asked_more"] = True
    if not understood and exp in ("earned", "hours"):
        s["chat"].append(("bot", Q["again"][s["lang"]]))
        return s
    if exp == "expenses" and r["negative"]:
        s["asked_more"] = True
    s["chat"].append(("bot", _next(s)))
    return s


# ---------------------------------------------------------------- speech services
def transcribe(wav: bytes, lang: str) -> tuple[str | None, str | None]:
    """Speech to text with Google's free web speech service. Returns (text, error)."""
    try:
        import speech_recognition as sr
    except ImportError:
        return None, "SpeechRecognition is not installed (pip install SpeechRecognition)."
    rec = sr.Recognizer()
    try:
        with sr.AudioFile(io.BytesIO(wav)) as src:
            audio = rec.record(src)
        return rec.recognize_google(audio, language=STT_CODE[lang]), None
    except sr.UnknownValueError:
        return None, "unclear"
    except Exception as e:  # network or service error
        return None, f"service: {e.__class__.__name__}"


def speak(text: str, lang: str) -> bytes | None:
    """Text to speech (Google TTS, needs internet). Returns MP3 bytes or None."""
    try:
        from gtts import gTTS
        buf = io.BytesIO()
        gTTS(text=text, lang=lang).write_to_fp(buf)
        return buf.getvalue()
    except Exception:
        return None
