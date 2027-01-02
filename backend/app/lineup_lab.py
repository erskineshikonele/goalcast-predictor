import json
import math
import re
import time
import httpx
from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel
from sqlalchemy.orm import Session
from .db import get_db
from .models import Fixture, Prediction, User, UserLineup
from .auth import decode_access_token

ESPN_BASE = "https://site.api.espn.com/apis/site/v2/sports/soccer"
_CACHE = {}
_TTL = 1800
router = APIRouter()
security = HTTPBearer(auto_error=False)

FORMATIONS = [
    "4-3-3", "4-4-2", "4-2-3-1", "3-5-2", "3-4-3", "5-3-2",
    "4-5-1", "5-4-1", "3-4-2-1", "4-1-4-1",
]


def _cache_get(key):
    item = _CACHE.get(key)
    if not item:
        return None
    if time.time() - item["ts"] > _TTL:
        return None
    return item["data"]


def _cache_set(key, data):
    _CACHE[key] = {"ts": time.time(), "data": data}


def _fetch_summary(league: str, event_id: str):
    key = f"summary:{league}:{event_id}"
    cached = _cache_get(key)
    if cached is not None:
        return cached
    try:
        r = httpx.get(f"{ESPN_BASE}/{league}/summary", params={"event": event_id}, timeout=20)
        r.raise_for_status()
        data = r.json()
        _cache_set(key, data)
        return data
    except Exception as e:
        print(f"[lineup-lab] summary failed {league}/{event_id}: {e}", flush=True)
        return None


def _extract_pos_abbr(p) -> str:
    pos = p.get("position")
    if not pos:
        athlete = p.get("athlete") or {}
        pos = athlete.get("position")
    if isinstance(pos, dict):
        return str(pos.get("abbreviation") or pos.get("name") or "").upper().strip()
    if isinstance(pos, str):
        return pos.upper().strip()
    return ""


def _pos_group(pos: str) -> str:
    p = (pos or "").upper().strip()
    if not p:
        return ""
    if p in ("G", "GK", "GOALKEEPER", "KEEPER") or "GOAL" in p:
        return "GK"
    if p in ("D", "DEF", "DEFENDER", "DF", "CB", "CD", "LCB", "RCB", "LB", "RB", "LWB", "RWB", "SW") or "BACK" in p or "DEF" in p:
        return "DEF"
    if p in ("F", "FWD", "FORWARD", "FW", "ST", "CF", "SS", "LW", "RW", "LF", "RF", "W", "STRIKER") or "FOR" in p or "STRIK" in p or "WING" in p or "ATTACK" in p:
        return "FWD"
    if p in ("M", "MID", "MIDFIELDER", "MF", "CM", "DM", "CDM", "AM", "CAM", "LM", "RM", "LCM", "RCM", "LDM", "RDM", "LAM", "RAM") or "MID" in p:
        return "MID"
    return ""


def _parse_formation_counts(formation: str):
    nums = [int(x) for x in re.findall(r"\d+", formation or "")]
    if not nums:
        return 4, 4, 2
    if nums[0] == 1 and sum(nums) == 11:
        nums = nums[1:]
    if sum(nums) == 10:
        d = nums[0]
        f = nums[-1] if len(nums) > 1 else 2
        m = 10 - d - f
        if d >= 1 and f >= 1 and m >= 0:
            return d, m, f
    if len(nums) == 1:
        d = nums[0]
        f = 2
        m = max(0, 10 - d - f)
        return d, m, f
    d = nums[0]
    f = nums[-1]
    m = max(0, 10 - d - f)
    return d, m, f


def _group_from_place(place: int, defc: int, midc: int, fwdc: int) -> str:
    if place <= 1:
        return "GK"
    if place <= 1 + defc:
        return "DEF"
    if place <= 1 + defc + midc:
        return "MID"
    return "FWD"


def _apply_formation_groups(starters, formation):
    defc, midc, fwdc = _parse_formation_counts(formation)
    has_places = any(
        isinstance(p.get("formationPlace"), (int, str)) and str(p.get("formationPlace")).isdigit()
        for p in starters
    )
    if has_places:
        starters.sort(key=lambda x: int(str(x.get("formationPlace") or 99)) if str(x.get("formationPlace") or "").isdigit() else 99)
        for idx, p in enumerate(starters):
            place = int(str(p.get("formationPlace"))) if str(p.get("formationPlace") or "").isdigit() else idx + 1
            p["posGroup"] = _group_from_place(place, defc, midc, fwdc)
    return starters


def _pick_roster(summary, side: str, team_name: str | None):
    if not summary:
        return None
    rosters = summary.get("rosters") or []
    for r in rosters:
        if (r.get("homeAway") or "").lower() == side:
            return r
    if team_name:
        tn = team_name.lower()
        for r in rosters:
            name = ((r.get("team") or {}).get("displayName") or "").lower()
            if name and (name in tn or tn in name):
                return r
    return None


def _players_from_roster(roster):
    starters = []
    subs = []
    for p in roster.get("roster") or []:
        athlete = p.get("athlete") or {}
        name = athlete.get("displayName") or athlete.get("shortName") or "Player"
        pid = str(athlete.get("id") or p.get("jersey") or name)
        pos_abbr = _extract_pos_abbr(p)
        pg = _pos_group(pos_abbr) or "MID"
        item = {
            "id": pid,
            "name": name,
            "shortName": athlete.get("shortName") or name,
            "jersey": str(p.get("jersey") or ""),
            "position": pos_abbr,
            "posGroup": pg,
            "formationPlace": p.get("formationPlace"),
            "officialStarter": bool(p.get("starter")),
            "subbedIn": bool(p.get("subbedIn")),
            "subbedOut": bool(p.get("subbedOut")),
        }
        if item["officialStarter"]:
            starters.append(item)
        else:
            subs.append(item)

    formation = roster.get("formation") or "4-4-2"
    if starters:
        _apply_formation_groups(starters, formation)
    else:
        starters = subs[:11]
        subs = subs[11:]
        _apply_formation_groups(starters, formation)

    return starters, subs


def _derive_formation(starters):
    d = m = f = 0
    for p in starters:
        g = p.get("posGroup")
        if g == "DEF":
            d += 1
        elif g == "MID":
            m += 1
        elif g == "FWD":
            f += 1
    if d + m + f == 0:
        return "4-4-2"
    return f"{d}-{m}-{f}"


def _placeholder_players(side: str):
    groups = [
        ("GK", 1), ("DEF", 2), ("DEF", 3), ("DEF", 4), ("DEF", 5),
        ("MID", 6), ("MID", 7), ("MID", 8), ("MID", 9),
        ("FWD", 10), ("FWD", 11),
    ]
    out = []
    for idx, (pg, jersey) in enumerate(groups):
        out.append({
            "id": f"placeholder-{side}-{jersey}",
            "name": "TBD",
            "shortName": "TBD",
            "jersey": str(jersey),
            "position": pg,
            "posGroup": pg,
            "formationPlace": idx + 1,
            "officialStarter": True,
            "subbedIn": False,
            "subbedOut": False,
            "placeholder": True,
        })
    return out


def _last_match_side(db: Session, team: str):
    if not team:
        return None
    last = (
        db.query(Fixture)
        .filter(
            Fixture.home_goals.isnot(None),
            Fixture.away_goals.isnot(None),
            ((Fixture.home_team == team) | (Fixture.away_team == team)),
        )
        .order_by(Fixture.date.desc())
        .limit(1)
        .first()
    )
    if not last:
        return None
    side = "home" if last.home_team == team else "away"
    summ = _fetch_summary(last.league_slug, last.external_id)
    roster = _pick_roster(summ, side, team)
    if not roster:
        return None
    starters, subs = _players_from_roster(roster)
    if not starters:
        return None
    formation = roster.get("formation") or _derive_formation(starters)
    return {
        "team": team,
        "source": "last_match",
        "formation": formation,
        "starters": starters,
        "bench": subs,
    }


def _side_data(db: Session, fixture: Fixture, side: str):
    team = fixture.home_team if side == "home" else fixture.away_team
    summary = _fetch_summary(fixture.league_slug, fixture.external_id)
    roster = _pick_roster(summary, side, team)

    if roster:
        starters, subs = _players_from_roster(roster)
        if starters:
            formation = roster.get("formation") or _derive_formation(starters)
            return {
                "team": team,
                "source": "official",
                "formation": formation,
                "starters": starters,
                "bench": subs,
            }

    prev = _last_match_side(db, team)
    if prev:
        return prev

    starters = _placeholder_players(side)
    return {
        "team": team,
        "source": "placeholder",
        "formation": "4-4-2",
        "starters": starters,
        "bench": [],
    }


def _poisson_pmf(k: int, lam: float) -> float:
    return math.exp(-lam) * (lam ** k) / math.factorial(k)


def _solve_total_goals(p_over: float) -> float:
    target = min(0.95, max(0.05, float(p_over or 0.45)))

    def over_prob(lam: float) -> float:
        return 1.0 - math.exp(-lam) * (1.0 + lam + lam * lam / 2.0)

    lo, hi = 0.3, 6.0
    for _ in range(45):
        mid = (lo + hi) / 2.0
        if over_prob(mid) < target:
            lo = mid
        else:
            hi = mid
    return (lo + hi) / 2.0


def _derive_lambdas(pred: Prediction):
    total = _solve_total_goals(getattr(pred, "p_over25", 0.45) or 0.45)
    diff = float(getattr(pred, "p_home", 0.4) or 0.4) - float(getattr(pred, "p_away", 0.3) or 0.3)
    share = min(0.78, max(0.22, 0.5 + 0.55 * diff))
    return total * share, total * (1.0 - share)


def _grid_probs(lh: float, la: float):
    max_g = 10
    ph = [_poisson_pmf(i, lh) for i in range(max_g + 1)]
    pa = [_poisson_pmf(i, la) for i in range(max_g + 1)]
    p_home = p_draw = p_away = p_over25 = p_btts = 0.0
    score_list = []
    total = 0.0
    for i in range(max_g + 1):
        for j in range(max_g + 1):
            pr = ph[i] * pa[j]
            total += pr
            if i > j:
                p_home += pr
            elif i == j:
                p_draw += pr
            else:
                p_away += pr
            if i + j >= 3:
                p_over25 += pr
            if i >= 1 and j >= 1:
                p_btts += pr
            score_list.append((f"{i}-{j}", pr))
    if total <= 0:
        total = 1.0
    score_list.sort(key=lambda x: x[1], reverse=True)
    top_scores = [{"score": s, "p": round(p / total, 4)} for s, p in score_list[:5]]
    return {
        "p_home": round(p_home / total, 4),
        "p_draw": round(p_draw / total, 4),
        "p_away": round(p_away / total, 4),
        "p_over25": round(p_over25 / total, 4),
        "p_btts": round(p_btts / total, 4),
        "lambda_home": round(lh, 3),
        "lambda_away": round(la, 3),
        "top_scores": top_scores,
    }


def _parse_formation(formation: str):
    defc, midc, fwdc = _parse_formation_counts(formation)
    return defc, midc, fwdc


def _tactical_profile(defc: int, midc: int, fwdc: int, att_q: float, mid_q: float, def_q: float, gk_q: float, mentality: str):
    ds = defc / 10.0
    ms = midc / 10.0
    fs = fwdc / 10.0
    attack = (0.30 + 0.95 * fs + 0.45 * ms + 0.10 * ds) * (max(0.35, att_q) ** 0.6) * (max(0.35, mid_q) ** 0.4)
    midfield = (0.30 + 0.80 * ms + 0.25 * fs + 0.25 * ds) * (max(0.35, mid_q) ** 0.8)
    defense = (0.30 + 0.85 * ds + 0.40 * ms + 0.08 * fs) * (max(0.35, def_q) ** 0.65) * (max(0.35, gk_q) ** 0.35)
    ment = (mentality or "balanced").lower()
    if ment == "attacking":
        attack *= 1.12
        midfield *= 1.02
        defense *= 0.90
    elif ment == "defensive":
        attack *= 0.88
        midfield *= 0.98
        defense *= 1.10
    overall = 0.4 * attack + 0.3 * midfield + 0.3 * defense
    return {"att": attack, "mid": midfield, "def": defense, "overall": overall}


def _slot_line_quality(slots, group: str) -> float:
    vals = []
    for s in slots:
        if (s.slotGroup or "").upper() != group:
            continue
        p = s.player
        if not p:
            vals.append(0.40)
            continue
        pg = (p.posGroup or "MID").upper()
        fit = 1.0 if pg == group else 0.88
        if group == "GK" and pg != "GK":
            fit = 0.35
        if group != "GK" and pg == "GK":
            fit = 0.55
        base = 1.0 if p.officialStarter else 0.93
        vals.append(fit * base)
    if not vals:
        return 0.5 if group in ("DEF", "MID", "FWD") else 0.4
    return sum(vals) / len(vals)


class SlotPlayerIn(BaseModel):
    id: str | None = None
    name: str | None = None
    posGroup: str = "MID"
    officialStarter: bool = True


class SlotIn(BaseModel):
    slotGroup: str = "MID"
    player: SlotPlayerIn | None = None


class SideIn(BaseModel):
    formation: str = "4-4-2"
    mentality: str = "balanced"
    slots: list[SlotIn] = []


class SimRequest(BaseModel):
    fixture_id: str
    home: SideIn
    away: SideIn


class SaveRequest(BaseModel):
    fixture_id: str
    payload: dict


@router.get("/lineup-lab/options/{fixture_id}")
def lineup_options(fixture_id: str, db: Session = Depends(get_db)):
    f = db.query(Fixture).filter_by(external_id=fixture_id).first()
    if not f:
        raise HTTPException(status_code=404, detail="Fixture not found")
    pred = db.query(Prediction).filter_by(fixture_external_id=f.external_id).first()
    baseline = None
    if pred:
        lh = getattr(pred, "lambda_home", None)
        la = getattr(pred, "lambda_away", None)
        if lh is None or la is None:
            lh, la = _derive_lambdas(pred)
        baseline = {
            "p_home": pred.p_home,
            "p_draw": pred.p_draw,
            "p_away": pred.p_away,
            "p_over25": pred.p_over25,
            "p_btts": pred.p_btts,
            "lambda_home": round(float(lh), 3),
            "lambda_away": round(float(la), 3),
            "top_scores": json.loads(pred.top_scores or "[]"),
        }
    return {
        "fixture": {
            "id": f.external_id,
            "league": f.league_slug,
            "date": f.date.isoformat() if f.date else None,
            "kickoff": f.kickoff,
            "home": f.home_team,
            "away": f.away_team,
            "status": f.status,
        },
        "baseline": baseline,
        "formations": FORMATIONS,
        "home": _side_data(db, f, "home"),
        "away": _side_data(db, f, "away"),
    }


@router.post("/lineup-lab/simulate")
def lineup_simulate(req: SimRequest, db: Session = Depends(get_db)):
    f = db.query(Fixture).filter_by(external_id=req.fixture_id).first()
    if not f:
        raise HTTPException(status_code=404, detail="Fixture not found")
    pred = db.query(Prediction).filter_by(fixture_external_id=f.external_id).first()
    if not pred:
        raise HTTPException(status_code=404, detail="No prediction for fixture")

    lh0 = getattr(pred, "lambda_home", None)
    la0 = getattr(pred, "lambda_away", None)
    if lh0 is None or la0 is None:
        lh0, la0 = _derive_lambdas(pred)
    lh0 = float(lh0)
    la0 = float(la0)

    base_probs = _grid_probs(lh0, la0)

    off_home = _side_data(db, f, "home")
    off_away = _side_data(db, f, "away")

    def official_profile(side_data):
        d, m, fw = _parse_formation(side_data.get("formation") or "4-4-2")
        return _tactical_profile(d, m, fw, 1.0, 1.0, 1.0, 1.0, "balanced")

    oh = official_profile(off_home)
    oa = official_profile(off_away)

    def custom_profile(side: SideIn):
        d, m, fw = _parse_formation(side.formation)
        gk_q = _slot_line_quality(side.slots, "GK")
        def_q = _slot_line_quality(side.slots, "DEF")
        mid_q = _slot_line_quality(side.slots, "MID")
        att_q = _slot_line_quality(side.slots, "FWD")
        return _tactical_profile(d, m, fw, att_q, mid_q, def_q, gk_q, side.mentality)

    ch = custom_profile(req.home)
    ca = custom_profile(req.away)

    def ratio(a, b):
        if not b or b <= 0:
            return 1.0
        return max(0.55, min(1.8, a / b))

    rh_att = ratio(ch["att"], oh["att"])
    rh_mid = ratio(ch["mid"], oh["mid"])
    rh_def = ratio(ch["def"], oh["def"])
    ra_att = ratio(ca["att"], oa["att"])
    ra_mid = ratio(ca["mid"], oa["mid"])
    ra_def = ratio(ca["def"], oa["def"])

    lh1 = lh0 * (rh_att ** 0.65) * ((1.0 / ra_def) ** 0.65) * (rh_mid ** 0.12)
    la1 = la0 * (ra_att ** 0.65) * ((1.0 / rh_def) ** 0.65) * (ra_mid ** 0.12)
    lh1 = max(0.12, min(4.8, lh1))
    la1 = max(0.12, min(4.8, la1))

    cust_probs = _grid_probs(lh1, la1)

    def pts_delta(key):
        return round((cust_probs[key] - base_probs[key]) * 100.0, 1)

    deltas = {
        "p_home": pts_delta("p_home"),
        "p_draw": pts_delta("p_draw"),
        "p_away": pts_delta("p_away"),
        "p_over25": pts_delta("p_over25"),
        "p_btts": pts_delta("p_btts"),
        "lambda_home": round(lh1 - lh0, 2),
        "lambda_away": round(la1 - la0, 2),
        "total_goals": round((lh1 + la1) - (lh0 + la0), 2),
    }

    def index_pack(custom_p, official_p):
        def idx(a, b):
            if not b or b <= 0:
                return 100
            v = int(round(100.0 * a / b))
            return max(40, min(170, v))

        att = idx(custom_p["att"], official_p["att"])
        mid = idx(custom_p["mid"], official_p["mid"])
        dfn = idx(custom_p["def"], official_p["def"])
        ovr = idx(custom_p["overall"], official_p["overall"])
        return {
            "official_index": {"att": 100, "mid": 100, "def": 100, "overall": 100},
            "custom_index": {"att": att, "mid": mid, "def": dfn, "overall": ovr},
            "delta": {"att": att - 100, "mid": mid - 100, "def": dfn - 100, "overall": ovr - 100},
        }

    teams = {
        "home": index_pack(ch, oh),
        "away": index_pack(ca, oa),
    }

    key_labels = [("p_home", "Home win"), ("p_draw", "Draw"), ("p_away", "Away win")]
    dom_key, dom_label = max(key_labels, key=lambda kv: abs(deltas[kv[0]]))
    base_pct = base_probs[dom_key] * 100.0
    cust_pct = cust_probs[dom_key] * 100.0
    dp = deltas[dom_key]
    if dp > 0.05:
        summary = f"{dom_label} probability rises from {base_pct:.1f}% to {cust_pct:.1f}% ({dp:+.1f} pts)."
    elif dp < -0.05:
        summary = f"{dom_label} probability drops from {base_pct:.1f}% to {cust_pct:.1f}% ({dp:+.1f} pts)."
    else:
        summary = f"{dom_label} probability stays at {cust_pct:.1f}%."
    summary += f" Expected goals total: {lh0 + la0:.2f} -> {lh1 + la1:.2f} ({deltas['total_goals']:+.2f})."

    return {
        "fixture_id": f.external_id,
        "baseline": base_probs,
        "custom": cust_probs,
        "deltas": deltas,
        "teams": teams,
        "summary": summary,
    }


def _current_user(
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


@router.post("/lineup-lab/save")
def lineup_save(
    req: SaveRequest,
    user: User = Depends(_current_user),
    db: Session = Depends(get_db),
):
    text = json.dumps(req.payload)[:20000]
    row = (
        db.query(UserLineup)
        .filter_by(user_id=user.id, fixture_external_id=req.fixture_id)
        .first()
    )
    if row:
        row.payload = text
    else:
        row = UserLineup(
            user_id=user.id,
            fixture_external_id=req.fixture_id,
            payload=text,
        )
        db.add(row)
    db.commit()
    return {"saved": True}


@router.get("/lineup-lab/saved/{fixture_id}")
def lineup_saved(
    fixture_id: str,
    user: User = Depends(_current_user),
    db: Session = Depends(get_db),
):
    row = (
        db.query(UserLineup)
        .filter_by(user_id=user.id, fixture_external_id=fixture_id)
        .first()
    )
    if not row:
        return {"saved": None}
    try:
        return {"saved": json.loads(row.payload or "null")}
    except Exception:
        return {"saved": None}
