import sys
sys.path.append(".")
import pandas as pd
from app.db import SessionLocal
from app.models import Fixture, BacktestResult
from app.predictor import DixonColes
from app.evaluation import log_loss, brier, accuracy

def main():
    db = SessionLocal()
    try:
        rows = db.query(Fixture).filter(
            Fixture.home_goals.isnot(None), Fixture.away_goals.isnot(None)
        ).all()
        df = pd.DataFrame([{
            "home_team": r.home_team, "away_team": r.away_team,
            "home_goals": r.home_goals, "away_goals": r.away_goals,
            "date": pd.Timestamp(r.date), "league": r.league_slug,
        } for r in rows]).dropna().sort_values("date")
        cutoff = int(len(df) * 0.7)
        train, test = df.iloc[:cutoff], df.iloc[cutoff:]
        model = DixonColes().fit(train, reference_date=train.date.max())
        probs, y = [], []
        for _, r in test.iterrows():
            if r.home_team not in model.idx or r.away_team not in model.idx:
                continue
            p = model.predict(r.home_team, r.away_team)
            probs.append([p["p_home"], p["p_draw"], p["p_away"]])
            y.append(0 if r.home_goals > r.away_goals else 1 if r.home_goals == r.away_goals else 2)
        if not y:
            print("No evaluable matches."); return
        ll, br, ac = log_loss(y, probs), brier(y, probs), accuracy(y, probs)
        print(f"n={len(y)} log_loss={ll:.4f} brier={br:.4f} accuracy={ac:.3f}")
        db.add(BacktestResult(league_slug="all", log_loss=ll, brier=br,
                              accuracy=ac, n_matches=len(y)))
        db.commit()
    finally:
        db.close()

if __name__ == "__main__":
    main()
