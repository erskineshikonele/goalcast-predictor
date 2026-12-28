import json
import time
from datetime import date
import httpx
from fastapi import FastAPI, Depends
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from .db import Base, engine, get_db
from .models import Fixture, Prediction, League, BacktestResult
from .config import LEAGUES

Base.metadata.create_all(bind=engine)

app = FastAPI(title="Football Predictor")
app.add_middleware(
    CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"],
)

ESPN_BASE = "https://site.api.espn.com/apis/site/v2/sports/soccer"
_live_cache = {"ts": 0.0, "data": []}
LIVE_TTL = 20.0

@app.get("/leagues")
def leagues(db: Session = Depends(get_db)):
    return [{"slug": l.slug, "name": l.name} for l in db.query(League).all()]

@app.get("/fixtures")
def fixtures(date_str: str | None = None, league: str | None = None,
             db: Session = Depends(get_db)):
    q = db.query(Fixture)
    if date_str:
        q = q.filter(Fixture.date == date.fromisoformat(date_str))
    if league:
        q = q.filter(Fixture.league_slug == league)
    return [
        {"id": f.external_id, "league": f.league_slug, "date": f.date.isoformat(),
         "kickoff": f.kickoff, "home": f.home_team, "away": f.away_team,
         "status": f.status, "home_goals": f.home_goals, "away_goals": f.away_goals}
        for f in q.order_by(Fixture.date).all()
    ]

@app.get("/predictions")
def predictions(date_str: str | None = None, league: str | None = None,
                limit: int = 5000, db: Session = Depends(get_db)):
    q = db.query(Fixture).join(
        Prediction, Prediction.fixture_external_id == Fixture.external_id
    )
    if date_str:
        q = q.filter(Fixture.date == date.fromisoformat(date_str))
    if league:
        q = q.filter(Fixture.league_slug == league)
    q = q.order_by(Fixture.date, Fixture.kickoff).limit(limit)
    out = []
    for f in q.all():
        p = db.query(Prediction).filter_by(fixture_external_id=f.external_id).first()
        out.append({
            "id": f.external_id, "league": f.league_slug, "date": f.date.isoformat(),
            "kickoff": f.kickoff, "home": f.home_team, "away": f.away_team,
            "status": f.status, "p_home": p.p_home, "p_draw": p.p_draw,
            "p_away": p.p_away, "p_over25": p.p_over25, "p_btts": p.p_btts,
            "top_scores": json.loads(p.top_scores or "[]"),
        })
    return out

@app.get("/results")
def results(league: str | None = None, limit: int = 5000,
            db: Session = Depends(get_db)):
    q = db.query(Fixture).filter(
        Fixture.home_goals.isnot(None), Fixture.away_goals.isnot(None),
    )
    if league:
        q = q.filter(Fixture.league_slug == league)
    q = q.order_by(Fixture.date.desc()).limit(limit)
    return [
        {"id": f.external_id, "league": f.league_slug, "date": f.date.isoformat(),
         "home": f.home_team, "away": f.away_team,
         "home_goals": f.home_goals, "away_goals": f.away_goals, "status": f.status}
        for f in q.all()
    ]

@app.get("/next")
def next_fixtures(league: str | None = None, limit: int = 2000,
                  db: Session = Depends(get_db)):
    today = date.today()
    q = (
        db.query(Fixture, Prediction)
        .outerjoin(Prediction, Prediction.fixture_external_id == Fixture.external_id)
        .filter(Fixture.status == "scheduled", Fixture.date >= today)
    )
    if league:
        q = q.filter(Fixture.league_slug == league)
    rows = q.order_by(Fixture.date, Fixture.kickoff).limit(limit).all()
    out = []
    for f, p in rows:
        item = {
            "id": f.external_id, "league": f.league_slug, "date": f.date.isoformat(),
            "kickoff": f.kickoff, "home": f.home_team, "away": f.away_team,
            "status": f.status,
        }
        if p:
            item.update({
                "p_home": p.p_home, "p_draw": p.p_draw, "p_away": p.p_away,
                "p_over25": p.p_over25, "p_btts": p.p_btts,
                "top_scores": json.loads(p.top_scores or "[]"),
            })
        out.append(item)
    return out

def _fetch_live():
    now = time.time()
    if now - _live_cache["ts"] < LIVE_TTL:
        return _live_cache["data"]
    results = []
    with httpx.Client(timeout=15) as client:
        for slug in LEAGUES:
            try:
                r = client.get(f"{ESPN_BASE}/{slug}/scoreboard")
                r.raise_for_status()
                events = r.json().get("events", [])
            except Exception:
                continue
            for ev in events:
                comp = (ev.get("competitions") or [{}])[0]
                status = comp.get("status") or ev.get("status") or {}
                stype = status.get("type") or {}
                if stype.get("state") != "in":
                    continue
                competitors = comp.get("competitors") or []
                home = next((c for c in competitors if c.get("homeAway") == "home"), None)
                away = next((c for c in competitors if c.get("homeAway") == "away"), None)
                if not home or not away:
                    continue
                results.append({
                    "id": str(ev.get("id")),
                    "league": slug,
                    "date": ev.get("date"),
                    "home": (home.get("team") or {}).get("displayName"),
                    "away": (away.get("team") or {}).get("displayName"),
                    "home_goals": int(home["score"]) if home.get("score") is not None else None,
                    "away_goals": int(away["score"]) if away.get("score") is not None else None,
                    "status": stype.get("name"),
                    "status_detail": stype.get("shortDetail") or "",
                    "clock": status.get("displayClock"),
                    "period": status.get("period"),
                })
    _live_cache["ts"] = now
    _live_cache["data"] = results
    return results

@app.get("/live")
def live(db: Session = Depends(get_db)):
    events = _fetch_live()
    for ev in events:
        p = db.query(Prediction).filter_by(fixture_external_id=ev["id"]).first()
        if p:
            ev.update({
                "p_home": p.p_home, "p_draw": p.p_draw, "p_away": p.p_away,
                "p_over25": p.p_over25, "p_btts": p.p_btts,
                "top_scores": json.loads(p.top_scores or "[]"),
            })
    return events

@app.get("/lineups/{event_id}")
def lineups(event_id: str, league: str = "auto", db: Session = Depends(get_db)):
    if not league or league == "auto":
        f = db.query(Fixture).filter_by(external_id=event_id).first()
        league = f.league_slug if f else "eng.1"

    url = f"{ESPN_BASE}/{league}/summary"
    try:
        r = httpx.get(url, params={"event": event_id}, timeout=20)
        r.raise_for_status()
        data = r.json()
    except Exception as e:
        return {"available": False, "error": str(e), "home": None, "away": None}

    rosters = data.get("rosters") or []
    if not rosters:
        return {"available": False, "home": None, "away": None}

    def build_side(r):
        players = r.get("roster") or []
        starters, subs = [], []
        for p in players:
            athlete = p.get("athlete") or {}
            item = {
                "id": athlete.get("id") or f"{athlete.get('displayName')}-{p.get('jersey')}",
                "name": athlete.get("displayName"),
                "shortName": athlete.get("shortName") or athlete.get("displayName"),
                "jersey": p.get("jersey"),
                "position": (p.get("position") or {}).get("abbreviation"),
                "formationPlace": p.get("formationPlace"),
                "starter": bool(p.get("starter")),
                "subbedIn": bool(p.get("subbedIn")),
                "subbedOut": bool(p.get("subbedOut")),
            }
            (starters if item["starter"] else subs).append(item)
        starters.sort(key=lambda x: x.get("formationPlace") or 99)
        return {
            "teamId": (r.get("team") or {}).get("id"),
            "teamName": (r.get("team") or {}).get("displayName"),
            "homeAway": r.get("homeAway"),
            "formation": r.get("formation"),
            "starters": starters,
            "substitutes": subs,
        }

    sides = [build_side(r) for r in rosters]
    home = next((s for s in sides if s.get("homeAway") == "home"), None)
    away = next((s for s in sides if s.get("homeAway") == "away"), None)

    return {
        "available": bool(home and away and home["starters"] and away["starters"]),
        "home": home,
        "away": away,
    }

@app.get("/backtest/latest")
def latest_backtest(db: Session = Depends(get_db)):
    rows = db.query(BacktestResult).order_by(BacktestResult.created_at.desc()).limit(20).all()
    return [{"league": r.league_slug, "log_loss": r.log_loss, "brier": r.brier,
             "accuracy": r.accuracy, "n": r.n_matches} for r in rows]
