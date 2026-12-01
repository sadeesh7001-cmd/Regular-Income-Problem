"""
monsoon-wallet rider app.

    python -m streamlit run app/main.py

Log in / create account (or try the demo as Ravi) -> Home, Add earnings, Bills, Calendar, Forecast,
Log history, Profile -> Sign out.   Demo login: mobile 9000000000, PIN 1234.
"""
from __future__ import annotations

import calendar as calmod
from datetime import date, timedelta

import pandas as pd
import plotly.graph_objects as go
import streamlit as st

import logic as L
import planner as P
import voice as V
from i18n import t, set_lang, lang, LANG_NAMES, dd, db, monfull, WD

NAVY, TEAL, SKY, AMBER, GREEN, RED, INK, GREY = ("#0B2230", "#12707A", "#3FA7C9", "#F2A541", "#1E9E62",
                                                   "#D64545", "#14232C", "#5B6B73")
st.set_page_config(page_title="monsoon-wallet", page_icon="☂️", layout="wide", initial_sidebar_state="collapsed")

st.markdown("""<style>
#MainMenu, footer, [data-testid="stToolbar"], [data-testid="stDecoration"], [data-testid="stSidebar"],
[data-testid="stSidebarCollapsedControl"], [data-testid="collapsedControl"] {display:none !important;}
header[data-testid="stHeader"] {display:none !important;}
.stApp {background:#F3F7F9;}
.block-container {padding-top:1rem; padding-bottom:3rem; max-width:1240px;}
h1,h2,h3 {color:#0B2230; letter-spacing:-.4px;}
[role="tablist"] {gap:4px !important; background:#EAF2F5; padding:5px; border-radius:14px; border:none; margin:4px 0 6px;}
[role="tablist"] [role="tab"] {height:42px; padding:0 16px !important; border-radius:10px !important; border:none !important;}
[role="tablist"] [role="tab"] p {font-weight:650; font-size:14.5px; color:#3D5560;}
[role="tablist"] [role="tab"][aria-selected="true"] {background:#12707A !important; box-shadow:0 4px 10px rgba(18,112,122,.3);}
[role="tablist"] [role="tab"][aria-selected="true"] p {color:#fff !important;}
[data-testid="stTabsHighlight"], .stTabs [data-baseweb="tab-highlight"], .stTabs [data-baseweb="tab-border"] {display:none !important;}
.card {background:#fff; border-radius:20px; padding:20px 22px; border:1px solid #E6EEF1; box-shadow:0 4px 18px rgba(11,34,48,.06); margin-bottom:14px;}
.title {font-size:30px; font-weight:800; color:#0B2230; letter-spacing:-.6px; margin-top:6px;}
.purpose {font-size:15px; color:#5B6B73; margin:2px 0 18px;}
.lbl {font-size:13px; color:#5B6B73; margin-bottom:2px;} .muted {font-size:13px; color:#5B6B73;}
.mid {font-size:26px; font-weight:800; color:#0B2230;} .big {font-size:40px; font-weight:800; letter-spacing:-1px;}
.chip {display:inline-block; font-size:12.5px; font-weight:700; padding:4px 11px; border-radius:20px;}
.bar {height:10px; border-radius:6px; background:#E6EEF0; overflow:hidden;} .bar i {display:block; height:100%; border-radius:6px;}
.brand {font-weight:800; font-size:22px; color:#0B2230; padding-top:6px;} .brand span {color:#F2A541;}
.stButton > button, .stFormSubmitButton > button {border-radius:12px; font-weight:700;}
.stButton > button[kind="primary"], .stFormSubmitButton > button[kind="primary"] {background:#12707A; border:none;}
[data-testid="stForm"] {background:#fff; border:1px solid #E6EEF1; border-radius:20px; padding:22px;}
.login-hero {background:linear-gradient(150deg,#0B2230,#0F4C5C 55%,#12707A); border-radius:28px; padding:56px 48px; color:#fff;
  min-height:600px; position:relative; overflow:hidden; box-shadow:0 18px 40px rgba(11,34,48,.22);}
.login-hero .name {font-size:46px; font-weight:800; letter-spacing:-1px;} .login-hero .name span {color:#F2A541;}
.ben {display:flex; gap:14px; margin:18px 0;} .ben .ic {width:44px; height:44px; border-radius:12px; background:rgba(255,255,255,.14);
  display:flex; align-items:center; justify-content:center; font-size:20px; flex-shrink:0;}
.rain i {position:absolute; width:2px; background:linear-gradient(to bottom,transparent,rgba(140,214,235,.55));}
.day {border-radius:14px; padding:9px 11px; height:88px;}
.st-key-voicebox {background:#fff; border:1.5px solid #BFDDE5; border-radius:20px; padding:20px 22px; box-shadow:0 6px 22px rgba(18,112,122,.10);}
.st-key-voicebox [data-testid="stAudioInput"] {border:2px solid #F2A541; border-radius:14px; background:#FFF8EC;}
</style>""", unsafe_allow_html=True)

ICON = {"rent": "🏠", "emi": "🏍️", "phone": "📱", "school": "🎓", "home": "🏡", "loan": "💳", "ev": "⚡", "insurance": "🛡️"}


def rs(v):
    return "—" if v is None else f"₹{int(round(float(v))):,}"


def icon_for(name):
    n = name.lower()
    return next((v for k, v in ICON.items() if k in n), "🧾")


def header(title, purpose):
    st.markdown(f"<div class='title'>{title}</div><div class='purpose'>{purpose}</div>", unsafe_allow_html=True)


def save():
    L.save_user(st.session_state.user)


def html(s):
    st.markdown(s, unsafe_allow_html=True)


def lang_code():
    u = st.session_state.get("user")
    name = u["profile"].get("language", "English") if u else st.session_state.get("pre_lang", "English")
    return LANG_NAMES.get(name, "en")


def lang_switch(key):
    """EN | ಕನ್ನಡ | हिन्दी switch. Changes the whole app straight away."""
    opts = {"EN": "English", "ಕನ್ನಡ": "ಕನ್ನಡ", "हिन्दी": "हिन्दी"}
    cur = {v: k for k, v in opts.items()}
    u = st.session_state.get("user")
    now = u["profile"].get("language", "English") if u else st.session_state.get("pre_lang", "English")

    def changed():
        pick = st.session_state.get(key) or cur.get(now, "EN")
        if u:
            u["profile"]["language"] = opts[pick]; save()
        else:
            st.session_state.pre_lang = opts[pick]
    st.session_state[key] = cur.get(now, "EN")
    st.segmented_control("Language", list(opts), key=key, on_change=changed, label_visibility="collapsed")


# ================================================================ LOG IN / CREATE ACCOUNT
def login_page():
    left, right = st.columns([1.15, 1], gap="large")
    with left:
        drops = "".join(f"<i style='left:{(k * 37) % 100}%;top:{(k * 53) % 100}%;height:{18 + (k * 7) % 30}px;"
                        f"opacity:{.3 + (k % 5) / 10}'></i>" for k in range(45))
        bens = [("💵", t("A steady amount to spend every week"), t("Even when your earnings go up and down.")),
                ("🧾", t("Bills set aside automatically"), t("Rent and EMIs are ready on the due date.")),
                ("🛟", t("A reserve for slow weeks"), t("Good weeks fill it. Slow weeks use it.")),
                ("🎤", t("Speak in your own language"), t("Log your day by voice in Kannada, Hindi or English."))]
        html(f"""<div class='login-hero'><div class='rain'>{drops}</div><div style='position:relative'>
          <div style='font-size:58px'>☂️</div><div class='name'>monsoon<span>-</span>wallet</div>
          <div style='font-size:20px;opacity:.9;margin:6px 0 34px'>{t("Saving for a rainy day, literally.")}</div>
          {''.join(f"<div class='ben'><div class='ic'>{i}</div><div><b style='font-size:16px'>{a}</b><div style='font-size:14px;opacity:.8'>{b}</div></div></div>" for i, a, b in bens)}
          <div style='margin-top:30px;font-size:12.5px;opacity:.7'>Team Quantum Leapers · The Big Hack 2.0</div></div></div>""")
    with right:
        _, sw = st.columns([1, 1.3])
        with sw:
            lang_switch("lang_login")
        mode = st.session_state.get("auth_mode", "login")
        if mode == "login":
            html(f"<div style='height:30px'></div><div style='font-size:12px;font-weight:700;letter-spacing:1.5px;color:#3FA7C9'>{t('WELCOME BACK')}</div>"
                 f"<div class='title' style='margin:4px 0 16px'>{t('Log in to your wallet')}</div>")
            mobile = st.text_input(t("Mobile number"), placeholder=t("10-digit mobile number"), key="li_m")
            pin = st.text_input(t("4-digit PIN"), type="password", max_chars=4, key="li_p")
            if st.button(t("Log in"), type="primary", width="stretch"):
                u = L.login(mobile, pin)
                if u:
                    st.session_state.user = u; st.rerun()
                st.error(t("That mobile number and PIN don't match an account."))
            c1, c2 = st.columns(2)
            if c1.button(t("Create an account"), width="stretch"):
                st.session_state.auth_mode = "signup"; st.session_state.su_step = 1; st.session_state.su = {}; st.rerun()
            if c2.button(t("▶  Try the demo as Ravi"), width="stretch"):
                u = L.demo_login()
                P.demo_mark_paid(u, P.today(u))
                u["profile"]["language"] = st.session_state.get("pre_lang", u["profile"].get("language", "English"))
                L.save_user(u)
                st.session_state.user = u; st.rerun()
            st.caption(t("Demo login: {m} · PIN {p}. Demo data is synthetic.", m=L.DEMO_MOBILE, p=L.DEMO_PIN))
        else:
            signup()


def signup():
    step, su = st.session_state.get("su_step", 1), st.session_state.setdefault("su", {})
    html(f"<div style='height:10px'></div><div class='title'>{t('Create your account')}</div>"
         f"<div class='purpose'>{t('Takes 2 minutes. We never ask for Aadhaar, bank passwords or card numbers.')}</div>")
    names = [t("You"), t("Your work"), t("Your money & bills")]
    html("<div style='display:flex;gap:10px;align-items:center;margin-bottom:16px'>" + "".join(
        f"<div style='width:28px;height:28px;border-radius:50%;background:{TEAL if i + 1 <= step else '#E3ECEF'};color:{'#fff' if i + 1 <= step else GREY};"
        f"display:flex;align-items:center;justify-content:center;font-weight:700'>{i + 1}</div><b style='color:{NAVY if i + 1 == step else '#8A9AA2'}'>{n}</b>"
        + ("<div style='flex:1;height:2px;background:#E3ECEF'></div>" if i < 2 else "") for i, n in enumerate(names)) + "</div>")
    if step == 1:
        su["name"] = st.text_input(t("Your name"), su.get("name", ""))
        su["mobile"] = st.text_input(t("Mobile number"), su.get("mobile", ""), placeholder=t("10 digits"))
        a, b = st.columns(2)
        pin = a.text_input(t("Choose a 4-digit PIN"), type="password", max_chars=4)
        pin2 = b.text_input(t("Confirm PIN"), type="password", max_chars=4)
        su["language"] = st.session_state.get("pre_lang", "English")
        a, b = st.columns(2)
        if a.button(t("Back to log in"), width="stretch"):
            st.session_state.auth_mode = "login"; st.rerun()
        if b.button(t("Next: your work →"), type="primary", width="stretch"):
            m = L.clean_mobile(su["mobile"])
            if not su["name"].strip():
                st.error(t("Please enter your name."))
            elif len(m) != 10:
                st.error(t("Please enter a 10-digit mobile number."))
            elif L.account_exists(m):
                st.error(t("This mobile number already has an account. Log in instead."))
            elif not (pin.isdigit() and len(pin) == 4 and pin == pin2):
                st.error(t("PINs must be 4 digits and match."))
            else:
                su["pin"] = pin; st.session_state.su_step = 2; st.rerun()
    elif step == 2:
        zones = ["Koramangala", "HSR Layout", "BTM Layout", "Indiranagar", "Whitefield", "Electronic City",
                 "Jayanagar", "Marathahalli", "Hebbal", "Yelahanka", "Other"]
        su["zone"] = st.selectbox(t("Area you usually work in"), zones)
        su["platforms"] = st.multiselect(t("Platforms you work on"), ["Swiggy", "Zomato", "Zepto", "Blinkit", "Uber Eats", "Other"], default=["Swiggy"])
        su["vehicle"] = st.selectbox(t("Vehicle"), ["petrol_bike", "ev_rental", "bicycle"],
                                     format_func=lambda v: t({"petrol_bike": "Petrol bike", "ev_rental": "Rented EV", "bicycle": "Bicycle"}[v]))
        a, b = st.columns(2)
        su["work_days"] = a.slider(t("Days a week you plan to work"), 1, 7, 6)
        su["planned_hours"] = b.slider(t("Hours per working day"), 2.0, 14.0, 9.0, 0.5)
        a, b = st.columns(2)
        if a.button(t("← Back"), width="stretch"):
            st.session_state.su_step = 1; st.rerun()
        if b.button(t("Next: your money →"), type="primary", width="stretch"):
            st.session_state.su_step = 3; st.rerun()
    else:
        a, b, c = st.columns(3)
        su["starting_savings"] = a.number_input(t("Savings you have now (₹)"), 0, 500000, 2000, 500)
        su["living_costs"] = b.number_input(t("Food & household per week (₹)"), 0, 50000, 2000, 100)
        su["debt"] = c.number_input(t("Money you owe lenders (₹)"), 0, 500000, 0, 500)
        su["cycle_day"] = st.number_input(t("Your month starts on day (1 = 1st of the month, or your salary day)"), 1, 28, 1)
        st.markdown(f"**{t('Your bills')}**")
        bills = st.data_editor(pd.DataFrame([dict(bill="Rent", amount=6000, frequency="Monthly", due_day=5),
                                             dict(bill="Bike EMI", amount=3200, frequency="Monthly", due_day=7),
                                             dict(bill="Phone recharge", amount=299, frequency="Every 28 days", due_day=1)]),
                               num_rows="dynamic", width="stretch", key="su_bills",
                               column_config={"bill": t("Bill"), "amount": st.column_config.NumberColumn(t("Amount (₹)"), min_value=0, step=100),
                                              "frequency": st.column_config.SelectboxColumn(t("How often"), options=list(L.FREQ)),
                                              "due_day": st.column_config.NumberColumn(t("Due day"), min_value=1, max_value=31)})
        a, b = st.columns(2)
        if a.button(t("← Back"), width="stretch"):
            st.session_state.su_step = 2; st.rerun()
        if b.button(t("Create my account"), type="primary", width="stretch"):
            prof = dict(name=su["name"].strip(), language=su.get("language", "English"), platforms=su["platforms"],
                        zone=su["zone"], vehicle=su["vehicle"], work_days=su["work_days"], planned_hours=su["planned_hours"],
                        starting_savings=su["starting_savings"], living_costs=su["living_costs"], debt=su["debt"],
                        cycle_day=int(su.get("cycle_day", 1)),
                        demo=False, start_date=str(date.today()))
            bl = bills.dropna(subset=["bill"]).fillna({"amount": 0, "frequency": "Monthly", "due_day": 1}).to_dict("records")
            user = L.create_account(dict(profile=prof, bills=bl, log=[], reserve_out=[]), su["mobile"], su["pin"])
            for k in ("su", "su_step", "auth_mode"):
                st.session_state.pop(k, None)
            st.session_state.user = user; st.rerun()


# ================================================================ SHARED WIDGETS
ADV_STYLE = {"save": ("#F2FBF6", "#CDEBDA", GREEN), "slow": ("#EEF8FB", "#BFDDE5", TEAL),
             "covered": ("#FFF8EC", "#F6DDB2", "#9A6100"), "normal": ("#fff", "#E6EEF1", INK), "none": ("#fff", "#E6EEF1", GREY)}


def advice_card(a, label):
    bg, bd, col = ADV_STYLE[a["kind"]]
    return (f"<div class='card' style='background:{bg};border-color:{bd}'><div class='lbl'>{label}</div>"
            f"<div style='display:flex;gap:14px;align-items:center'><div style='font-size:38px'>{a['icon']}</div>"
            f"<div><div style='font-size:21px;font-weight:800;color:{col}'>{a['title']}</div>"
            f"<div class='muted' style='font-size:14px;margin-top:2px'>{a['body']}</div></div></div></div>")


def plan_card(plan, compact=False):
    tgt, sv = plan["target"], plan["saved"]
    pct = 100 if tgt <= 0 else min(100, int(100 * sv / tgt))
    left = plan["slow_left"]
    n = 3 if compact else 6
    chips = "".join(f"<span class='chip' style='background:#FFE9E9;color:{RED};margin:3px 4px 0 0'>{dd(x['date'])}"
                    f"{' · ' + x['why'].split(':')[0] if x.get('why') else ''}</span>" for x in left[:n])
    more = f"<span class='muted'> +{len(left) - n}</span>" if len(left) > n else ""
    status = (t("🎉 No slow days expected this month.") if tgt <= 0 else
              (t("✅ This month's slow days are covered.") if plan["remaining"] <= 0 else
               t("Still to save: <b>{r}</b> on your next good days.", r=rs(plan["remaining"]))))
    return (f"<div class='card'><div class='lbl'>{t('🗓️ Slow-day plan · {a} – {b}', a=db(plan['start']), b=db(plan['end']))}</div>"
            f"<div class='mid'>{t('{s} of {g} saved', s=rs(sv), g=rs(tgt))}</div>"
            f"<div class='bar' style='margin:10px 0 8px;height:12px'><i style='width:{max(pct, 2)}%;background:linear-gradient(90deg,{TEAL},{GREEN})'></i></div>"
            f"<div class='muted' style='font-size:14px'>{status}</div>"
            f"{('<div style=margin-top:10px><div class=lbl>' + t('Slow days still ahead') + '</div>' + chips + more + '</div>') if left else ''}</div>")


def hours_text(h):
    whole, half = int(h), (h - int(h)) >= 0.5
    return (str(whole) if whole else "") + ("½" if half else "") or "½"


def recovery_card(rc):
    if rc["too_much"]:
        return (f"<div class='card' style='border:2px solid {AMBER};background:#FFFBF4;text-align:center;padding:24px 20px'>"
                f"<div style='font-size:42px'>🛟</div><div style='font-size:15px;color:#B5761A;font-weight:700;margin-top:6px'>"
                f"{t('Recovery plan · You are {s} short this month', s=rs(rc['short']))}</div>"
                f"<div style='font-size:22px;font-weight:800;color:{NAVY};line-height:1.25;margin:10px 0 6px'>"
                f"{t('Too much to make up by working longer')}</div>"
                f"<div class='muted' style='font-size:14px'>{t('Your reserve will cover the gap. Rest well and stay safe.')}</div></div>")
    return (f"<div class='card' style='border:2px solid {AMBER};background:#FFFBF4;text-align:center;padding:24px 20px'>"
            f"<div style='font-size:42px'>⏱️</div><div style='font-size:15px;color:#B5761A;font-weight:700;margin-top:6px'>"
            f"{t('Recovery plan · You are {s} short this month', s=rs(rc['short']))}</div>"
            f"<div style='font-size:28px;font-weight:800;color:{NAVY};line-height:1.2;margin:10px 0 6px'>"
            f"{t('Work <span style=color:#E08A12>{h} hours</span><br>extra each day', h=hours_text(rc['extra']))}</div>"
            f"<div class='muted' style='font-size:15px'>{t('to catch up by {d}', d=db(rc['end']))}</div></div>")


# ================================================================ HOME
def page_home(u, R, today):
    header(t("Home"), t("Your weekly earnings against what you need, today's advice, and how to stay on track this month."))
    ess = R["essentials"]; bills_wk = float(L.bills_df(u)["weekly"].sum()); pers = float(u["profile"]["living_costs"])
    h = R["history"]; res = P.reserve(u, R)
    last = h.iloc[-1] if len(h) else None
    a, b, c = st.columns(3, gap="medium")
    a.markdown(f"<div class='card'><div class='lbl'>{t('🎯 Weekly need')}</div><div class='mid'>{rs(ess)}</div>"
               f"<div class='muted'>{t('{b} bills + {p} personal', b=rs(bills_wk), p=rs(pers))}</div></div>", unsafe_allow_html=True)
    if last is not None:
        diff = last["net"] - ess
        msg = (f"<span style='color:{GREEN}'>{t('{d} above your need ✓', d=rs(diff))}</span>" if diff >= 0
               else f"<span style='color:{RED}'>{t('{d} below your need', d=rs(-diff))}</span>")
        b.markdown(f"<div class='card'><div class='lbl'>{t('💼 Last week earned')} · {last['week_start'].day}–{db(last['week_start'] + timedelta(days=6))}</div>"
                   f"<div class='mid'>{rs(last['net'])}</div><div class='muted'>{msg}</div></div>", unsafe_allow_html=True)
    else:
        b.markdown(f"<div class='card'><div class='lbl'>{t('💼 Last week earned')}</div><div class='mid'>—</div>"
                   f"<div class='muted'>{t('Shows after your first full week')}</div></div>", unsafe_allow_html=True)
    debt = f"<div style='font-size:13px;opacity:.9'>{t('Owed to lenders: {d}', d=rs(R['state'].debt))}</div>" if R["state"].debt > 0 else ""
    c.markdown(f"<div class='card' style='background:linear-gradient(135deg,#12707A,#3FA7C9);color:#fff;border:none'>"
               f"<div style='font-size:13px;opacity:.9'>{t('🛟 Reserve')}</div><div class='mid' style='color:#fff'>{rs(res)}</div>"
               f"<div style='font-size:13px;opacity:.9'>{t('covers about {n} slow weeks', n=f'{res / max(ess, 1):.1f}')}</div>{debt}</div>", unsafe_allow_html=True)

    plan = P.month_plan(u, R, today)
    main, side = st.columns([2.1, 1], gap="medium")
    with main:
        a1, a2 = st.columns([1, 1.1], gap="medium")
        a1.markdown(advice_card(P.advice_for(plan["today"], plan), f"{t('Today’s advice')} · {dd(today)}"), unsafe_allow_html=True)
        a2.markdown(plan_card(plan, compact=True), unsafe_allow_html=True)
        if len(h):
            tail = h.tail(10)
            x = [db(d) for d in tail["week_start"]]
            net = tail["net"].clip(lower=0)
            base = net.clip(upper=ess)
            over = [v if v > 0 else None for v in (net - ess).clip(lower=0)]
            gap = [v if v > 0 else None for v in (ess - net).clip(lower=0)]
            fig = go.Figure()
            fig.add_bar(x=x, y=base, name=t("Bills & personal"), marker_color=TEAL, hovertemplate="₹%{y:,.0f}<extra></extra>")
            fig.add_bar(x=x, y=over, name=t("Extra → reserve"), marker_color=AMBER, hovertemplate="₹%{y:,.0f}<extra></extra>")
            fig.add_bar(x=x, y=gap, name=t("Short → from reserve"), marker=dict(color="#FBD3D3", line=dict(color=RED, width=1.5),
                        pattern=dict(shape="/", fgcolor=RED, size=6)), hovertemplate="₹%{y:,.0f}<extra></extra>")
            fig.add_scatter(x=x, y=[max(v, ess) for v in net], mode="text", text=[f"₹{v / 1000:.1f}k" for v in tail["net"]],
                            textposition="top center", showlegend=False, hoverinfo="skip", textfont=dict(size=12, color=INK))
            fig.add_scatter(x=[None], y=[None], mode="lines", name=t("Weekly need {e}", e=rs(ess)),
                            line=dict(color=NAVY, width=2.5, dash="dash"))
            fig.add_hline(y=ess, line=dict(color=NAVY, width=2.5, dash="dash"))
            fig.update_layout(barmode="stack", height=360, bargap=0.35, plot_bgcolor="white", paper_bgcolor="white",
                              margin=dict(l=10, r=10, t=70, b=10), legend=dict(orientation="h", y=1.2, x=0, xanchor="left", font=dict(size=12)),
                              yaxis=dict(visible=False, range=[0, max(net.max(), ess) * 1.18]), font=dict(family="Inter, sans-serif"),
                              title=dict(text=f"<b>{t('Weekly earnings')}</b>", x=0.01, y=0.97, font=dict(size=17, color=INK)))
            st.plotly_chart(fig, width="stretch", config={"displayModeBar": False})
            S = L.week_statement(u, last)
            if S["lean"]:
                html(f"<div class='card' style='background:#EEF8FB'>🛟 {t('<b>Last week:</b> you earned {e}, less than your need. <b>{f} came from your reserve</b>, so your bills and personal expenses were still covered.', e=rs(S['earned']), f=rs(S['from_buffer']))}</div>")
            else:
                html(f"<div class='card' style='background:#F2FBF6;border-color:#CDEBDA'>💰 {t('<b>Last week:</b> you earned {e}. {n} went to bills and personal expenses, and <b>{r} went to your reserve</b>.', e=rs(S['earned']), n=rs(ess), r=rs(S['to_buffer']))}</div>")
        else:
            html(f"<div class='card'>📈 {t('Your weekly chart appears after your first full week of earnings. Start in <b>Add earnings</b>.')}</div>")

    with side:
        rc = P.recovery(u, R, today)
        if rc:
            html(recovery_card(rc))
        if not len(h):
            html(f"<div class='card muted'>{t('Predictions start after your first full week.')}</div>")
            return
        p = P.predict_days(u, R, today + timedelta(days=1), 7)
        rows = ""
        for r in p.itertuples():
            if r.off:
                what, eff, rng = "😴 " + t("Day off"), "", "—"
            else:
                what = r.why[0].split(":")[0] if r.why else t("Usual day")
                col = GREEN if r.effect_pct > 0 else RED
                eff = f" <b style='color:{col}'>{r.effect_pct:+d}%</b>" if r.effect_pct else ""
                rng = f"{rs(r.lo)}–{rs(r.hi)}" if r.hi else "—"
            rows += (f"<div style='display:flex;justify-content:space-between;align-items:center;gap:8px;padding:9px 0;border-bottom:1px dashed #EAF0F2;font-size:14px'>"
                     f"<div><b>{dd(r.date)}</b> · {what}{eff}</div><div class='muted' style='white-space:nowrap'>{rng}</div></div>")
        html(f"<div class='card'><b style='font-size:16px'>{t('📅 What’s coming up')}</b>"
             f"<div class='muted' style='font-size:12.5px;margin:2px 0 4px'>{t('Event effect · your usual earning range that day')}</div>{rows}</div>")
        ev = P.later_events(u, today, limit=4)
        if ev:
            er = "".join(f"<div style='display:flex;gap:10px;align-items:center;padding:8px 0;border-bottom:1px dashed #EAF0F2;font-size:13.5px'>"
                         f"<span style='font-size:20px'>{e['icon']}</span><div style='flex:1'><b>{dd(e['date'])}</b><div class='muted'>{e['title']}</div></div>"
                         f"<b style='color:{GREEN if e['pct'] > 0 else RED}'>{e['pct']:+d}%</b></div>" for e in ev)
            html(f"<div class='card'><b style='font-size:16px'>{t('🎉 Big days later')}</b>{er}</div>")


# ================================================================ ADD EARNINGS
ADD_KEYS = dict(add_h=8.0, add_e=1000, add_o=0, add_pet=0, add_food=0, add_rep=0, add_oth=0)


def voice_panel(u):
    p = u["profile"]
    vlang = {"en": "English", "kn": "ಕನ್ನಡ", "hi": "हिन्दी"}[lang_code()]
    with st.container(key="voicebox"):
        html(f"<div style='display:flex;justify-content:space-between;align-items:center'><b style='font-size:18px'>🎤 {t('Voice entry')}</b>"
             f"<span class='chip' style='background:{AMBER};color:{NAVY}'>{t('Quickest')}</span></div>"
             f"<div class='muted' style='margin:2px 0 10px'>{t('Speak your day. The app asks about anything missing and fills the form.')}</div>")
        if st.session_state.get("vlang_app") != vlang:  # voice language follows the app language when that changes
            st.session_state.vlang_sel, st.session_state.vlang_app = vlang, vlang
        pick = st.segmented_control(t("Speak in"), list(V.LANGS), key="vlang_sel")
        L_ = V.LANGS.get(pick or vlang, "en")
        s = st.session_state.get("vs")
        if s is None or s["lang"] != L_:
            s = st.session_state.vs = V.new_session(L_, p["name"].split()[0])
        bubbles = ""
        for who, txt in s["chat"][-6:]:
            if who == "bot":
                bubbles += (f"<div style='max-width:85%;background:#fff;border:1px solid #E3ECEF;border-radius:16px;border-top-left-radius:5px;"
                            f"padding:10px 14px;margin:8px 0;font-size:15px'>🔊 {txt}</div>")
            else:
                bubbles += (f"<div style='max-width:85%;margin:8px 0 8px auto;background:{TEAL};color:#fff;border-radius:16px;border-top-right-radius:5px;"
                            f"padding:10px 14px;font-size:15px'>{txt}</div>")
        html(f"<div style='background:#F7FBFC;border-radius:16px;padding:6px 12px;margin-bottom:10px'>{bubbles}</div>")
        if st.session_state.get("vs_speak", True):
            last_bot = next((x for w, x in reversed(s["chat"]) if w == "bot"), None)
            if s["turn"] > 0 and last_bot and st.session_state.get("vs_spoken") != (s["turn"], last_bot):
                mp3 = V.speak(last_bot, L_)
                st.session_state.vs_spoken = (s["turn"], last_bot)
                if mp3:
                    st.audio(mp3, format="audio/mp3", autoplay=True)

        def apply(text):
            V.answer(s, text)
            f = s["fields"]
            for k, key in (("earned", "add_e"), ("hours", "add_h"), ("orders", "add_o"), ("petrol", "add_pet"),
                           ("food", "add_food"), ("repairs", "add_rep"), ("other", "add_oth")):
                if f[k] is not None:
                    st.session_state[key] = min(16.0, float(f[k])) if key == "add_h" else min(20000 if key == "add_e" else 150 if key == "add_o" else 20000, int(f[k]))

        if not s["done"]:
            audio = st.audio_input(t("Tap the mic and answer"), key=f"mic_{s['turn']}_{L_}")
            if audio is not None:
                with st.spinner(t("Listening…")):
                    text, err = V.transcribe(audio.getvalue(), L_)
                if text:
                    apply(text); st.rerun()
                elif err == "unclear":
                    st.warning(t("Sorry, I couldn't hear that clearly. Try again, or type it below."))
                else:
                    st.warning(t("Speech service not reachable ({e}). Type your answer below or use a sample answer.", e=err))
            a, b = st.columns([3, 1.3], vertical_alignment="bottom")
            typed = a.text_input(t("Or type what you'd say"), key=f"vtype_{s['turn']}", placeholder=V.SAMPLES[L_].get(s["expect"], ""))
            if b.button(t("Send"), key=f"vsend_{s['turn']}", width="stretch") and typed.strip():
                apply(typed); st.rerun()
            if st.button(t("▶ Use a sample answer (demo)"), key=f"vsample_{s['turn']}", width="stretch"):
                apply(V.SAMPLES[L_][s["expect"]]); st.rerun()
        else:
            html(f"<div style='background:#F2FBF6;border-radius:12px;padding:12px 14px'>✅ {t('All filled in. Check the form and press <b>Save today’s entry</b>.')}</div>")
        c1, c2 = st.columns(2)
        st.session_state.vs_speak = c1.toggle(t("🔊 Read questions aloud"), value=st.session_state.get("vs_speak", True))
        if c2.button(t("↺ Start over"), width="stretch"):
            st.session_state.pop("vs", None); st.rerun()


def page_add(u, R, today):
    if st.session_state.pop("reset_add", False):
        for k in list(ADD_KEYS) + ["add_day"]:
            st.session_state.pop(k, None)
        st.session_state.pop("vs", None)
    for k, v in ADD_KEYS.items():
        st.session_state.setdefault(k, v)
    header(t("Add earnings"), t("Log today by speaking or by typing. Both fill the same entry."))
    default_day = (today + timedelta(days=1)).date() if u["profile"].get("demo") else date.today()
    if st.session_state.get("add_day_base") != default_day:  # new day logged elsewhere: move the form to the next day
        st.session_state.add_day = st.session_state.add_day_base = default_day
    left, right = st.columns([1, 1.15], gap="large")
    with left:
        voice_panel(u)
    with right:
        with st.container(border=True):
            html(f"<div style='display:flex;justify-content:space-between'><b style='font-size:18px'>⌨️ {t('Manual entry')}</b>"
                 f"<span class='chip' style='background:#F1F6F8;color:#4A626C'>{t('Type it in')}</span></div>")
            a, b = st.columns(2)
            day = a.date_input(t("Date"), key="add_day")
            hours = b.number_input(t("Hours worked"), 0.0, 16.0, step=0.5, key="add_h")
            a, b = st.columns(2)
            earned = a.number_input(t("Total earned (₹) · incl. surge & tips"), 0, 20000, step=50, key="add_e")
            orders = b.number_input(t("Orders delivered (optional)"), 0, 150, key="add_o")
            html(f"<div class='lbl' style='margin-top:4px'>{t('Today’s expenses (₹)')}</div>")
            c = st.columns(4)
            pet = c[0].number_input(t("⛽ Petrol"), 0, 20000, step=10, key="add_pet")
            food = c[1].number_input(t("🍚 Food"), 0, 20000, step=10, key="add_food")
            rep = c[2].number_input(t("🔧 Repairs"), 0, 20000, step=10, key="add_rep")
            oth = c[3].number_input(t("➕ Other"), 0, 20000, step=10, key="add_oth")
            costs = pet + food + rep + oth
            html(f"<div style='background:#F2FBF6;border-radius:14px;padding:14px 18px;display:flex;justify-content:space-between;align-items:center;margin:6px 0 12px'>"
                 f"<span style='font-size:15px'>{t('You keep today')}</span><b style='font-size:26px;color:{GREEN}'>{rs(earned - costs)}</b></div>")
            plan = P.month_plan(u, R, today)
            html(advice_card(P.preview_advice(u, R, plan, pd.Timestamp(day), earned - costs), t("What to do with today's money")))
            if st.button(t("✓ Save today’s entry"), type="primary", width="stretch"):
                u["log"] = [x for x in u["log"] if x["date"] != str(day)]
                u["log"].append(dict(date=str(day), hours=hours, planned_hours=float(u["profile"]["planned_hours"]),
                                     orders=orders, earned=earned, costs=costs, petrol=pet, food=food, repairs=rep, other=oth))
                save()
                pl = P.month_plan(u, L.run(u), P.today(u))
                dd_ = next((x for x in pl["days"] if x["date"] == pd.Timestamp(day)), None)
                st.session_state.last_advice = P.advice_for(dd_, pl) if dd_ else None
                st.session_state.reset_add = True
                st.rerun()
            if st.session_state.get("last_advice"):
                a = st.session_state.pop("last_advice")
                st.toast(a["title"], icon=a["icon"])
            st.caption(t("Made a mistake? Edit any day in Log history."))

    c1, c2, c3 = st.columns([1, 1.1, 1], gap="medium")
    c1.markdown(plan_card(P.month_plan(u, R, today), compact=True), unsafe_allow_html=True)
    cur = R["current"]
    so_far = float(cur["net"]) if cur is not None else 0.0
    ess = R["essentials"]; pct = min(100, int(100 * so_far / max(ess, 1)))
    msg = (t("{m} more this week covers all bills and personal expenses.", m=rs(ess - so_far)) if so_far < ess
           else t("Need covered ✓ Extra {x} goes to your reserve.", x=rs(so_far - ess)))
    c2.markdown(f"<div class='card'><div class='lbl'>{t('This week so far')}</div><div class='mid'>{rs(so_far)} <span class='muted' style='font-weight:400'>{t('of {e} needed', e=rs(ess))}</span></div>"
                f"<div class='bar' style='margin:12px 0 8px'><i style='width:{pct}%;background:{TEAL}'></i></div><div class='muted'>{msg}</div></div>", unsafe_allow_html=True)
    if u["profile"].get("demo"):
        with c3:
            html(f"<div class='card' style='background:#FFF8EC;border-color:#F6DDB2'><b>{t('Demo shortcuts')}</b><div class='muted'>{t('Add Ravi’s real next days from the demo data.')}</div></div>")
            a, b = st.columns(2)
            if a.button(t("⚡ Next day"), width="stretch"):
                u["log"] += L.demo_next_days(u, 1); save(); st.rerun()
            if b.button(t("⚡ Next week"), width="stretch"):
                u["log"] += L.demo_next_days(u, 7); save(); st.rerun()
            if st.button(t("🤒 Add a slow week (rider was unwell)"), width="stretch"):
                days = L.demo_next_days(u, 7)
                for x in days:  # earns about 40% of normal: shows the recovery plan on Home
                    x["earned"], x["costs"], x["hours"] = round(x["earned"] * .4), round(x["costs"] * .4), round(x["hours"] * .4, 1)
                u["log"] += days; save(); st.rerun()


# ================================================================ BILLS
def page_bills(u, R, today):
    header(t("Bills"), t("How much each bill is, and how much has been collected for it so far. When you pay a bill, tap <b>Mark as paid</b>: that amount is taken out and collecting starts again."))
    B = P.bill_status(u, today)
    if B.empty:
        st.info(t("No bills yet. Add one below."))
    cols = st.columns(2, gap="medium")
    for k, x in enumerate(B.itertuples()):
        pct = int(100 * x.collected / max(x.amount, 1))
        overdue = x.days_left < 0
        due_chip = (f"<span class='chip' style='background:#FFE1E1;color:{RED}'>{t('Overdue · was due {d}', d=db(x.due))}</span>" if overdue else
                    f"<span class='chip' style='background:{'#FFF0D6' if x.days_left <= 5 else '#EEF6F8'};color:{'#9A6100' if x.days_left <= 5 else TEAL}'>{t('Due {d} · in {n} days', d=db(x.due), n=x.days_left)}</span>")
        need = max(0, x.amount - x.collected)
        note = (t("{n} more needed by {d}", n=rs(need), d=db(x.due)) if need > 0 else t("Fully collected ✓ Ready to pay"))
        paid = f"<span class='chip' style='background:#D9F5E7;color:{GREEN}'>{t('Last paid {d} ✓', d=db(x.last_paid))}</span>" if x.last_paid is not None else ""
        with cols[k % 2]:
            html(f"""<div class='card' style='margin-bottom:6px'><div style='display:flex;justify-content:space-between;align-items:flex-start;gap:8px'>
              <div style='display:flex;gap:14px;align-items:center'><div style='width:52px;height:52px;border-radius:14px;background:#EEF6F8;display:flex;align-items:center;justify-content:center;font-size:26px'>{icon_for(x.bill)}</div>
              <div><div style='font-weight:800;font-size:18px'>{x.bill}</div><div class='muted'>{x.per_month}</div></div></div>{due_chip}</div>
              <div style='display:flex;justify-content:space-between;align-items:flex-end;margin-top:16px'>
               <div><div class='lbl'>{t('Collected so far')}</div><div style='font-size:24px;font-weight:800'>{rs(x.collected)} <span class='muted' style='font-size:14px;font-weight:400'>{t('of {a}', a=rs(x.amount))}</span></div></div>
               <div class='muted'>{pct}%</div></div>
              <div class='bar' style='margin:8px 0 10px'><i style='width:{max(pct, 2)}%;background:{GREEN if pct >= 80 else SKY}'></i></div>
              <div style='display:flex;justify-content:space-between;align-items:center'><span class='muted'>{note}</span>{paid}</div></div>""")
            urgent = overdue or x.days_left <= 7 or pct >= 90
            if st.button(t("✓ Mark {b} as paid", b=x.bill), key=f"pay_{x.idx}", type="primary" if urgent else "secondary", width="stretch"):
                short = max(0.0, x.amount - x.collected)
                u["bills"][x.idx]["last_paid"] = str(today.date())
                if short > 0:
                    u.setdefault("reserve_out", []).append(dict(date=str(today.date()), bill=x.bill, amount=short))
                save()
                st.toast(t("{b} paid.", b=x.bill) + " " + (t("{s} came from your reserve.", s=rs(short)) if short else t("Collecting starts again.")), icon="✅")
                st.rerun()
            html("<div style='height:10px'></div>")
    with st.expander(t("＋ Add or edit bills")):
        rows = pd.DataFrame(u["bills"]) if u["bills"] else pd.DataFrame(columns=["bill", "amount", "frequency", "due_day"])
        for c in ("bill", "amount", "frequency", "due_day"):
            if c not in rows:
                rows[c] = None
        ed = st.data_editor(rows[["bill", "amount", "frequency", "due_day"]], num_rows="dynamic", width="stretch", key="bill_edit",
                            column_config={"bill": t("Bill"), "amount": st.column_config.NumberColumn(t("Amount (₹)"), min_value=0, step=100),
                                           "frequency": st.column_config.SelectboxColumn(t("How often"), options=list(L.FREQ)),
                                           "due_day": st.column_config.NumberColumn(t("Due day"), min_value=1, max_value=31)})
        if st.button(t("Save bills"), type="primary"):
            old = {b["bill"]: b.get("last_paid") for b in u["bills"]}
            new = ed.dropna(subset=["bill"]).fillna({"amount": 0, "frequency": "Monthly", "due_day": 1}).to_dict("records")
            for b in new:
                b["last_paid"] = old.get(b["bill"])
            u["bills"] = new; save(); st.rerun()


# ================================================================ CALENDAR
def page_calendar(u, R, today):
    ym = st.session_state.setdefault("cal_month", (today.year, today.month))
    y, m = ym
    top_l, top_r = st.columns([4, 1.2])
    with top_l:
        header(f"{t('Calendar')} · {monfull(m)} {y}", t("What you earned each day. Days after today show what you'll probably earn."))
    with top_r:
        html("<div style='height:18px'></div>")
        a, b = st.columns(2)
        if a.button(t("‹ Prev"), width="stretch"):
            st.session_state.cal_month = (y - 1, 12) if m == 1 else (y, m - 1); st.rerun()
        if b.button(t("Next ›"), width="stretch"):
            st.session_state.cal_month = (y + 1, 1) if m == 12 else (y, m + 1); st.rerun()
    d = L.log_df(u)
    logged = {r.date.normalize(): r.net for r in d.itertuples()} if not d.empty else {}
    first, ndays = pd.Timestamp(y, m, 1), calmod.monthrange(y, m)[1]
    last = pd.Timestamp(y, m, ndays)
    pred = {}
    if len(R["history"]) and last > today:
        horizon = min(int((last - today).days), 45)
        if horizon > 0:
            p = P.predict_days(u, R, today + timedelta(days=1), horizon)
            pred = {r.date.normalize(): r for r in p.itertuples()}
    cells = "".join(f"<div class='muted' style='text-align:center;font-weight:700;padding:4px 0'>{x}</div>" for x in
                    WD[lang()]) + "<div></div>" * first.dayofweek
    earned = to_come = 0.0
    plan = P.month_plan(u, R, today)
    pdays = {x["date"]: x for x in plan["days"]}
    for k in range(1, ndays + 1):
        dte = pd.Timestamp(y, m, k)
        ring = f"box-shadow:0 0 0 3px {AMBER};" if dte == today else ""
        if dte <= today:
            if dte in logged:
                v = logged[dte]; earned += v
                body = (f"<div style='font-size:17px;font-weight:800;color:{'#8A9AA2' if v == 0 else NAVY}'>{t('Off') if v == 0 else rs(v)}</div>")
                bg = "#E3F4F8;border:1px solid #BFDDE5" if v >= 1400 else "#fff;border:1px solid #E3ECEF"
            else:
                body, bg = f"<div class='muted'>{t('not logged')}</div>", "#fff;border:1px solid #EEF3F5"
        elif dte in pred:
            r = pred[dte]; to_come += r.expected
            body = (f"<div style='font-size:15px;font-weight:700;color:{SKY}'>{t('Usually off') if r.off else '~' + rs(r.expected)}</div>"
                    f"<div style='font-size:11px;color:#8A9AA2'>{(r.why[0].split(':')[0] if r.why else t('predicted')) if not r.off else ''}</div>")
            bg = "repeating-linear-gradient(135deg,#F7FBFC,#F7FBFC 8px,#EFF6F8 8px,#EFF6F8 16px);border:1.5px dashed #BFDDE5"
        else:
            body, bg = "", "#FAFCFD;border:1px solid #F0F4F6"
        px = pdays.get(dte)
        tag = ""
        if px is not None and px["kind"] == "past" and px["save"] > 0:
            tag = f"<div style='font-size:11px;font-weight:700;color:{GREEN}'>💰 {t('save')} {rs(px['save'])}</div>"
            bg = "#EAF7F0;border:1px solid #BDE5CF"
        elif px is not None and px["weak"] and px["kind"] in ("past", "future"):
            tag = f"<div style='font-size:11px;font-weight:700;color:{RED}'>{t('slow')} · −{rs(px['gap'])}</div>"
            bg = ("#FFF1F1;border:1px solid #F7CFCF" if px["kind"] == "past"
                  else "repeating-linear-gradient(135deg,#FFF6F6,#FFF6F6 8px,#FDEBEB 8px,#FDEBEB 16px);border:1.5px dashed #F2B8B8")
        cells += (f"<div class='day' style='background:{bg};{ring}'><div class='muted' style='font-size:12px'>{k}{' · ' + t('today') if dte == today else ''}</div>{body}{tag}</div>")
    need = R["essentials"] * ndays / 7
    g, s = st.columns([3, 1], gap="medium")
    g.markdown(f"<div class='card'><div style='display:grid;grid-template-columns:repeat(7,1fr);gap:8px'>{cells}</div></div>", unsafe_allow_html=True)
    with s:
        if (y, m) == (today.year, today.month):
            tgt, sv = plan["target"], plan["saved"]
            pct = 100 if tgt <= 0 else min(100, int(100 * sv / tgt))
            html(f"<div class='card'><div class='lbl'>{t('Saved for slow days')}</div><div class='mid'>{rs(sv)} <span class='muted' style='font-size:14px;font-weight:400'>{t('of {a}', a=rs(tgt))}</span></div>"
                 f"<div class='bar' style='margin:8px 0 4px'><i style='width:{max(pct, 2)}%;background:{GREEN}'></i></div>"
                 f"<div class='muted'>{t('{n} slow days still ahead', n=len(plan['slow_left']))}</div></div>")
        html(f"<div class='card'><div class='lbl'>{t('Earned this month')}</div><div class='mid'>{rs(earned)}</div></div>")
        if to_come:
            html(f"<div class='card'><div class='lbl'>{t('Probably still to come')}</div><div class='mid' style='color:{SKY}'>~{rs(to_come)}</div></div>")
        tot = earned + to_come
        html(f"<div class='card'><div class='lbl'>{t('{m}, likely total', m=monfull(m))}</div><div class='mid'>{'~' if to_come else ''}{rs(tot)}</div>"
             f"<div class='muted'>{t('Need for {m}: {n}', m=monfull(m), n=rs(need))}</div></div>")
        html(f"<div class='card' style='font-size:13px'><div>⬜ {t('Earned')}</div><div>🟩 {t('Good day: save the extra')}</div>"
             f"<div>🟥 {t('Slow day: below daily need')}</div><div>▨ {t('Predicted')}</div>"
             f"<div><span style='color:{AMBER}'>◯</span> {t('Today')}</div></div>")


# ================================================================ FORECAST
def page_forecast(u, R, today):
    header(t("Forecast"), t("Next week, this month, and how last month went."))
    fc = R["forecast"]; ess = R["essentials"]
    c1, c2, c3 = st.columns(3, gap="medium")
    with c1:
        if fc["p20"] is None:
            html(f"<div class='card'>{t('Needs at least one full week of earnings.')}</div>")
        else:
            p = P.predict_days(u, R, today + timedelta(days=1), 7)
            best = p[~p["off"]].sort_values("expected", ascending=False).head(2)
            ok = fc["p20"] >= ess
            verdict = (t("✅ Even a slow week covers your <b>{e}</b> need.", e=rs(ess)) if ok else
                       t("⚠️ A slow week could fall {s} short. Your reserve ({r}) covers it.", s=rs(ess - fc['p20']), r=rs(P.reserve(u, R))))
            html(f"""<div class='card' style='border-top:5px solid {TEAL}'><div style='font-size:12px;font-weight:700;letter-spacing:1.5px;color:{TEAL}'>
              {t('NEXT WEEK')} · {(today + timedelta(days=1)).day}–{db(today + timedelta(days=7))}</div>
              <div class='lbl' style='margin-top:12px'>{t("You'll probably earn")}</div><div class='big' style='color:{TEAL}'>{rs(fc['p50'])}</div>
              <div class='muted'>{t('Slow case {a} · good case {b}', a=rs(fc['p20']), b=rs(fc['p80']))}</div>
              <div class='bar' style='margin:14px 0 6px;height:12px'><i style='width:100%;background:linear-gradient(90deg,{AMBER},{TEAL},{SKY})'></i></div>
              <div style='background:{'#F2FBF6' if ok else '#FFF8EC'};border-radius:12px;padding:12px;margin-top:12px;font-size:14px'>{verdict}</div>
              <div class='muted' style='margin-top:12px'>{t('Best days')}: {', '.join(f'<b>{dd(r.date)}</b>' for r in best.itertuples())}</div>
              <div class='muted' style='margin-top:6px'>{t('From {s}.', s=fc['source'])}</div></div>""")
    with c2:
        mstart = pd.Timestamp(today.year, today.month, 1); mend = mstart + pd.offsets.MonthEnd(0)
        d = L.log_df(u)
        so_far = float(d[(d["date"] >= mstart) & (d["date"] <= today)]["net"].sum()) if not d.empty else 0.0
        rest = 0.0
        if fc["p50"] is not None and mend > today:
            rest = float(P.predict_days(u, R, today + timedelta(days=1), int((mend - today).days))["expected"].sum())
        need = ess * mend.day / 7; tot = so_far + rest
        ok = tot >= need
        msg = (t("✅ On track. About <b>{x}</b> extra for your reserve.", x=rs(tot - need)) if ok
               else t("⚠️ About {x} short. Your reserve will cover the gap.", x=rs(need - tot)))
        html(f"""<div class='card' style='border-top:5px solid {SKY}'><div style='font-size:12px;font-weight:700;letter-spacing:1.5px;color:{SKY}'>
          {t('THIS MONTH')} · {monfull(today.month)}</div>
          <div class='lbl' style='margin-top:12px'>{t('Likely total')}</div><div class='big' style='color:{NAVY}'>~{rs(tot)}</div>
          <div class='muted'>{t('{a} earned + ~{b} still to come', a=rs(so_far), b=rs(rest))}</div>
          <div class='lbl' style='margin-top:14px'>{t('Need for {m}: {n}', m=monfull(today.month), n=rs(need))}</div>
          <div class='bar' style='height:12px'><i style='width:{min(100, int(100 * tot / max(need, 1)))}%;background:{GREEN if ok else AMBER}'></i></div>
          <div style='background:{'#F2FBF6' if ok else '#FFF8EC'};border-radius:12px;padding:12px;margin-top:12px;font-size:14px'>{msg}</div></div>""")
    with c3:
        prev = (pd.Timestamp(today.year, today.month, 1) - timedelta(days=1))
        S = P.month_summary(u, R, prev.year, prev.month)
        if S is None:
            html(f"<div class='card' style='border-top:5px solid #8A9AA2'>{t('No full weeks in {m} yet.', m=monfull(prev.month))}</div>")
        else:
            rows = [(t("Bills"), S["bills"]), (t("Personal expenses"), S["personal"]), (t("Extra spending money"), S["extra"]),
                    (t("Added to reserve"), S["reserve_in"]), (t("Old loan paid back"), S["repaid"]),
                    (t("Taken from reserve (slow weeks)"), -S["reserve_out"]), (t("Borrowed"), -S["borrowed"])]
            rr = "".join(f"<div style='display:flex;justify-content:space-between;padding:7px 0;border-bottom:1px dashed #EAF0F2;font-size:14px'>"
                         f"<span>{k}</span><b>{'−' if v < 0 else ''}{rs(abs(v))}</b></div>" for k, v in rows if abs(v) >= 1)
            slow = ", ".join(db(w) for w in S["slow"]) or t("none")
            html(f"""<div class='card' style='border-top:5px solid #8A9AA2'><div style='font-size:12px;font-weight:700;letter-spacing:1.5px;color:{GREY}'>
              {t('LAST MONTH')} · {monfull(prev.month)}</div>
              <div class='lbl' style='margin-top:12px'>{t('You earned')}</div><div class='big' style='color:{NAVY}'>{rs(S['earned'])}</div>
              <div class='muted'>{t('{n} days worked · weeks of {a}–{b}', n=S['days_worked'], a=db(S['first']), b=db(S['last']))}</div>
              <div style='margin-top:10px'>{rr}</div><div class='muted' style='margin-top:8px'>{t('Slow weeks')}: {slow}</div></div>""")


# ================================================================ LOG HISTORY
def page_history(u, R, today):
    header(t("Log history"), t("Every day you logged. Tap <b>Edit</b> to fix a day; your weeks, bills and reserve update automatically."))
    d = L.log_df(u)
    if d.empty:
        st.info(t("Nothing logged yet.")); return
    months = sorted({(x.year, x.month) for x in d["date"]}, reverse=True)
    labels = [f"{monfull(mo)} {yy}" for yy, mo in months]
    pick = st.segmented_control(t("Month"), labels, default=labels[0], label_visibility="collapsed") or labels[0]
    yy, mo = months[labels.index(pick)]
    md = d[(d["date"].dt.year == yy) & (d["date"].dt.month == mo)].sort_values("date", ascending=False)
    html(f"<div class='muted' style='margin:4px 0 8px'>{t('{n} days logged · {k} kept', n=len(md), k=rs(md['net'].sum()))}</div>")
    widths = [1.6, 1, 1, 1.2, 1.2, 1.2, 1.6]
    with st.container(border=True):
        hdr = st.columns(widths)
        for c, h in zip(hdr, [t("Date"), t("Hours"), t("Orders"), t("Earned"), t("Costs"), t("You kept"), ""]):
            c.markdown(f"<span class='muted'><b>{h}</b></span>", unsafe_allow_html=True)
        editing = st.session_state.get("edit_date")
        for r in md.itertuples():
            ds = r.date.strftime("%Y-%m-%d")
            c = st.columns(widths, vertical_alignment="center")
            if editing == ds:
                c[0].markdown(f"**{dd(r.date)}**")
                h_ = c[1].number_input("h", 0.0, 16.0, float(r.hours), 0.5, key=f"eh_{ds}", label_visibility="collapsed")
                o_ = c[2].number_input("o", 0, 150, int(r.orders), key=f"eo_{ds}", label_visibility="collapsed")
                e_ = c[3].number_input("e", 0, 20000, int(r.earned), 50, key=f"ee_{ds}", label_visibility="collapsed")
                k_ = c[4].number_input("c", 0, 20000, int(r.costs), 50, key=f"ec_{ds}", label_visibility="collapsed")
                c[5].markdown(f"<b style='color:{GREEN}'>{rs(e_ - k_)}</b>", unsafe_allow_html=True)
                s1, s2 = c[6].columns(2)
                if s1.button(t("Save"), key=f"sv_{ds}", type="primary"):
                    for x in u["log"]:
                        if x["date"] == ds:
                            x.update(hours=h_, orders=o_, earned=e_, costs=k_)
                    save(); st.session_state.edit_date = None; st.rerun()
                if s2.button(t("Cancel"), key=f"cn_{ds}"):
                    st.session_state.edit_date = None; st.rerun()
            else:
                c[0].markdown(f"**{dd(r.date)}**")
                c[1].write(f"{r.hours:g} h"); c[2].write(f"{int(r.orders)}")
                c[3].write(rs(r.earned)); c[4].write(rs(r.costs)); c[5].markdown(f"**{rs(r.net)}**")
                s1, s2 = c[6].columns(2)
                if s1.button(t("✏️ Edit"), key=f"ed_{ds}"):
                    st.session_state.edit_date = ds; st.rerun()
                if s2.button(t("Delete"), key=f"dl_{ds}"):
                    u["log"] = [x for x in u["log"] if x["date"] != ds]; save(); st.rerun()


# ================================================================ PROFILE
def page_profile(u, R, today):
    p = u["profile"]
    header(t("Profile"), t("Your details and settings. Change them any time."))
    a, b = st.columns([1.2, 1], gap="medium")
    veh = t({"petrol_bike": "Petrol bike", "ev_rental": "Rented EV", "bicycle": "Bicycle"}.get(p["vehicle"], p["vehicle"]))
    info = [(t("Name"), p["name"]), (t("Mobile"), "••••••" + u["auth"]["mobile"][-4:]), (t("Area"), p["zone"]),
            (t("Platforms"), ", ".join(p.get("platforms", []))), (t("Vehicle"), veh),
            (t("Plan"), t("{d} days · {h} hours a day", d=p['work_days'], h=f"{p['planned_hours']:g}"))]
    grid = lambda items: "".join(f"<div style='display:flex;justify-content:space-between;padding:11px 0;border-bottom:1px dashed #EAF0F2'>"
                                 f"<span class='muted' style='font-size:14px'>{k}</span><b>{v}</b></div>" for k, v in items)
    with a:
        html(f"<div class='card'><div style='display:flex;gap:16px;align-items:center;margin-bottom:8px'><div style='width:60px;height:60px;border-radius:50%;"
             f"background:#E3F4F8;font-size:28px;display:flex;align-items:center;justify-content:center'>👤</div><div><div class='mid'>{p['name']}</div>"
             f"<div class='muted'>{t('Delivery rider · Bengaluru')}{' · ' + t('demo account') if p.get('demo') else ''}</div></div></div>{grid(info)}</div>")
        with st.expander(t("✏️ Edit details")):
            with st.form("edit_profile"):
                name = st.text_input(t("Name"), p["name"])
                zones = ["Koramangala", "HSR Layout", "BTM Layout", "Indiranagar", "Whitefield", "Electronic City",
                         "Jayanagar", "Marathahalli", "Hebbal", "Yelahanka", "Other"]
                zone = st.selectbox(t("Area"), zones, index=zones.index(p["zone"]) if p["zone"] in zones else 0)
                wd_ = st.slider(t("Days a week"), 1, 7, int(p["work_days"]))
                hr = st.slider(t("Hours a day"), 2.0, 14.0, float(p["planned_hours"]), 0.5)
                if st.form_submit_button(t("Save"), type="primary"):
                    p.update(name=name, zone=zone, work_days=wd_, planned_hours=hr); save(); st.rerun()
    with b:
        # language picker with previews
        html(f"<div style='font-weight:800;font-size:17px'>{t('Language · ಭಾಷೆ · भाषा')}</div>"
             f"<div class='muted' style='margin-bottom:8px'>{t('Choose the language for the whole app. Voice entry works in all three.')}</div>")
        prev_ = {"English": ("Your safe pay this week", "Today's advice", "Add earnings"),
                 "ಕನ್ನಡ": ("ಈ ವಾರದ ಸುರಕ್ಷಿತ ಮೊತ್ತ", "ಇಂದಿನ ಸಲಹೆ", "ಗಳಿಕೆ ಸೇರಿಸಿ"),
                 "हिन्दी": ("इस हफ़्ते की सुरक्षित रकम", "आज की सलाह", "कमाई जोड़ें")}
        cols = st.columns(3)
        for col, (name, (x1, x2, x3)) in zip(cols, prev_.items()):
            on = p.get("language", "English") == name
            col.markdown(f"<div style='border:{'2.5px solid ' + TEAL if on else '1px solid #E3ECEF'};border-radius:14px;padding:10px 12px;background:{'#F2FAFB' if on else '#fff'};"
                         f"font-size:12.5px;line-height:1.8;min-height:118px'><b style='font-size:15px'>{name}</b><br>💵 {x1}<br>💡 {x2}<br>➕ {x3}</div>", unsafe_allow_html=True)
            if col.button(("✓ " if on else "") + name, key=f"lang_pick_{name}", type="primary" if on else "secondary", width="stretch"):
                p["language"] = name; save(); st.rerun()
        html("<div style='height:12px'></div>")
        money = [(t("Food & household"), t("{a} a week", a=rs(p['living_costs']))), (t("Savings when you joined"), rs(p.get("starting_savings", 0))),
                 (t("Month starts on"), t("day {d} of each month", d=int(p.get('cycle_day', 1))))]
        html(f"<div class='card'><div style='font-weight:800;margin-bottom:4px'>{t('Money settings')}</div>{grid(money)}</div>")
        with st.expander(t("✏️ Edit money settings")):
            with st.form("edit_money"):
                lv = st.number_input(t("Food & household per week (₹)"), 0, 50000, int(p["living_costs"]), 100)
                cd = st.number_input(t("Month starts on day"), 1, 28, int(p.get("cycle_day", 1)))
                if st.form_submit_button(t("Save"), type="primary"):
                    p.update(living_costs=lv, cycle_day=int(cd)); save(); st.rerun()
        if st.button(t("Sign out of monsoon-wallet"), key="so2", width="stretch"):
            st.session_state.clear(); st.rerun()


# ================================================================ ROUTER
set_lang(lang_code())
if "user" not in st.session_state:
    login_page()
    st.stop()

u = st.session_state.user
u.setdefault("reserve_out", [])
today = P.today(u)
R = L.run(u)

h1, h2, h3, h4 = st.columns([3.4, 2.2, 1.9, 0.9], vertical_alignment="center")
h1.markdown("<div class='brand'>☂️ monsoon<span>-</span>wallet</div>", unsafe_allow_html=True)
h2.markdown(f"<div style='text-align:right;font-weight:650'>👤 {u['profile']['name']}"
            f"{' <span class=chip style=background:#FFF0D6;color:#9A6100>DEMO</span>' if u['profile'].get('demo') else ''}"
            f"<div class='muted'>{t('Today')}: {dd(today)} {today.year}</div></div>", unsafe_allow_html=True)
with h3:
    lang_switch("lang_top")
if h4.button(t("Sign out"), width="stretch"):
    st.session_state.clear(); st.rerun()

tabs = st.tabs([f"🏠 {t('Home')}", f"➕ {t('Add earnings')}", f"🧾 {t('Bills')}", f"📅 {t('Calendar')}",
                f"🌦️ {t('Forecast')}", f"📝 {t('Log history')}", f"👤 {t('Profile')}"])
for tab, fn in zip(tabs, (page_home, page_add, page_bills, page_calendar, page_forecast, page_history, page_profile)):
    with tab:
        fn(u, R, today)
html(f"<div class='muted' style='text-align:center;margin-top:30px'>{t('monsoon-wallet prototype · Team Quantum Leapers · demo data is synthetic')}</div>")
