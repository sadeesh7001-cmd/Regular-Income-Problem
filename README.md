# monsoon-wallet

**Saving for a rainy day, literally.** A weatherproof weekly salary for Bengaluru delivery riders that turns irregular income into steady weekly pay, built on local demand forecasts and a smart safety buffer.

Team Quantum Leapers · The Big Hack 2.0 · Finance track, problem F1

## Web app (new)
The full web app (landing page, accounts, Google sign-in, lean-month planner, voice, SMS import, weather, calendar, email) is in [`web/`](web/README.md):
```bash
cd web && npm install && npm start   # http://localhost:3000
```

## Run it (Python pipeline and the original Streamlit prototype)
```bash
pip install -r requirements.txt

python src/generator/fetch_weather.py           # optional: real Bengaluru weather
python src/generator/generate_riders.py --n 1000
python src/forecast/forecaster.py
python src/simulation/run_simulation.py

python -m streamlit run app/main.py
```
The app opens in your browser. Click **Try the demo as Ravi** (or log in with mobile 9000000000, PIN 1234), or sign up with your own account. Accounts are saved locally in `data/users/` (git-ignored) with the PIN salted and hashed. Simulation results are printed by `run_simulation.py` and saved in `data/results/`.

## What's inside
| Folder | What it does |
|---|---|
| `src/generator/` | Synthetic riders, bills and daily earnings driven by rain, festivals, match nights and payday |
| `src/engine/` | Smart salary engine: safe weekly salary, safety buffer, debt and shortfall tracking |
| `src/forecast/` | LightGBM quantile forecasts: next week's low, likely and high income, and a cautious 4-week total |
| `src/simulation/` | 1,000 riders × 1 year: no tool vs save 20% vs monsoon-wallet (± forecast) |
| `app/` | Streamlit rider app: log in / create account (or demo), Home (today's advice, monthly slow-day savings plan, weekly earnings vs need, reserve, what's coming up with usual earning ranges and events), Add earnings, Bills (collected so far, mark as paid), Calendar (actual and predicted days), Forecast (next week, this month, last month), Log history (edit/delete), Profile, sign out |

**All rider data is synthetic.** Weather is real once you run `fetch_weather.py`; the festival list is approximate until replaced with the official Karnataka list.

## Monthly slow-day plan
Each month runs from the rider's start day (the 1st, or their salary day) to the day before the next one.
- **Daily need** = weekly need ÷ 7 (bills + personal expenses).
- **Slow day** = a day that earns, or is predicted to earn, less than the daily need. The month's **slow-day target** is the total of those gaps.
- **Good day** = earned more than usual for that weekday. The app advises saving the extra, but only until the month's target is reached.
- After every logged day the app gives one piece of advice: save ₹X, use ₹X from savings, nothing extra to save, or "slow days covered".

## Voice entry and languages

- **Add earnings** has voice entry and manual entry side by side. Tap the mic and speak in Kannada, Hindi or English.
  The app asks follow-up questions (total earned, hours, what you spent and on what, any other expense) and fills the
  manual form; nothing is saved until you press **Save today's entry**.
- Speech-to-text uses Google's free web speech service (`SpeechRecognition`) and questions are read aloud with `gTTS`.
  Both need internet. Without it, type the sentence in the box under the mic or press **Use a sample answer (demo)**.
- The parser (`app/voice.py`) understands numbers said as words, e.g. "ಸಾವಿರದ ನಾನೂರು", "चौदह सौ", "ढाई सौ",
  "one thousand four hundred", and matches each amount to petrol, food, repairs, other, hours or orders.
- Switch the whole app between **EN | ಕನ್ನಡ | हिन्दी** from the top bar or in Profile. Text lives in `app/i18n_text.py`
  (one line per string); please have native speakers check it.

## Recovery plan

If the month is heading for a loss, Home shows how many extra hours a day would close the gap by the end of the month:
loss = monthly need − (earned so far + predicted for the rest of the month); extra hours = loss ÷ what you keep per
hour (last 8 weeks) ÷ working days left, rounded up to the next half hour. Above 3 hours a day it says the reserve will
cover the gap instead. In the demo, **Add earnings → Add a slow week** shows it.
