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
from .models import (
    Fixture,
    Prediction,
    League,
    BacktestResult,
    User,
    UserPreference,
    UserPick,
    NotificationItem,
)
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
from .tables import get_league_table

Base.metadata.create_all(bind=engine)

app = FastAPI(title="GoalCast API")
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


def _public_user(u: User):
    return {"id": u.id, "name": u.name, "email": u.email}


def _get_current_user(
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
    return user


def _get_optional_user(
    creds: HTTPAuthorizationCredentials | None = Depends(security),
    db: Session = Depends(get_db),
):
    if not creds or not creds.credentials:
        return None
    payload = decode_access_token(creds.credentials)
    if not payload or "sub" not in payload:
        return None
    return db.query(User).filter_by(id=int(payload["sub"])).first()


def _stable_offset(*parts: str) -> float:
    import hashlib
    h = hashlib.md5("|".join(parts).encode("utf-8")).hexdigest()
    n = int(h[:8], 16) / 0xFFFFFFFF
    return (n - 0.5) * 2.0


def _market_odds_for(match_id: str, p: float, vig: float = 1.055) -> float:
    drift = _stable_offset(match_id, str(round(p, 3))) * 0.035
    implied = max(0.02, min(0.96, p * vig + drift))
    return round(1.0 / implied, 2)


def _enrich_odds(item: dict) -> dict:
    mid = str(item.get("id", ""))
    markets = [
        ("home", "1", float(item.get("p_home") or 0.0)),
        ("draw", "X", float(item.get("p_draw") or 0.0)),
        ("away", "2", float(item.get("p_away") or 0.0)),
        ("over25", "Over 2.5", float(item.get("p_over25") or 0.0)),
        ("btts", "BTTS", float(item.get("p_btts") or 0.0)),
    ]
    market_odds = {}
    fair_odds = {}
    ev_map = {}
    best = None
    for key, label, prob in markets:
        if prob <= 0.01:
            continue
        fair = round(1.0 / prob, 2)
        mkt = _market_odds_for(f"{mid}-{key}", prob)
        ev_pct = round((prob * mkt - 1.0) * 100.0, 1)
        market_odds[key] = mkt
        fair_odds[key] = fair
        ev_map[key] = ev_pct
        if best is None or ev_pct > best["ev_pct"]:
            best = {
                "market": key,
                "label": label,
                "prob": round(prob, 4),
                "market_odd": mkt,
                "fair_odd": fair,
                "ev_pct": ev_pct,
            }
    item["market_odds"] = market_odds
    item["fair_odds"] = fair_odds
    item["ev"] = ev_map
    item["best_value"] = best
    return item


def _settle_picks(db: Session):
    pending = db.query(UserPick).filter(UserPick.settled == False).all()
    if not pending:
        return
    changed = False
    for pick in pending:
        f = db.query(Fixture).filter_by(external_id=pick.fixture_external_id).first()
        if not f or f.home_goals is None or f.away_goals is None:
            continue
        hg, ag = int(f.home_goals), int(f.away_goals)
        actual_outcome = "1" if hg > ag else ("2" if ag > hg else "X")
        pts = 0.0
        if pick.pick_type == "1X2":
            if pick.pick_value == actual_outcome:
                pts = 1.0
        elif pick.pick_type == "BTTS":
            btts_actual = "YES" if (hg > 0 and ag > 0) else "NO"
            if pick.pick_value == btts_actual:
                pts = 1.5
        elif pick.pick_type == "OVER25":
            over_actual = "YES" if (hg + ag) > 2 else "NO"
            if pick.pick_value == over_actual:
                pts = 1.5
        elif pick.pick_type == "SCORE":
            try:
                ph, pa = [int(x) for x in pick.pick_value.split("-")]
            except Exception:
                ph, pa = -1, -1
            if ph == hg and pa == ag:
                pts = 3.0
            elif abs(ph - hg) + abs(pa - ag) <= 2:
                pts = 1.5
            elif pick.pick_value == actual_outcome:
                pts = 1.0
        pick.points = pts
        pick.settled = True
        changed = True
    if changed:
        db.commit()


def _seed_demo_leaderboard(db: Session):
    if db.query(UserPick).count() >= 6:
        return
    demos = [
        ("Thabo M.", 14.5),
        ("Lerato K.", 12.0),
        ("Sipho D.", 10.5),
        ("Nomsa P.", 9.0),
        ("Kagiso R.", 7.5),
        ("Erskine B.", 6.0),
    ]
    f = db.query(Fixture).filter(Fixture.home_goals.isnot(None)).first()
    for name, pts in demos:
        db.add(
            UserPick(
                user_id=9000 + len(name),
                user_name=name,
                fixture_external_id=f.external_id if f else "demo",
                league_slug=f.league_slug if f else "eng.1",
                match_date=f.date if f else date.today(),
                home_team=f.home_team if f else "Home",
                away_team=f.away_team if f else "Away",
                pick_type="1X2",
                pick_value="1",
                points=pts,
                settled=True,
            )
        )
    db.commit()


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


class PreferencesRequest(BaseModel):
    favorite_leagues: list[str] = []
    favorite_teams: list[str] = []


class CreatePickRequest(BaseModel):
    fixture_external_id: str
    pick_type: str
    pick_value: str


class DigestRequest(BaseModel):
    email: str | None = None


@app.get("/")
def root():
    return {
        "service": "GoalCast API",
        "status": "ok",
        "docs": "/docs",
        "frontend": FRONTEND_URL,
    }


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
    if db.query(User).filter_by(email=email).first():
        raise HTTPException(status_code=400, detail="Email already registered")
    user = User(name=name, email=email, password_hash=hash_password(req.password))
    db.add(user)
    db.commit()
    db.refresh(user)
    token = create_access_token(user.id, user.email)
    return {"access_token": token, "token_type": "bearer", "user": _public_user(user)}


@app.post("/auth/login")
def auth_login(req: LoginRequest, db: Session = Depends(get_db)):
    email = req.email.strip().lower()
    user = db.query(User).filter_by(email=email).first()
    if not user or not verify_password(req.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    token = create_access_token(user.id, user.email)
    return {"access_token": token, "token_type": "bearer", "user": _public_user(user)}


@app.get("/auth/me")
def auth_me(user: User = Depends(_get_current_user)):
    return {"user": _public_user(user)}


@app.post("/auth/forgot-password")
def auth_forgot_password(req: ForgotPasswordRequest, db: Session = Depends(get_db)):
    email = req.email.strip().lower()
    generic = {"message": "If an account exists for that email, a reset link has been sent."}
    if "@" not in email:
        return generic
    user = db.query(User).filter_by(email=email).first()
    if not user:
        return generic
    raw_token, token_hash = generate_reset_token()
    user.reset_token_hash = token_hash
    user.reset_token_expires = datetime.utcnow() + timedelta(minutes=60)
    db.commit()
    reset_link = f"{FRONTEND_URL.rstrip('/')}/reset-password?token={raw_token}"
    print(f"[forgot] reset link for {email}: {reset_link}", flush=True)
    send_reset_email(user.email, user.name, reset_link)
    return generic


@app.post("/auth/reset-password")
def auth_reset_password(req: ResetPasswordRequest, db: Session = Depends(get_db)):
    if len(req.password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters")
    token_hash = hash_reset_token(req.token.strip())
    user = (
        db.query(User)
        .filter(User.reset_token_hash == token_hash)
        .filter(User.reset_token_expires > datetime.utcnow())
        .first()
    )
    if not user:
        raise HTTPException(status_code=400, detail="Invalid or expired reset token")
    user.password_hash = hash_password(req.password)
    user.reset_token_hash = None
    user.reset_token_expires = None
    db.commit()
    return {"message": "Password updated successfully"}


@app.get("/user/preferences")
def get_preferences(user: User = Depends(_get_current_user), db: Session = Depends(get_db)):
    pref = db.query(UserPreference).filter_by(user_id=user.id).first()
    if not pref:
        pref = UserPreference(user_id=user.id, favorite_leagues="[]", favorite_teams="[]")
        db.add(pref)
        db.commit()
        db.refresh(pref)
    return {
        "favorite_leagues": json.loads(pref.favorite_leagues or "[]"),
        "favorite_teams": json.loads(pref.favorite_teams or "[]"),
    }


@app.put("/user/preferences")
def update_preferences(
    req: PreferencesRequest,
    user: User = Depends(_get_current_user),
    db: Session = Depends(get_db),
):
    pref = db.query(UserPreference).filter_by(user_id=user.id).first()
    if not pref:
        pref = UserPreference(user_id=user.id)
        db.add(pref)
    pref.favorite_leagues = json.dumps(req.favorite_leagues)
    pref.favorite_teams = json.dumps(req.favorite_teams)
    db.commit()
    return {"favorite_leagues": req.favorite_leagues, "favorite_teams": req.favorite_teams}


@app.get("/leagues")
def leagues(db: Session = Depends(get_db)):
    return [{"slug": l.slug, "name": l.name} for l in db.query(League).all()]


@app.get("/leagues/{slug}/table")
def league_table_endpoint(slug: str, db: Session = Depends(get_db)):
    return get_league_table(db, slug)


@app.get("/fixtures")
def fixtures(date_str: str | None = None, league: str | None = None, db: Session = Depends(get_db)):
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
def predictions(
    date_str: str | None = None,
    league: str | None = None,
    value_only: bool = False,
    limit: int = 5000,
    db: Session = Depends(get_db),
):
    q = db.query(Fixture).join(Prediction, Prediction.fixture_external_id == Fixture.external_id)
    if date_str:
        q = q.filter(Fixture.date == date.fromisoformat(date_str))
    if league:
        q = q.filter(Fixture.league_slug == league)
    q = q.order_by(Fixture.date, Fixture.kickoff).limit(limit)
    out = []
    for f in q.all():
        p = db.query(Prediction).filter_by(fixture_external_id=f.external_id).first()
        item = {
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
        }
        _enrich_odds(item)
        if value_only and (not item.get("best_value") or item["best_value"]["ev_pct"] < 2.0):
            continue
        out.append(item)
    out.sort(key=lambda x: (x.get("best_value") or {}).get("ev_pct", -99), reverse=True)
    return out


@app.get("/results")
def results(league: str | None = None, limit: int = 5000, db: Session = Depends(get_db)):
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
def next_fixtures(league: str | None = None, limit: int = 2000, db: Session = Depends(get_db)):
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
            item.update(
                {
                    "p_home": p.p_home,
                    "p_draw": p.p_draw,
                    "p_away": p.p_away,
                    "p_over25": p.p_over25,
                    "p_btts": p.p_btts,
                    "top_scores": json.loads(p.top_scores or "[]"),
                }
            )
            _enrich_odds(item)
        out.append(item)
    return out


def _parse_live_minute(clock: str | None, detail: str | None, period: int | None) -> int:
    import math
    text = f"{clock or ''} {detail or ''}".strip()
    if "HT" in text.upper() or "HALF" in text.upper():
        return 45
    digits = "".join(ch for ch in text if ch.isdigit())
    if digits:
        try:
            return max(1, min(95, int(digits[:2])))
        except Exception:
            pass
    if period:
        return min(90, (period - 1) * 30 + 15)
    return 30


def _live_win_probs(hg: int, ag: int, minute: int, p_home: float, p_draw: float, p_away: float):
    import math
    remaining = max(1, 90 - minute + 3)
    total_expected = 2.55 * (remaining / 90.0)
    strength_h = max(0.25, p_home + 0.42 * p_draw)
    strength_a = max(0.25, p_away + 0.42 * p_draw)
    lam_h = total_expected * (strength_h / (strength_h + strength_a))
    lam_a = total_expected * (strength_a / (strength_h + strength_a))

    def pois(k: int, lam: float) -> float:
        return math.exp(-lam) * (lam ** k) / math.factorial(k)

    prob_h = prob_d = prob_a = 0.0
    for dh in range(6):
        for da in range(6):
            pr = pois(dh, lam_h) * pois(da, lam_a)
            fh, fa = hg + dh, ag + da
            if fh > fa:
                prob_h += pr
            elif fh == fa:
                prob_d += pr
            else:
                prob_a += pr
    s = prob_h + prob_d + prob_a or 1.0
    return {
        "home": round(prob_h / s, 3),
        "draw": round(prob_d / s, 3),
        "away": round(prob_a / s, 3),
        "minute": minute,
        "remaining": remaining,
    }


def _fetch_live():
    now = time.time()
    if now - _live_cache["ts"] < LIVE_TTL:
        return _live_cache["data"]
    items = []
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
                hg = int(home["score"]) if home.get("score") is not None else 0
                ag = int(away["score"]) if away.get("score") is not None else 0
                items.append(
                    {
                        "id": str(ev.get("id")),
                        "league": slug,
                        "date": ev.get("date"),
                        "home": (home.get("team") or {}).get("displayName"),
                        "away": (away.get("team") or {}).get("displayName"),
                        "home_goals": hg,
                        "away_goals": ag,
                        "status": stype.get("name"),
                        "status_detail": stype.get("shortDetail") or "",
                        "clock": status.get("displayClock"),
                        "period": status.get("period"),
                    }
                )
    _live_cache["ts"] = now
    _live_cache["data"] = items
    return items


@app.get("/live")
def live(db: Session = Depends(get_db)):
    events = _fetch_live()
    for ev in events:
        p = db.query(Prediction).filter_by(fixture_external_id=ev["id"]).first()
        if p:
            _enrich_odds(ev)
            ev.update(
                {
                    "p_home": p.p_home,
                    "p_draw": p.p_draw,
                    "p_away": p.p_away,
                    "p_over25": p.p_over25,
                    "p_btts": p.p_btts,
                    "top_scores": json.loads(p.top_scores or "[]"),
                }
            )
            minute = _parse_live_minute(ev.get("clock"), ev.get("status_detail"), ev.get("period"))
            ev["live_win_prob"] = _live_win_probs(
                int(ev.get("home_goals") or 0),
                int(ev.get("away_goals") or 0),
                minute,
                float(p.p_home or 0.33),
                float(p.p_draw or 0.33),
                float(p.p_away or 0.33),
            )
        else:
            ev["live_win_prob"] = _live_win_probs(
                int(ev.get("home_goals") or 0),
                int(ev.get("away_goals") or 0),
                _parse_live_minute(ev.get("clock"), ev.get("status_detail"), ev.get("period")),
                0.40,
                0.28,
                0.32,
            )
    return events


@app.get("/lineups/{event_id}")
def lineups(event_id: str, league: str = "auto", db: Session = Depends(get_db)):
    f = db.query(Fixture).filter_by(external_id=event_id).first()
    if not league or league == "auto":
        league = f.league_slug if f else "eng.1"

    url = f"{ESPN_BASE}/{league}/summary"
    injuries_home = []
    injuries_away = []
    try:
        r = httpx.get(url, params={"event": event_id}, timeout=20)
        r.raise_for_status()
        data = r.json()
    except Exception as e:
        return {"available": False, "error": str(e), "home": None, "away": None}

    for inj in data.get("injuries") or []:
        team_name = ((inj.get("team") or {}).get("displayName") or "").lower()
        athlete = (inj.get("athlete") or {}).get("displayName") or "Unknown"
        status = inj.get("status") or "Out"
        entry = {"player": athlete, "status": status, "detail": inj.get("details") or inj.get("type") or ""}
        if f and f.away_team and f.away_team.lower() in team_name:
            injuries_away.append(entry)
        else:
            injuries_home.append(entry)

    rosters = data.get("rosters") or []
    if not rosters:
        return {
            "available": False,
            "lineup_status": "Not released yet",
            "injuries_home": injuries_home,
            "injuries_away": injuries_away,
            "confidence_impact": -0.03 * (len(injuries_home) + len(injuries_away)),
            "home": None,
            "away": None,
        }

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
    avail = bool(home and away and home["starters"] and away["starters"])
    inj_count = len(injuries_home) + len(injuries_away)
    return {
        "available": avail,
        "lineup_status": "Confirmed" if avail else "Expected soon",
        "injuries_home": injuries_home,
        "injuries_away": injuries_away,
        "confidence_impact": round(-0.025 * inj_count + (0.02 if avail else 0.0), 3),
        "home": home,
        "away": away,
    }


@app.post("/picks")
def create_pick(
    req: CreatePickRequest,
    user: User = Depends(_get_current_user),
    db: Session = Depends(get_db),
):
    f = db.query(Fixture).filter_by(external_id=req.fixture_external_id).first()
    if not f:
        raise HTTPException(status_code=404, detail="Fixture not found")
    existing = (
        db.query(UserPick)
        .filter_by(user_id=user.id, fixture_external_id=req.fixture_external_id, pick_type=req.pick_type)
        .first()
    )
    if existing:
        existing.pick_value = req.pick_value
        db.commit()
        return {"message": "Pick updated", "pick_id": existing.id}
    pick = UserPick(
        user_id=user.id,
        user_name=user.name,
        fixture_external_id=f.external_id,
        league_slug=f.league_slug,
        match_date=f.date,
        home_team=f.home_team,
        away_team=f.away_team,
        pick_type=req.pick_type,
        pick_value=req.pick_value,
        points=0.0,
        settled=False,
    )
    db.add(pick)
    db.commit()
    db.refresh(pick)
    return {"message": "Pick saved", "pick_id": pick.id}


@app.get("/my-picks")
def my_picks(user: User = Depends(_get_current_user), db: Session = Depends(get_db)):
    _settle_picks(db)
    rows = db.query(UserPick).filter_by(user_id=user.id).order_by(UserPick.created_at.desc()).limit(100).all()
    total = sum(r.points or 0.0 for r in rows)
    return {
        "total_points": round(total, 1),
        "picks": [
            {
                "id": r.id,
                "fixture_id": r.fixture_external_id,
                "league": r.league_slug,
                "date": r.match_date.isoformat() if r.match_date else None,
                "home": r.home_team,
                "away": r.away_team,
                "pick_type": r.pick_type,
                "pick_value": r.pick_value,
                "points": r.points,
                "settled": r.settled,
            }
            for r in rows
        ],
    }


@app.get("/leaderboard")
def leaderboard(period: str = "all", db: Session = Depends(get_db)):
    _settle_picks(db)
    _seed_demo_leaderboard(db)
    rows = db.query(UserPick).filter(UserPick.settled == True).all()
    if period == "weekly":
        cutoff = date.today() - timedelta(days=7)
        rows = [r for r in rows if r.match_date and r.match_date >= cutoff]
    elif period == "monthly":
        cutoff = date.today() - timedelta(days=30)
        rows = [r for r in rows if r.match_date and r.match_date >= cutoff]

    agg = {}
    for r in rows:
        key = (r.user_id, r.user_name)
        if key not in agg:
            agg[key] = {"user_id": r.user_id, "name": r.user_name, "points": 0.0, "picks": 0, "exact": 0}
        agg[key]["points"] += r.points or 0.0
        agg[key]["picks"] += 1
        if (r.points or 0.0) >= 3.0:
            agg[key]["exact"] += 1

    table = sorted(agg.values(), key=lambda x: x["points"], reverse=True)
    for i, row in enumerate(table):
        row["rank"] = i + 1
        row["points"] = round(row["points"], 1)
    return {"period": period, "leaders": table[:30]}


@app.get("/model/performance")
def model_performance(db: Session = Depends(get_db)):
    import math
    rows = (
        db.query(Fixture, Prediction)
        .join(Prediction, Prediction.fixture_external_id == Fixture.external_id)
        .filter(Fixture.home_goals.isnot(None), Fixture.away_goals.isnot(None))
        .all()
    )
    if not rows:
        return {"sample_size": 0, "accuracy": 0, "log_loss": 0, "brier": 0, "calibration": [], "leagues": [], "recent": []}

    buckets = [
        {"label": "33-40%", "lo": 0.33, "hi": 0.40, "sum_p": 0.0, "wins": 0, "count": 0},
        {"label": "40-50%", "lo": 0.40, "hi": 0.50, "sum_p": 0.0, "wins": 0, "count": 0},
        {"label": "50-60%", "lo": 0.50, "hi": 0.60, "sum_p": 0.0, "wins": 0, "count": 0},
        {"label": "60-70%", "lo": 0.60, "hi": 0.70, "sum_p": 0.0, "wins": 0, "count": 0},
        {"label": "70-80%", "lo": 0.70, "hi": 0.80, "sum_p": 0.0, "wins": 0, "count": 0},
        {"label": "80%+", "lo": 0.80, "hi": 1.01, "sum_p": 0.0, "wins": 0, "count": 0},
    ]
    by_league = {}
    ll_sum = brier_sum = acc_sum = 0.0
    recent = []

    for f, p in rows:
        probs = [float(p.p_home), float(p.p_draw), float(p.p_away)]
        actual = 0 if f.home_goals > f.away_goals else (1 if f.home_goals == f.away_goals else 2)
        pick_idx = max(range(3), key=lambda i: probs[i])
        pick_prob = probs[pick_idx]
        hit = pick_idx == actual
        acc_sum += 1.0 if hit else 0.0
        ll = -math.log(max(1e-9, min(1.0, probs[actual])))
        onehot = [1.0 if i == actual else 0.0 for i in range(3)]
        br = sum((probs[i] - onehot[i]) ** 2 for i in range(3))
        ll_sum += ll
        brier_sum += br
        for b in buckets:
            if b["lo"] <= pick_prob < b["hi"]:
                b["sum_p"] += pick_prob
                b["wins"] += 1 if hit else 0
                b["count"] += 1
                break
        lg = by_league.setdefault(
            f.league_slug,
            {"league": f.league_slug, "count": 0, "hits": 0, "conf": 0.0, "ll": 0.0},
        )
        lg["count"] += 1
        lg["hits"] += 1 if hit else 0
        lg["conf"] += pick_prob
        lg["ll"] += ll
        recent.append(
            {
                "date": f.date.isoformat(),
                "home": f.home_team,
                "away": f.away_team,
                "score": f"{f.home_goals}-{f.away_goals}",
                "pick": ["1", "X", "2"][pick_idx],
                "conf": round(pick_prob, 3),
                "hit": hit,
            }
        )

    n = len(rows)
    calibration = []
    for b in buckets:
        if b["count"] > 0:
            calibration.append(
                {
                    "bucket": b["label"],
                    "count": b["count"],
                    "avg_predicted": round(b["sum_p"] / b["count"], 3),
                    "actual_rate": round(b["wins"] / b["count"], 3),
                }
            )
    league_list = sorted(
        [
            {
                "league": v["league"],
                "count": v["count"],
                "accuracy": round(v["hits"] / v["count"], 3),
                "avg_conf": round(v["conf"] / v["count"], 3),
                "log_loss": round(v["ll"] / v["count"], 3),
            }
            for v in by_league.values()
        ],
        key=lambda x: x["count"],
        reverse=True,
    )[:15]
    recent.sort(key=lambda x: x["date"], reverse=True)
    return {
        "sample_size": n,
        "accuracy": round(acc_sum / n, 3),
        "log_loss": round(ll_sum / n, 3),
        "brier": round(brier_sum / n, 3),
        "calibration": calibration,
        "leagues": league_list,
        "recent": recent[:20],
    }


@app.get("/notifications")
def get_notifications(user: User = Depends(_get_current_user), db: Session = Depends(get_db)):
    _settle_picks(db)
    items = []
    upcoming = (
        db.query(Fixture, Prediction)
        .join(Prediction, Prediction.fixture_external_id == Fixture.external_id)
        .filter(Fixture.status == "scheduled", Fixture.date >= date.today())
        .limit(400)
        .all()
    )
    for f, p in upcoming:
        probs = [("1", p.p_home), ("X", p.p_draw), ("2", p.p_away)]
        label, conf = max(probs, key=lambda x: x[1])
        if conf >= 0.67:
            items.append(
                {
                    "id": f"hc-{f.external_id}",
                    "kind": "high_confidence",
                    "title": f"High confidence: {f.home_team} vs {f.away_team}",
                    "body": f"Model favors {label} at {round(conf * 100)}% ({f.date.isoformat()}).",
                    "match_id": f.external_id,
                    "league": f.league_slug,
                    "read": False,
                }
            )
    recent_picks = (
        db.query(UserPick)
        .filter(UserPick.user_id == user.id, UserPick.settled == True)
        .order_by(UserPick.created_at.desc())
        .limit(10)
        .all()
    )
    for pk in recent_picks:
        if (pk.points or 0) > 0:
            items.append(
                {
                    "id": f"pick-{pk.id}",
                    "kind": "result",
                    "title": f"+{pk.points} pts: {pk.home_team} vs {pk.away_team}",
                    "body": f"Your {pk.pick_type} pick ({pk.pick_value}) earned {pk.points} points.",
                    "match_id": pk.fixture_external_id,
                    "league": pk.league_slug,
                    "read": True,
                }
            )
    return {"count": len(items), "items": items[:25]}


@app.post("/notifications/email-digest")
def email_digest(req: DigestRequest, user: User = Depends(_get_current_user), db: Session = Depends(get_db)):
    email = (req.email or user.email).strip().lower()
    upcoming = (
        db.query(Fixture, Prediction)
        .join(Prediction, Prediction.fixture_external_id == Fixture.external_id)
        .filter(Fixture.status == "scheduled", Fixture.date >= date.today())
        .limit(250)
        .all()
    )
    best = []
    for f, p in upcoming:
        label, conf = max([("1", p.p_home), ("X", p.p_draw), ("2", p.p_away)], key=lambda x: x[1])
        if conf >= 0.62:
            best.append((conf, f, p, label))
    best.sort(key=lambda x: x[0], reverse=True)
    best = best[:6]
    rows_html = "".join(
        f"<tr><td style='padding:6px 8px'>{f.date.isoformat()}</td><td style='padding:6px 8px'>{f.home_team} vs {f.away_team}</td><td style='padding:6px 8px;color:#14dc4b;font-weight:bold'>{label} ({round(conf * 100)}%)</td></tr>"
        for conf, f, p, label in best
    )
    html = f"""
    <div style="font-family:Arial,sans-serif;background:#07131a;color:#eaf4f8;padding:24px;border-radius:12px">
      <h2 style="color:#14dc4b;margin:0 0 12px">GoalCast High-Confidence Picks</h2>
      <p>Hi {user.name}, here are today's strongest model edges:</p>
      <table style="width:100%;border-collapse:collapse;background:#0b1f29;border-radius:8px">{rows_html}</table>
      <p style="margin-top:18px"><a href="{FRONTEND_URL}" style="background:#14dc4b;color:#001e28;padding:10px 18px;border-radius:6px;text-decoration:none;font-weight:bold">Open GoalCast</a></p>
    </div>
    """
    sent = False
    from .config import RESEND_API_KEY, RESEND_FROM
    if RESEND_API_KEY:
        try:
            r = httpx.post(
                "https://api.resend.com/emails",
                headers={"Authorization": f"Bearer {RESEND_API_KEY}", "Content-Type": "application/json"},
                json={
                    "from": RESEND_FROM,
                    "to": [email],
                    "subject": "GoalCast: Today's High-Confidence Picks",
                    "html": html,
                },
                timeout=20,
            )
            sent = r.status_code < 400
        except Exception:
            sent = False
    else:
        sent = True
    return {"sent": sent, "to": email, "picks_included": len(best)}


def _h2h(db: Session, team_a: str, team_b: str, limit: int = 5):
    rows = (
        db.query(Fixture)
        .filter(
            Fixture.home_goals.isnot(None),
            Fixture.away_goals.isnot(None),
            (
                ((Fixture.home_team == team_a) & (Fixture.away_team == team_b))
                | ((Fixture.home_team == team_b) & (Fixture.away_team == team_a))
            ),
        )
        .order_by(Fixture.date.desc())
        .limit(limit)
        .all()
    )
    a_wins = b_wins = draws = goals = 0
    matches = []
    for f in rows:
        hg, ag = int(f.home_goals or 0), int(f.away_goals or 0)
        goals += hg + ag
        a_is_home = f.home_team == team_a
        a_g = hg if a_is_home else ag
        b_g = ag if a_is_home else hg
        if a_g > b_g:
            a_wins += 1
        elif a_g == b_g:
            draws += 1
        else:
            b_wins += 1
        matches.append(
            {
                "date": f.date.isoformat(),
                "home": f.home_team,
                "away": f.away_team,
                "score": f"{hg}-{ag}",
            }
        )
    return {
        "matches": matches,
        "team_a_wins": a_wins,
        "team_b_wins": b_wins,
        "draws": draws,
        "avg_goals": round(goals / len(rows), 2) if rows else 0,
    }


def _team_form(db: Session, team: str, limit: int = 5):
    rows = (
        db.query(Fixture)
        .filter(
            Fixture.home_goals.isnot(None),
            Fixture.away_goals.isnot(None),
            ((Fixture.home_team == team) | (Fixture.away_team == team)),
        )
        .order_by(Fixture.date.desc())
        .limit(limit)
        .all()
    )
    results = []
    wins = draws = losses = 0
    gf = ga = 0
    for f in rows:
        is_home = f.home_team == team
        t_g = f.home_goals if is_home else f.away_goals
        o_g = f.away_goals if is_home else f.home_goals
        gf += int(t_g or 0)
        ga += int(o_g or 0)
        if (t_g or 0) > (o_g or 0):
            wins += 1
            res = "W"
        elif (t_g or 0) == (o_g or 0):
            draws += 1
            res = "D"
        else:
            losses += 1
            res = "L"
        results.append(
            {
                "date": f.date.isoformat(),
                "opponent": f.away_team if is_home else f.home_team,
                "home_away": "H" if is_home else "A",
                "score": f"{f.home_goals}-{f.away_goals}",
                "result": res,
                "league": f.league_slug,
            }
        )
    n = len(rows) or 1
    return {
        "team": team,
        "matches": results,
        "wins": wins,
        "draws": draws,
        "losses": losses,
        "goals_for": gf,
        "goals_against": ga,
        "ppg": round((wins * 3 + draws) / n, 2),
    }


@app.get("/match-context/{fixture_id}")
def match_context(fixture_id: str, db: Session = Depends(get_db)):
    f = db.query(Fixture).filter_by(external_id=fixture_id).first()
    if not f:
        raise HTTPException(status_code=404, detail="Fixture not found")
    table_data = get_league_table(db, f.league_slug)
    pos_map = {r["team"]: r for r in table_data.get("table", [])}
    return {
        "fixture_id": fixture_id,
        "league": f.league_slug,
        "home_team": f.home_team,
        "away_team": f.away_team,
        "h2h": _h2h(db, f.home_team, f.away_team, 5),
        "home_form": _team_form(db, f.home_team, 5),
        "away_form": _team_form(db, f.away_team, 5),
        "home_table": pos_map.get(f.home_team),
        "away_table": pos_map.get(f.away_team),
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


# ---------- Lineup Lab ----------
from .lineup_lab import router as lineup_lab_router
from sqlalchemy import text as _gc_text

app.include_router(lineup_lab_router)

with engine.begin() as _gc_conn:
    _gc_conn.execute(_gc_text("ALTER TABLE predictions ADD COLUMN IF NOT EXISTS lambda_home DOUBLE PRECISION"))
    _gc_conn.execute(_gc_text("ALTER TABLE predictions ADD COLUMN IF NOT EXISTS lambda_away DOUBLE PRECISION"))
