# monsoon-wallet · web app

**Lean-month planner for people with irregular income** (The Big Hack 2.0 · Finance · F1). Team Quantum Leapers.

> People with irregular income run out of money in lean months, even when their income over the year would cover their needs.

monsoon-wallet predicts each rider's **lean months**, sizes a **reserve** to exactly what those months will be short,
tells them **how much to save on good days** to fill it in time, keeps **every bill paid**, and measures
**financial stability** every month.

## Quick start (Windows, Mac or Linux)

Needs **Node.js 18+** (https://nodejs.org). Python is optional (for the LightGBM model).

```bash
cd monsoon-wallet/web
npm install          # first time only
npm start            # → http://localhost:3000
```
Open http://localhost:3000 and click **Try the demo** (Ravi, a synthetic rider), or create an account.
The built app is already in `web/dist`. After changing the frontend run `npm run build`, or use `npm run dev`
for hot reload (frontend on http://localhost:5173).

Optional: copy `.env.example` to `.env` to switch on Google sign-in, Google Calendar and real email.

## What's in it

| Area | Details |
|---|---|
| **Pages / routes** | `/` landing · `/login` · `/signup` (4-step wizard) · `/onboarding` (after Google sign-in) · `/app` Home · `/app/add` · `/app/bills` · `/app/calendar` · `/app/forecast` · `/app/history` · `/app/notifications` · `/app/profile` · 404 |
| **Lean-month plan** | 12-month outlook (slow case), lean months marked, reserve target = largest cumulative shortfall + one week's cushion, harvest amount per good month, readiness %, "fill it by" date |
| **Stability score** | A month is stable when every bill and daily need is covered **without borrowing** and the reserve **never runs empty**. Shown as *X of Y months stable* plus a month grid |
| **Daily advice** | "Great day! Save ₹455", "Slow day: use ₹318 from your reserve", "Reserve is ready, ₹X is yours" |
| **Extra hours** | Catch-up plan for a short month (capped at 3 h/day for safety) or "fill the reserve faster" before lean months |
| **Bills** | Daily set-aside per bill, due dates, **top up from reserve**, mark as paid, reserve history, `.ics` export, **Google Calendar sync** |
| **Add earnings** | **Voice** (browser speech recognition in Kannada/Hindi/English with follow-up questions), **manual** form with expense split, **bank/UPI SMS import** (regex parser) |
| **Forecast** | Next week from the **LightGBM** quantile models (via Python) with a fallback; this month; last month; year ahead; reserve plan; stability |
| **Calendar** | Month view: actual, saved/used reserve, predicted days, **real weather** (Open-Meteo), Karnataka holidays |
| **Weather** | Open-Meteo forecast (next 16 days) and archive (past dates), free, no key |
| **Holidays** | Karnataka 2025 + 2026 lists built in; Google's "Holidays in India" calendar when a key or Google sign-in is available |
| **Auth** | Email + password (bcrypt), Google OAuth 2.0 (passport), demo accounts; JWT in an httpOnly cookie; rate limiting; helmet |
| **Database** | SQLite (`web/data/monsoon.db`, better-sqlite3): users, bills, entries, reserve_moves, notifications, cache |
| **Email** | nodemailer: welcome email, bill due, lean month ahead, reserve ready, monthly stability, test email. Daily job at 8:00 IST (node-cron) |
| **Languages** | English, ಕನ್ನಡ, हिन्दी across the whole app (`client/src/text.js`, please have native speakers review) |
| **Regex** | `server/lib/parse.js`: number words in 3 languages, expense keywords, UPI/bank SMS (credits, debits, dates, platforms, categories), validation (mobile, email, password) |

## How the numbers work

- **Daily need** = (bills set aside per week + food & household per week) ÷ 7.
- **Each day**: surplus above the daily need first repays any loan, then fills the reserve up to its target, the rest is free to spend. A shortfall comes out of the reserve; if the reserve is empty that is borrowing (an unstable month).
- **Monthly outlook**: the rider's recent daily earnings (last 8 weeks, de-seasonalised) × the month's seasonal index learned from the rider data (`data/simulated/daily.csv`, 1,000 riders). Planned on the **slow case** (≈ 20th percentile).
- **Reserve target**: walk month by month through the next 12 months adding (slow-case income − need); the deepest dip is what the reserve must hold, plus one week's need.
- **Next week**: LightGBM p20/p50/p80 models (`models/`, trained by `src/forecast/forecaster.py`) through `src/forecast/predict_cli.py`. Without Python it uses the rider's last 8 weeks.

## Data honesty

All rider data is **synthetic** (the demo rider Ravi and the 1,000 training riders). Weather is real when the server can reach Open-Meteo. Match nights are a sample schedule. The 2026 holiday list follows the Karnataka government list as reported in the press (lunar dates can shift). The reserve and bill pots are virtual envelopes: no money moves.

## Tests

```bash
npm test     # end-to-end API test on a throwaway database (demo, entries, bills, voice, SMS, calendar, signup, login)
```

## Project layout
```
web/
  server/   index.js · config.js · db.js · auth.js · routes/{auth,api}.js
            lib/{money,dashboard,forecast,season,weather,calendar,parse,mailer,notify,demo,dates}.js · test/smoke.js
  client/   index.html · src/{App,main,api,i18n,text}.js(x) · components/ · pages/
  dist/     built frontend (served by the server)
```
