import time
from datetime import date
import httpx
from sqlalchemy.orm import Session
from .models import Fixture

ESPN_BASE = "https://site.api.espn.com/apis/site/v2/sports/soccer"
ESPN_STANDINGS_BASE = "https://site.api.espn.com/apis/v2/sports/soccer"
_live_table_cache = {"ts": 0.0, "data": {}}
LIVE_TTL = 20.0


def _num(v, default=0):
    try:
        if isinstance(v, (int, float)):
            return int(round(v))
        if isinstance(v, str):
            return int(round(float(v.replace(",", ""))))
    except Exception:
        pass
    return default


def _fetch_live_for_league(slug: str):
    now = time.time()
    cached = _live_table_cache["data"].get(slug)
    if cached and now - cached["ts"] < LIVE_TTL:
        return cached["events"]
    events = []
    try:
        r = httpx.get(f"{ESPN_BASE}/{slug}/scoreboard", timeout=15)
        r.raise_for_status()
        data = r.json()
        for ev in data.get("events", []):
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
            events.append({
                "id": str(ev.get("id")),
                "league": slug,
                "home": (home.get("team") or {}).get("displayName"),
                "away": (away.get("team") or {}).get("displayName"),
                "home_goals": _num(home.get("score"), 0),
                "away_goals": _num(away.get("score"), 0),
                "status_detail": stype.get("shortDetail") or status.get("displayClock") or "LIVE",
                "clock": status.get("displayClock"),
            })
    except Exception:
        events = []
    _live_table_cache["data"][slug] = {"ts": now, "events": events}
    return events


def _fetch_espn_standings(slug: str):
    url = f"{ESPN_STANDINGS_BASE}/{slug}/standings"
    try:
        r = httpx.get(url, timeout=15)
        r.raise_for_status()
        data = r.json()
    except Exception:
        return None

    children = data.get("children") or []
    groups = []

    def parse_entries(entries, group_name=None):
        rows = []
        for entry in entries or []:
            team = (entry.get("team") or {}).get("displayName") or (entry.get("team") or {}).get("name")
            if not team:
                continue
            stat_map = {}
            for st in entry.get("stats") or []:
                name = st.get("name")
                val = st.get("value")
                disp = st.get("displayValue")
                if name:
                    stat_map[name] = val if val is not None else disp
                    if disp is not None:
                        stat_map[f"{name}_disp"] = disp

            played = _num(stat_map.get("gamesPlayed", stat_map.get("played", 0)))
            w = _num(stat_map.get("wins", 0))
            d = _num(stat_map.get("ties", stat_map.get("draws", 0)))
            l = _num(stat_map.get("losses", 0))
            gf = _num(stat_map.get("pointsFor", 0))
            ga = _num(stat_map.get("pointsAgainst", 0))
            pts = _num(stat_map.get("points", stat_map.get("pts", w * 3 + d)))
            gd = _num(stat_map.get("pointDifferential", gf - ga))
            rank = _num(stat_map.get("rank", 0))

            form_raw = stat_map.get("form_disp") or stat_map.get("form") or ""
            form = "".join([c for c in str(form_raw).upper() if c in "WDL"])[-5:]

            rows.append({
                "team": team,
                "group": group_name,
                "played": played,
                "w": w,
                "d": d,
                "l": l,
                "gf": gf,
                "ga": ga,
                "gd": gd,
                "pts": pts,
                "rank": rank,
                "form": form,
                "live": False,
                "live_score": None,
                "live_minute": None,
                "next_match": None,
            })
        return rows

    if children:
        for ch in children:
            cname = ch.get("name") or ""
            entries = ((ch.get("standings") or {}).get("entries")) or []
            rows = parse_entries(entries, cname)
            if rows:
                groups.append({"name": cname, "rows": rows})
    else:
        entries = ((data.get("standings") or {}).get("entries")) or []
        rows = parse_entries(entries, None)
        if rows:
            groups.append({"name": None, "rows": rows})

    return groups if groups else None


def _db_fixtures_map(db: Session, slug: str):
    rows = (
        db.query(Fixture)
        .filter(Fixture.league_slug == slug)
        .order_by(Fixture.date.asc())
        .all()
    )
    completed_stats = {}
    next_match = {}
    today = date.today()

    def ensure(team):
        if team and team not in completed_stats:
            completed_stats[team] = {
                "team": team,
                "played": 0,
                "w": 0,
                "d": 0,
                "l": 0,
                "gf": 0,
                "ga": 0,
                "form": [],
            }

    for f in rows:
        ensure(f.home_team)
        ensure(f.away_team)
        if f.home_goals is not None and f.away_goals is not None:
            hg, ag = int(f.home_goals), int(f.away_goals)
            for team, gf, ga in ((f.home_team, hg, ag), (f.away_team, ag, hg)):
                s = completed_stats[team]
                s["played"] += 1
                s["gf"] += gf
                s["ga"] += ga
                if gf > ga:
                    s["w"] += 1
                    s["form"].append("W")
                elif gf == ga:
                    s["d"] += 1
                    s["form"].append("D")
                else:
                    s["l"] += 1
                    s["form"].append("L")
        elif f.date and f.date >= today:
            ds = f.date.isoformat()
            if f.home_team and f.home_team not in next_match:
                next_match[f.home_team] = f"vs {f.away_team} ({ds})"
            if f.away_team and f.away_team not in next_match:
                next_match[f.away_team] = f"vs {f.home_team} ({ds})"

    return completed_stats, next_match


def _apply_live_overlay(groups, live_events, next_match):
    rows_by_team = {}
    default_group = groups[0]["name"] if groups else None
    for g in groups:
        for r in g["rows"]:
            r["next_match"] = r.get("next_match") or next_match.get(r["team"])
            rows_by_team[r["team"].lower()] = (g, r)

    for ev in live_events:
        home = ev.get("home")
        away = ev.get("away")
        if not home or not away:
            continue
        hg = int(ev.get("home_goals") or 0)
        ag = int(ev.get("away_goals") or 0)
        clock = ev.get("status_detail") or ev.get("clock") or "LIVE"
        score = f"{hg}-{ag}"

        for team, gf, ga in ((home, hg, ag), (away, ag, hg)):
            key = team.lower()
            if key not in rows_by_team:
                new_row = {
                    "team": team,
                    "group": default_group,
                    "played": 0,
                    "w": 0,
                    "d": 0,
                    "l": 0,
                    "gf": 0,
                    "ga": 0,
                    "gd": 0,
                    "pts": 0,
                    "rank": 0,
                    "form": "",
                    "live": False,
                    "live_score": None,
                    "live_minute": None,
                    "next_match": next_match.get(team),
                }
                if groups:
                    groups[-1]["rows"].append(new_row)
                    rows_by_team[key] = (groups[-1], new_row)
                else:
                    groups.append({"name": None, "rows": [new_row]})
                    rows_by_team[key] = (groups[0], new_row)

            grp, row = rows_by_team[key]
            row["live"] = True
            row["live_score"] = score
            row["live_minute"] = clock
            # provisional live contribution
            row["played"] += 1
            row["gf"] += gf
            row["ga"] += ga
            row["gd"] = row["gf"] - row["ga"]
            if gf > ga:
                row["w"] += 1
                row["form"] = (row.get("form") or "") + "W"
            elif gf == ga:
                row["d"] += 1
                row["form"] = (row.get("form") or "") + "D"
            else:
                row["l"] += 1
                row["form"] = (row.get("form") or "") + "L"
            row["form"] = row["form"][-5:]
            row["pts"] = row["w"] * 3 + row["d"]

    # ensure points/gd consistent and sort each group
    for g in groups:
        for r in g["rows"]:
            if not r.get("pts") and (r.get("w") or r.get("d")):
                r["pts"] = r["w"] * 3 + r["d"]
            r["gd"] = r["gf"] - r["ga"]
        g["rows"].sort(
            key=lambda r: (
                -(r.get("rank") if r.get("rank") else 999),
                -r.get("pts", 0),
                -r.get("gd", 0),
                -r.get("gf", 0),
                r["team"],
            )
        )
        for idx, r in enumerate(g["rows"], start=1):
            if not r.get("rank") or r.get("rank", 0) <= 0:
                r["rank"] = idx
    return groups


def _db_only_groups(completed_stats, next_match):
    rows = []
    for s in completed_stats.values():
        rows.append({
            "team": s["team"],
            "group": None,
            "played": s["played"],
            "w": s["w"],
            "d": s["d"],
            "l": s["l"],
            "gf": s["gf"],
            "ga": s["ga"],
            "gd": s["gf"] - s["ga"],
            "pts": s["w"] * 3 + s["d"],
            "rank": 0,
            "form": "".join(s["form"][-5:]),
            "live": False,
            "live_score": None,
            "live_minute": None,
            "next_match": next_match.get(s["team"]),
        })
    return [{"name": None, "rows": rows}] if rows else []


def get_league_table(db: Session, slug: str):
    live_events = _fetch_live_for_league(slug)
    completed_stats, next_match = _db_fixtures_map(db, slug)

    espn_groups = _fetch_espn_standings(slug)
    if espn_groups:
        # enrich form/next_match from DB if missing
        for g in espn_groups:
            for r in g["rows"]:
                if not r.get("form") and r["team"] in completed_stats:
                    r["form"] = "".join(completed_stats[r["team"]]["form"][-5:])
                if not r.get("next_match"):
                    r["next_match"] = next_match.get(r["team"])
        groups = _apply_live_overlay(espn_groups, live_events, next_match)
        source = "espn+live"
    else:
        groups = _db_only_groups(completed_stats, next_match)
        groups = _apply_live_overlay(groups, live_events, next_match)
        source = "db+live"

    flat = []
    for g in groups:
        for r in g["rows"]:
            r["group"] = g.get("name")
            flat.append(r)

    return {
        "league": slug,
        "groups": groups,
        "table": flat,
        "live_matches": live_events,
        "live_count": sum(1 for r in flat if r.get("live")),
        "total_teams": len(flat),
        "source": source,
    }
