import os
import httpx
from datetime import date, timedelta
from sqlalchemy.orm import Session
from .models import League, Fixture

BASE = "https://site.api.espn.com/apis/site/v2/sports/soccer"
LEAGUE_NAMES = {
    "eng.1": "Premier League",
    "eng.2": "Championship",
    "esp.1": "La Liga",
    "esp.2": "Segunda Division",
    "ita.1": "Serie A",
    "ita.2": "Serie B",
    "ger.1": "Bundesliga",
    "ger.2": "2. Bundesliga",
    "fra.1": "Ligue 1",
    "fra.2": "Ligue 2",
    "uefa.champions": "Champions League",
    "uefa.europa": "Europa League",
    "uefa.europa.conf": "Conference League",
    "ned.1": "Eredivisie",
    "por.1": "Primeira Liga",
    "rsa.1": "Betway Premiership",
}

SLUG_CANDIDATES = {
    "uefa.champions": ["uefa.champions", "uefa.champions_league"],
    "uefa.europa": ["uefa.europa", "uefa.europa_league"],
    "uefa.europa.conf": ["uefa.europa.conf", "uefa.conference", "uefa.europa_conference"],
    "rsa.1": ["rsa.1", "rsa.psl", "rsa.premier"],
}


def _months_between(start, end):
    y, m = start.year, start.month
    while (y, m) <= (end.year, end.month):
        yield f"{y:04d}{m:02d}"
        m += 1
        if m > 12:
            m = 1
            y += 1


def sync_leagues(db, leagues):
    for slug in leagues:
        name = LEAGUE_NAMES.get(slug, slug)
        existing = db.query(League).filter_by(slug=slug).first()
        if existing:
            if existing.name != name:
                existing.name = name
        else:
            db.add(League(slug=slug, name=name))
    db.commit()


def _parse_and_upsert(db, league_slug, events):
    added = 0
    for ev in events:
        ext = str(ev.get("id") or "").strip()
        if not ext or ext == "None":
            continue
        comp = (ev.get("competitions") or [{}])[0]
        competitors = comp.get("competitors") or []

        home = next((c for c in competitors if (c.get("homeAway") or "").lower() == "home"), None)
        away = next((c for c in competitors if (c.get("homeAway") or "").lower() == "away"), None)
        if (not home or not away) and len(competitors) >= 2:
            home, away = competitors[0], competitors[1]
        if not home or not away:
            continue

        def team_name(c):
            t = c.get("team") or {}
            return (
                t.get("displayName")
                or t.get("shortDisplayName")
                or t.get("name")
                or t.get("abbreviation")
                or "TBD"
            )

        d = ev.get("date")
        match_date = date.fromisoformat(d[:10]) if d else None

        status_obj = ev.get("status") or comp.get("status") or {}
        stype = status_obj.get("type") or {}
        state = (stype.get("state") or "").lower()
        name = stype.get("name") or ""
        completed = bool(stype.get("completed")) or state == "post" or name in (
            "STATUS_FULL_TIME",
            "STATUS_FINAL",
            "STATUS_FINAL_PEN",
            "STATUS_FINAL_AET",
        )
        if state in ("pre", "in") or name in ("STATUS_SCHEDULED", "STATUS_IN_PROGRESS", "STATUS_HALFTIME"):
            completed = False
        status = "final" if completed else "scheduled"

        hg = int(home["score"]) if completed and home.get("score") not in (None, "") else None
        ag = int(away["score"]) if completed and away.get("score") not in (None, "") else None

        existing = db.query(Fixture).filter_by(external_id=ext).first()
        if existing:
            existing.status = status
            existing.home_goals = hg
            existing.away_goals = ag
            existing.date = match_date
            existing.kickoff = d
            existing.league_slug = league_slug
            existing.home_team = team_name(home)
            existing.away_team = team_name(away)
        else:
            db.add(
                Fixture(
                    external_id=ext,
                    league_slug=league_slug,
                    date=match_date,
                    kickoff=d,
                    home_team=team_name(home),
                    away_team=team_name(away),
                    home_goals=hg,
                    away_goals=ag,
                    status=status,
                )
            )
            added += 1
    db.commit()
    return added


def _fetch_scoreboard(client, slug, params):
    url = f"{BASE}/{slug}/scoreboard"
    try:
        r = client.get(url, params=params)
        r.raise_for_status()
        return r.json().get("events", [])
    except Exception as e:
        print(f"  skipped {slug} {params}: {e}", flush=True)
        return []


def sync_fixtures(db, league_slugs, season=None):
    today = date.today()
    days_back = int(os.getenv("INGEST_DAYS_BACK", "400"))
    start = today - timedelta(days=days_back)
    end = today + timedelta(days=200)
    months = list(_months_between(start, end))
    years = list(range(start.year, end.year + 1))

    with httpx.Client(timeout=30) as client:
        for slug in league_slugs:
            candidates = SLUG_CANDIDATES.get(slug, [slug])
            added_total = 0
            events_seen = 0

            for cand in candidates:
                cand_added = 0
                cand_events = 0
                for ym in months:
                    print(f"Fetching {slug} ({cand}) {ym}...", flush=True)
                    events = _fetch_scoreboard(client, cand, {"dates": ym, "limit": 500})
                    cand_events += len(events)
                    if events:
                        cand_added += _parse_and_upsert(db, slug, events)
                if cand_events > 0:
                    added_total += cand_added
                    events_seen += cand_events
                    print(f"Monthly {slug} via {cand}: {cand_events} events, {cand_added} new.", flush=True)
                    break

            db_count = db.query(Fixture).filter_by(league_slug=slug).count()

            if events_seen == 0 or db_count == 0:
                for cand in candidates:
                    if events_seen > 0:
                        break
                    cand_events = 0
                    cand_added = 0
                    for yr in years:
                        print(f"Yearly {slug} ({cand}) {yr}...", flush=True)
                        events = _fetch_scoreboard(client, cand, {"dates": f"{yr}", "limit": 1000})
                        cand_events += len(events)
                        if events:
                            cand_added += _parse_and_upsert(db, slug, events)
                    if cand_events > 0:
                        added_total += cand_added
                        events_seen += cand_events
                        print(f"Yearly {slug} via {cand}: {cand_events} events, {cand_added} new.", flush=True)
                        break

            db_count = db.query(Fixture).filter_by(league_slug=slug).count()
            print(f"Done {slug}: {added_total} new fixtures (DB total {db_count}).", flush=True)
