cd "C:\Users\Capablanka Chope\Downloads\football-predictor\football-predictor"

@'
# GoalCast ⚽ — Soccer Predictions & Live Scores

A Flashscore-inspired, soccer-only web app combining live scores, upcoming fixtures, historical results, formation-based lineups, and statistical match predictions.

Built with **FastAPI + PostgreSQL + Next.js 14**, powered by a **Dixon–Coles bivariate Poisson model** and live data from the **ESPN public soccer API**.

---

## Features

- **Live Tab** — In-play matches with live clock, current score, and model pick badge (auto-refreshes every 20s).
- **Next Tab** — Upcoming fixtures grouped by date and league with kickoff times and predicted scorelines.
- **Predictions Tab** — 1X2 probabilities, Over 2.5 goals, BTTS, and Top 5 exact scorelines for every fixture.
- **Results Tab** — Completed matches with full-time scores.
- **Lineups Tab** — Flashscore-style horizontal pitch rendering both teams in their actual formation (`4-2-3-1`, `3-5-2`, `4-3-3`, etc.) with substitutes and IN/OUT badges.
- **Leagues & Search** — Top 5 European leagues pinned, UEFA competitions & second divisions grouped by country, plus instant team search and per-league exact game counts.
- **Authentication UI** — GoalCast branded login / registration screen with demo account support (client-side local storage for MVP).
- **Model Calibration** — Backtest metrics displayed in the top bar (`log_loss`, `brier`, `accuracy`).

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | Next.js 14 (App Router), React 18, TypeScript, custom CSS |
| **Backend** | Python 3.11, FastAPI, Uvicorn, SQLAlchemy 2.0 |
| **Database** | PostgreSQL 16 |
| **ML / Stats** | NumPy, SciPy (`L-BFGS-B` optimizer), Pandas |
| **Model** | Dixon–Coles bivariate Poisson with exponential time-decay weighting |
| **Data Source** | ESPN Public Soccer API (no API key required) |
| **Deployment** | Neon (Postgres) · Render (FastAPI) · Vercel (Next.js) |

---

## Project Structure

```text
football-predictor/
├── backend/
│   ├── app/
│   │   ├── config.py        # Env loading
│   │   ├── db.py            # SQLAlchemy engine & session
│   │   ├── models.py        # League, Fixture, Prediction, BacktestResult
│   │   ├── ingestion.py     # ESPN scoreboard syncing (monthly + yearly fallback)
│   │   ├── predictor.py     # Vectorized Dixon-Coles fit & score grid
│   │   ├── evaluation.py    # Log loss, Brier score, accuracy
│   │   └── main.py          # FastAPI routes (/live, /next, /lineups, etc.)
│   ├── scripts/
│   │   ├── ingest.py        # Sync fixtures + generate predictions
│   │   └── backtest.py      # Walk-forward 70/30 backtest
│   └── requirements.txt
├── frontend/
│   ├── app/
│   │   ├── components/      # Sidebar, MatchList, LiveList, NextList, LineupPitch, Logo, LoginScreen...
│   │   ├── lib/leagues.ts   # League names, badges, countries
│   │   ├── globals.css      # Flashscore-inspired dark theme
│   │   ├── layout.tsx
│   │   └── page.tsx         # Main shell with tabs & filtering
│   ├── package.json
│   └── next.config.js
├── docker-compose.yml       # Local PostgreSQL 16 on host port 5433
└── README.md
