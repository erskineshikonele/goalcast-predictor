# GoalCast ⚽ — Soccer Predictions & Live Scores

**Live app:** https://goalcast-predictor.vercel.app  
**API:** https://goalcast-predictor.onrender.com  
**API docs (Swagger):** https://goalcast-predictor.onrender.com/docs  
**Repository:** https://github.com/erskineshikonele/goalcast-predictor

[![Live App](https://img.shields.io/badge/Live%20App-goalcast--predictor.vercel.app-14dc4b?style=flat-square)](https://goalcast-predictor.vercel.app)
[![API](https://img.shields.io/badge/API-goalcast--predictor.onrender.com-001e28?style=flat-square)](https://goalcast-predictor.onrender.com)
[![API Docs](https://img.shields.io/badge/API%20Docs-Swagger-3b9dff?style=flat-square)](https://goalcast-predictor.onrender.com/docs)

> Note: the Render free backend sleeps after 15 minutes of inactivity, so the first request after idle may take ~50 seconds.

A Flashscore-inspired, soccer-only web app combining live scores, upcoming fixtures, historical results, formation-based lineups, real accounts, a leaderboard, a custom lineup simulator, and statistical match predictions.

Built with **FastAPI + PostgreSQL + Next.js 14**, powered by a **Dixon–Coles bivariate Poisson model** and live data from the **ESPN public soccer API**.

---

## Features

### Match Data
- **Live** — In-play matches with live clock, current score, live win probability bar (Home / Draw / Away % updated for the current score and minute), and model pick badge. Auto-refreshes every 20 seconds.
- **Upcoming** — Grouped by date and league with kickoff times, countdown timers, predicted scorelines, and pick badges. Filter pills: All fixtures, Predicted, +EV Value.
- **Results** — Completed matches with full-time scores.
- **Match Detail** with three tabs:
  - **Prediction** — 1X2, Over 2.5, BTTS, Top 5 scorelines, Betway market vs fair odds with +EV badges.
  - **Context** — Head-to-head last 5, both teams' last-5 form (W/D/L pills, PPG, GF/GA), and league table rank.
  - **Lineups** — Flashscore-style horizontal pitch with formation-accurate positioning (GK / DEF / MID / FWD groups, mirrored left/right for the away team), substitutes, and an injury / availability alert banner.
- **League Tables** — Full standings computed from ESPN standings plus DB and live match overlay. Rank 1 at the top, colour zones with legend:
  - Premier League / top leagues: blue UCL, light blue UEL, teal UECL, red relegation.
  - Second divisions: green promotion, light blue playoff, red relegation.
  - UEFA competitions: group / league-phase tables with knockout and elimination zones.
  - **Betway Premiership (South Africa, `rsa.1`)**: CAF zones — blue CAF Champions League (1–2), light blue CAF Confederation Cup (3), amber relegation playoff (15), red relegated (16).
- **Inline League View** — Click any league in the sidebar to toggle between Matches and Table inside that league.

### Predictions & Intelligence
- **Dixon–Coles model** outputs 1X2, Over 2.5, BTTS, Top 5 scorelines, and expected goals (`lambda_home`, `lambda_away` stored on each Prediction row).
- **Value +EV Finder** — Model probability vs simulated bookmaker market odds, with fair-odds comparison and +EV % flags. Top 3 value picks strip pins above the value list.
- **Bet Slip** — Accumulator builder with combined probability, fair odd, market odd, acca EV, stake input, and potential return/profit. Submit legs to the leaderboard.
- **Model Performance** — Accuracy, log loss, Brier score, calibration curve, per-league breakdown, and recent 20 model predictions.
- **Backtest** — Walk-forward 70/30 backtest stored in `backtest_results`. Baseline sample: `n = 340`, log_loss `1.0902`, brier `0.6321`, accuracy `48.8%`.

### Lineup Lab (unique feature)
- Pick any upcoming fixture with predictions.
- Both squads appear (official XI from ESPN when available, else projected XI from the team's last match).
- Change formation (10 options), mentality (defensive / balanced / attacking), tap a slot and tap a bench player to swap, or swap slots directly.
- **Simulate Impact** runs the model against your custom XI and shows:
  - Expected goals (Home / Away / Total) before vs after.
  - Win / Draw / Away probability delta in percentage points.
  - Over 2.5 and BTTS shifts.
  - Team Strength Index (ATT / MID / DEF / Overall) with the official XI = 100.
  - Top scorelines with your XI.
  - A plain-English verdict sentence.
- Save and load lineups per user (Neon table `user_lineups`).

### Accounts & Leaderboard
- Real authentication: bcrypt password hashing, JWT sessions (7 days), registration, login, forgot password (Resend email with a 60-minute reset token), and a `/reset-password?token=...` page.
- **Leaderboard** — Supersport-style points:
  - Exact score = 3 pts
  - Close score = 1.5 pts
  - Correct outcome = 1 pt
  - Picks auto-settle against completed results.
  - Period tabs: all / weekly / monthly.
  - Personal card: total points, picks submitted, hit rate %, current streak.
- **Favorites** — Pin favourite leagues to a Pinned Leagues section, and mark teams as My Teams in the sidebar (persisted in localStorage).
- **Notifications** — Top bar bell with high-confidence upcoming picks and settled-pick results, plus an email digest button (Resend, top 6 picks).

### Misc
- CSV export of filtered predictions or results.
- Team search across all matches.
- Sliding page transitions, top-tab arrows, and swipe gestures on mobile.
- Grouped navigation: Matches / Tables / Lineup Lab / Leaderboard / Model, with internal sub-tabs to keep the app clean.
- Fully mobile responsive: hamburger drawer sidebar, horizontally scrollable tabs, bottom-sheet Bet Slip, compact match rows, mobile-friendly league tables (Pts always visible, less important columns hidden at ≤768px).

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | Next.js 14 (App Router), React 18, TypeScript, custom CSS |
| **Backend** | Python 3.11.9, FastAPI, Uvicorn, SQLAlchemy 2.0 |
| **Database** | PostgreSQL 16 (Neon in production) |
| **ML / Stats** | NumPy, SciPy (`L-BFGS-B` optimizer), Pandas |
| **Model** | Dixon–Coles bivariate Poisson with exponential time-decay weighting |
| **Auth** | bcrypt, PyJWT |
| **Email** | Resend (password reset, high-confidence digest) |
| **Data Source** | ESPN Public Soccer API (no API key required) |
| **Deployment** | Neon (Postgres) · Render (FastAPI) · Vercel (Next.js) |
| **Automation** | GitHub Actions scheduled ingestion (every 6 hours) |

---

## Project Structure

```text
football-predictor/
├── backend/
│   ├── app/
│   │   ├── config.py        # Env loading (DB, JWT, Resend, FRONTEND_URL)
│   │   ├── db.py            # SQLAlchemy engine & session
│   │   ├── models.py        # League, Fixture, Prediction, BacktestResult,
│   │   │                    # User, UserPreference, UserPick, NotificationItem, UserLineup
│   │   ├── auth.py          # bcrypt, JWT, reset tokens, Resend helper
│   │   ├── ingestion.py     # ESPN scoreboard syncing (monthly + yearly fallback)
│   │   ├── predictor.py     # Vectorized Dixon–Coles fit & score grid
│   │   ├── evaluation.py    # Log loss, Brier score, accuracy
│   │   ├── tables.py        # League tables from ESPN standings + live overlay
│   │   ├── lineup_lab.py    # Custom XI simulator, save/load lineups
│   │   └── main.py          # FastAPI routes
│   ├── scripts/
│   │   ├── ingest.py        # Sync fixtures + generate predictions (with lambda columns)
│   │   └── backtest.py      # Walk-forward 70/30 backtest
│   ├── requirements.txt
│   └── .python-version      # 3.11.9 (Render)
├── frontend/
│   ├── app/
│   │   ├── components/      # Logo, LoginScreen, Sidebar, MatchList, MatchRow, MatchDetail,
│   │   │                    # LiveList, NextList, ResultsList, LeagueTable, LeagueLogo,
│   │   │                    # DateTabs, ProbabilityBar, LineupPitch, MatchContext,
│   │   │                    # TopValueStrip, BetSlip, Leaderboard, ModelPerformance,
│   │   │                    # NotificationsBell, LineupLab
│   │   ├── lib/leagues.ts   # League names, badges, countries, logo sources
│   │   ├── lib/slip.ts      # Bet slip types + combined odds helper
│   │   ├── reset-password/  # Password reset page
│   │   ├── globals.css      # Flashscore-inspired dark theme + mobile CSS
│   │   ├── layout.tsx       # Viewport meta + metadata
│   │   └── page.tsx         # Main shell (grouped tabs, filters, drawer sidebar)
│   ├── public/logos/        # (optional) local league logos
│   ├── package.json
│   └── next.config.js
├── .github/workflows/ingest.yml   # Scheduled ingestion (cron every 6 hours)
├── docker-compose.yml             # Local PostgreSQL 16 on host port 5433
└── README.md
