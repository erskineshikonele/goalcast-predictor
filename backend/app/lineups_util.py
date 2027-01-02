import httpx
from sqlalchemy.orm import Session
from .models import Fixture

ESPN_BASE = "https://site.api.espn.com/apis/site/v2/sports/soccer"

PLACEHOLDER_SLOTS = [
    ("GK", 1), ("DEF", 2), ("DEF", 3), ("DEF", 4), ("DEF", 5),
    ("MID", 6), ("MID", 7), ("MID", 8), ("MID", 9),
    ("FWD", 10), ("FWD", 11),
]


def _placeholder_side(team_name: str, side: str, formation: str = "4-4-2"):
    starters = []
    for idx, (pg, jersey) in enumerate(PLACEHOLDER_SLOTS):
        starters.append({
            "id": f"placeholder-{side}-{jersey}",
            "name": "TBD",
            "shortName": "TBD",
            "jersey": str(jersey),
            "position": pg,
            "formationPlace": idx + 1,
            "starter": True,
            "subbedIn": False,
            "subbedOut": False,
            "placeholder": True,
            "officialStarter": True,
        })
    return {
        "teamId": None,
        "teamName": team_name,
        "homeAway": side,
        "formation": formation,
        "starters": starters,
        "substitutes": [],
        "source": "placeholder",
    }


def _pos_group_util(pos):
    p = (pos or "").upper().strip()
    if not p:
        return "MID"
    if p in ("G", "GK", "GOALKEEPER") or "GOAL" in p:
        return "GK"
    if p in ("D", "DEF", "DEFENDER", "CB", "CD", "LCB", "RCB", "LB", "RB", "LWB", "RWB", "SW") or "BACK" in p or "DEF" in p:
        return "DEF"
    if p in ("F", "FWD", "FORWARD", "ST", "CF", "SS", "LW", "RW", "LF", "RF", "W", "STRIKER", "FW") or "FOR" in p or "STRIK" in p or "WING" in p:
        return "FWD"
    return "MID"


def _side_from_roster(r):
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
            "posGroup": _pos_group_util((p.get("position") or {}).get("abbreviation")),
            "formationPlace": p.get("formationPlace"),
            "starter": bool(p.get("starter")),
            "subbedIn": bool(p.get("subbedIn")),
            "subbedOut": bool(p.get("subbedOut")),
            "officialStarter": bool(p.get("starter")),
        }
        (starters if item["starter"] else subs).append(item)

    if not starters and subs:
        order = {"GK": 0, "DEF": 1, "MID": 2, "FWD": 3}
        subs.sort(
            key=lambda p: (
                order.get((p.get("posGroup") or "MID").upper(), 2),
                p.get("formationPlace") or 99,
            )
        )
        gks = [p for p in subs if (p.get("posGroup") or "").upper() == "GK"]
        others = [p for p in subs if (p.get("posGroup") or "").upper() != "GK"]
        ordered = gks[:1] + others
        starters = ordered[:11]
        subs = ordered[11:]

    starters.sort(key=lambda x: x.get("formationPlace") or 99)
    return {
        "teamId": (r.get("team") or {}).get("id"),
        "teamName": (r.get("team") or {}).get("displayName"),
        "homeAway": r.get("homeAway"),
        "formation": r.get("formation"),
        "starters": starters,
        "substitutes": subs,
        "source": "official",
    }


def _fetch_summary(league: str, event_id: str):
    try:
        r = httpx.get(f"{ESPN_BASE}/{league}/summary", params={"event": event_id}, timeout=20)
        r.raise_for_status()
        return r.json()
    except Exception:
        return None


def _last_match_side(db: Session, team_name: str):
    if not team_name:
        return None
    last = (
        db.query(Fixture)
        .filter(
            Fixture.home_goals.isnot(None),
            Fixture.away_goals.isnot(None),
            ((Fixture.home_team == team_name) | (Fixture.away_team == team_name)),
        )
        .order_by(Fixture.date.desc())
        .limit(1)
        .first()
    )
    if not last:
        return None
    side = "home" if last.home_team == team_name else "away"
    data = _fetch_summary(last.league_slug, last.external_id)
    if not data:
        return None
    for rr in data.get("rosters") or []:
        if (rr.get("homeAway") or "").lower() == side:
            side_obj = _side_from_roster(rr)
            side_obj["teamName"] = team_name
            side_obj["source"] = "last_match"
            return side_obj
    return None


def lineups_payload(db: Session, event_id: str, league: str = "auto"):
    f = db.query(Fixture).filter_by(external_id=event_id).first()
    if not league or league == "auto":
        league = f.league_slug if f else "eng.1"

    data = _fetch_summary(league, event_id)
    injuries_home = []
    injuries_away = []
    rosters = []

    if data:
        for inj in data.get("injuries") or []:
            team_name = ((inj.get("team") or {}).get("displayName") or "").lower()
            athlete = (inj.get("athlete") or {}).get("displayName") or "Unknown"
            status = inj.get("status") or "Out"
            entry = {
                "player": athlete,
                "status": status,
                "detail": inj.get("details") or inj.get("type") or "",
            }
            if f and f.away_team and f.away_team.lower() in team_name:
                injuries_away.append(entry)
            else:
                injuries_home.append(entry)
        rosters = data.get("rosters") or []

    sides = [_side_from_roster(r) for r in rosters]
    home = next((s for s in sides if (s.get("homeAway") or "").lower() == "home"), None)
    away = next((s for s in sides if (s.get("homeAway") or "").lower() == "away"), None)

    home_team = f.home_team if f else (home.get("teamName") if home else "Home")
    away_team = f.away_team if f else (away.get("teamName") if away else "Away")

    def ensure(side_obj, team_name, side_key):
        if side_obj and side_obj.get("starters"):
            return side_obj
        last = _last_match_side(db, team_name)
        if last and last.get("starters"):
            last["homeAway"] = side_key
            last["teamName"] = team_name
            last["source"] = "last_match"
            return last
        return _placeholder_side(team_name, side_key)

    home = ensure(home, home_team, "home")
    away = ensure(away, away_team, "away")

    sources = {home.get("source"), away.get("source")}
    if "placeholder" in sources:
        status = "Standard lineup (official team sheets not published yet)"
        official = False
    elif "last_match" in sources:
        status = "Projected from last match (official team sheets not published yet)"
        official = False
    else:
        status = "Official lineup"
        official = True

    inj_count = len(injuries_home) + len(injuries_away)
    available = bool(home.get("starters") and away.get("starters"))
    confidence_impact = round(-0.025 * inj_count + (0.02 if official else 0.0), 3)

    return {
        "available": available,
        "lineup_status": status,
        "lineup_official": official,
        "injuries_home": injuries_home,
        "injuries_away": injuries_away,
        "confidence_impact": confidence_impact,
        "home": home,
        "away": away,
    }
