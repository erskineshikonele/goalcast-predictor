import json
import time
from datetime import date, datetime, timedelta
import httpx
from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel
from sqlalchemy.orm import Session
from .db import Base, engine, get_db
from .models import Fixture, Prediction, League, BacktestResult, User
from .config import LEAGUES, FRONTEND_URL
from .auth import (
    hash_password,
    verify_password,
    generate_reset_token,
    hash_reset_token,
    create_access_token,
    decode_access_token,
    send_reset_email,
)

Base.metadata.create_all(bind=engine)

app = FastAPI(title="Football Predictor")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

ESPN_BASE = "https://site.api.espn.com/apis/site/v2/sports/soccer"
_live_cache = {"ts": 0.0, "data": []}
LIVE_TTL = 20.0
security = HTTPBearer(auto_error=False)


@app.get("/")
def root():
    return {
        "service": "GoalCast API",
        "status": "ok",
        "docs": "/docs",
        "frontend": "https://goalcast-predictor.vercel.app",
    }


class RegisterRequest(BaseModel):
    name: str
    email: str
    password: str


class LoginRequest(BaseModel):
    email: str
    password: str


class ForgotPasswordRequest(BaseModel):
    email: str


class ResetPasswordRequest(BaseModel):
    token: str
    password: str


def _public_user(u: User):
    return {"id": u.id, "name": u.name, "email": u.email}


@app.post("/auth/register")
def auth_register(req: RegisterRequest, db: Session = Depends(get_db)):
    email = req.email.strip().lower()
    name = req.name.strip()
    if "@" not in email:
        raise HTTPException(status_code=400, detail="Invalid email address")
    if len(req.password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters")
    if not name:
        raise HTTPException(status_code=400, detail="Name is required")

    existing = db.query(User).filter_by(email=email).first()
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")

    user = User(name=name, email=email, password_hash=hash_password(req.password))
    db.add(user)
    db.commit()
    db.refresh(user)

    token = create_access_token(user.id, user.email)
    print(f"[auth] registered {email} id={user.id}", flush=True)
    return {"access_token": token, "token_type": "bearer", "user": _public_user(user)}


@app.post("/auth/login")
def auth_login(req: LoginRequest, db: Session = Depends(get_db)):
    email = req.email.strip().lower()
    user = db.query(User).filter_by(email=email).first()
    if not user or not verify_password(req.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password")

    token = create_access_token(user.id, user.email)
    print(f"[auth] login {email}", flush=True)
    return {"access_token": token, "token_type": "bearer", "user": _public_user(user)}


@app.get("/auth/me")
def auth_me(
    creds: HTTPAuthorizationCredentials | None = Depends(security),
    db: Session = Depends(get_db),
):
    if not creds or not creds.credentials:
        raise HTTPException(status_code=401, detail="Missing token")
    payload = decode_access_token(creds.credentials)
    if not payload or "sub" not in payload:
        raise HTTPException(status_code=401, detail="Invalid token")
    user = db.query(User).filter_by(id=int(payload["sub"])).first()
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return {"user": _public_user(user)}


@app.post("/auth/forgot-password")
def auth_forgot_password(req: ForgotPasswordRequest, db: Session = Depends(get_db)):
    email = req.email.strip().lower()
    generic = {"message": "If an account exists for that email, a reset link has been sent."}

    if "@" not in email:
        print(f"[forgot] invalid email input: {email}", flush=True)
        return generic

    user = db.query(User).filter_by(email=email).first()
    if not user:
        print(f"[forgot] no user found for {email}", flush=True)
        return generic

    raw_token, token_hash = generate_reset_token()
    user.reset_token_hash = token_hash
    user.reset_token_expires = datetime.utcnow() + timedelta(minutes=60)
    db.commit()

    reset_link = f"{FRONTEND_URL.rstrip('/')}/reset-password?token={raw_token}"
    print(f"[forgot] reset link for {email}: {reset_link}", flush=True)

    sent = send_reset_email(user.email, user.name, reset_link)
    print(f"[forgot] email sent={sent} for {email}", flush=True)

    return generic


@app.post("/auth/reset-password")
def auth_reset_password(req: ResetPasswordRequest, db: Session = Depends(get_db)):
    if len(req.password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters")

    token_hash = hash_reset_token(req.token.strip())
    now = datetime.utcnow()
    user = (
        db.query(User)
        .filter(User.reset_token_hash == token_hash)
        .filter(User.reset_token_expires > now)
        .first()
    )
    if not user:
        print("[reset] invalid or expired token", flush=True)
        raise HTTPException(status_code=400, detail="Invalid or expired reset token")

    user.password_hash = hash_password(req.password)
    user.reset_token_hash = None
    user.reset_token_expires = None
    db.commit()
    print(f"[reset] password updated for {user.email}", flush=True)
    return {"message": "Password updated successfully"}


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
        {
            "id": f.external_id,
            "league": f.league_slug,
            "date": f.date.isoformat(),
            "kickoff": f.kickoff,
            "home": f.home_team,
            "away": f.away_team,
            "status": f.status,
            "home_goals": f.home_goals,
            "away_goals": f.away_goals,
        }
        for f in q.order_by(Fixture.date).all()
    ]


@app.get("/predictions")
def predictions(date_str: str | None = None, league: str | None = None,
                limit: int = 5000, db: Session = Depends(get_db)):
    q = db.query(Fixture).join(Prediction, Prediction.fixture_external_id == Fixture.external_id)
    if date_str:
        q = q.filter(Fixture.date == date.fromisoformat(date_str))
    if league:
        q = q.filter(Fixture.league_slug == league)
    q = q.order_by(Fixture.date, Fixture.kickoff).limit(limit)
    out = []
    for f in q.all():
        p = db.query(Prediction).filter_by(fixture_external_id=f.external_id).first()
        out.append({
            "id": f.external_id,
            "league": f.league_slug,
            "date": f.date.isoformat(),
            "kickoff": f.kickoff,
            "home": f.home_team,
            "away": f.away_team,
            "status": f.status,
            "p_home": p.p_home,
            "p_draw": p.p_draw,
            "p_away": p.p_away,
            "p_over25": p.p_over25,
            "p_btts": p.p_btts,
            "top_scores": json.loads(p.top_scores or "[]"),
        })
    return out


@app.get("/results")
def results(league: str | None = None, limit: int = 5000,
            db: Session = Depends(get_db)):
    q = db.query(Fixture).filter(
        Fixture.home_goals.isnot(None),
        Fixture.away_goals.isnot(None),
    )
    if league:
        q = q.filter(Fixture.league_slug == league)
    q = q.order_by(Fixture.date.desc()).limit(limit)
    return [
        {
            "id": f.external_id,
            "league": f.league_slug,
            "date": f.date.isoformat(),
            "home": f.home_team,
            "away": f.away_team,
            "home_goals": f.home_goals,
            "away_goals": f.away_goals,
            "status": f.status,
        }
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
            "id": f.external_id,
            "league": f.league_slug,
            "date": f.date.isoformat(),
            "kickoff": f.kickoff,
            "home": f.home_team,
            "away": f.away_team,
            "status": f.status,
        }
        if p:
            item.update({
                "p_home": p.p_home,
                "p_draw": p.p_draw,
                "p_away": p.p_away,
                "p_over25": p.p_over25,
                "p_btts": p.p_btts,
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
                "p_home": p.p_home,
                "p_draw": p.p_draw,
                "p_away": p.p_away,
                "p_over25": p.p_over25,
                "p_btts": p.p_btts,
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
    return [
        {
            "league": r.league_slug,
            "log_loss": r.log_loss,
            "brier": r.brier,
            "accuracy": r.accuracy,
            "n": r.n_matches,
        }
        for r in rows
    ]
