import sys, json, os
sys.path.append(".")
from datetime import date
import pandas as pd
from sqlalchemy import text
from app.db import SessionLocal, Base, engine
from app.models import Fixture, Prediction
from app.ingestion import sync_leagues, sync_fixtures
from app.predictor import DixonColes
from app.config import LEAGUES

DAYS_BACK = int(os.getenv("INGEST_DAYS_BACK", "400"))


def ensure_schema():
    with engine.connect().execution_options(isolation_level="AUTOCOMMIT") as conn:
        conn.execute(text(
            "ALTER TABLE predictions ADD COLUMN IF NOT EXISTS lambda_home DOUBLE PRECISION"
        ))
        conn.execute(text(
            "ALTER TABLE predictions ADD COLUMN IF NOT EXISTS lambda_away DOUBLE PRECISION"
        ))
        rows = conn.execute(text(
            "SELECT column_name FROM information_schema.columns "
            "WHERE table_name = 'predictions' AND column_name IN ('lambda_home', 'lambda_away')"
        )).fetchall()
    cols = [r[0] for r in rows]
    print(f"[schema] lambda columns present: {cols}", flush=True)
    if "lambda_home" not in cols or "lambda_away" not in cols:
        raise RuntimeError("lambda_home / lambda_away could not be added to predictions table")


def main():
    Base.metadata.create_all(bind=engine)
    ensure_schema()
    db = SessionLocal()
    try:
        sync_leagues(db, LEAGUES)
        sync_fixtures(db, LEAGUES)

        rows = db.query(Fixture).filter(
            Fixture.home_goals.isnot(None), Fixture.away_goals.isnot(None)
        ).all()
        if len(rows) < 30:
            print(f"Only {len(rows)} completed matches - need more history.")
            return

        df = pd.DataFrame([{
            "home_team": r.home_team, "away_team": r.away_team,
            "home_goals": r.home_goals, "away_goals": r.away_goals,
            "date": pd.Timestamp(r.date),
        } for r in rows]).dropna()

        model = DixonColes().fit(df)
        print(f"Fitted: home_adv={model.home_adv:.3f} rho={model.rho:.3f}")

        upcoming = db.query(Fixture).filter(
            Fixture.status.in_(["scheduled", "notstarted", "NS"]),
            Fixture.date >= date.today(),
        ).all()

        written = 0
        skipped_teams = 0
        for f in upcoming:
            if f.home_team not in model.idx or f.away_team not in model.idx:
                skipped_teams += 1
                continue
            p = model.predict(f.home_team, f.away_team)
            existing = db.query(Prediction).filter_by(
                fixture_external_id=f.external_id
            ).first()
            if existing:
                existing.p_home, existing.p_draw, existing.p_away = (
                    p["p_home"], p["p_draw"], p["p_away"]
                )
                existing.p_over25, existing.p_btts = p["p_over25"], p["p_btts"]
                existing.top_scores = json.dumps(p["top_scores"])
                existing.lambda_home = p.get("lambda_home")
                existing.lambda_away = p.get("lambda_away")
            else:
                db.add(Prediction(
                    fixture_external_id=f.external_id,
                    p_home=p["p_home"],
                    p_draw=p["p_draw"],
                    p_away=p["p_away"],
                    p_over25=p["p_over25"],
                    p_btts=p["p_btts"],
                    top_scores=json.dumps(p["top_scores"]),
                    lambda_home=p.get("lambda_home"),
                    lambda_away=p.get("lambda_away"),
                ))
            written += 1
        db.commit()
        print(f"Wrote {written} predictions (skipped {skipped_teams} unknown-team fixtures).")
    finally:
        db.close()


if __name__ == "__main__":
    main()
