"use client";
import { useEffect, useState } from "react";
import ProbabilityBar from "./ProbabilityBar";
import LineupPitch from "./LineupPitch";

const API = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8765";

export default function MatchDetail({ match }: { match: any }) {
  const [lineups, setLineups] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"stats" | "lineups">("stats");

  useEffect(() => {
    if (!match?.id) { setLoading(false); return; }
    setLoading(true);
    fetch(`${API}/lineups/${match.id}?league=${match.league || "auto"}`)
      .then((r) => r.json())
      .then((data) => { setLineups(data); setLoading(false); })
      .catch(() => { setLineups({ available: false }); setLoading(false); });
  }, [match?.id, match?.league]);

  return (
    <div className="match-detail">
      <div className="detail-tabs">
        <button className={`detail-tab ${tab === "stats" ? "active" : ""}`} onClick={() => setTab("stats")}>Prediction</button>
        <button className={`detail-tab ${tab === "lineups" ? "active" : ""}`} onClick={() => setTab("lineups")}>Lineups</button>
      </div>

      {tab === "stats" && (
        <div className="detail-grid">
          <div className="detail-col">
            <h4>Match result</h4>
            <ProbabilityBar label="Home" value={match.p_home} color="var(--home)" />
            <ProbabilityBar label="Draw" value={match.p_draw} color="var(--draw)" />
            <ProbabilityBar label="Away" value={match.p_away} color="var(--away)" />
          </div>
          <div className="detail-col">
            <h4>Goals</h4>
            <ProbabilityBar label="Over 2.5" value={match.p_over25} color="var(--green)" />
            <ProbabilityBar label="BTTS" value={match.p_btts} color="var(--green)" />
          </div>
          <div className="detail-col">
            <h4>Top scorelines</h4>
            {(match.top_scores || []).slice(0, 5).map((s: any) => (
              <div className="score-line" key={s.score}>
                <span className="score-cell">{s.score}</span>
                <div className="pbar-track">
                  <div className="pbar-fill" style={{ width: `${s.p * 100}%`, background: "var(--green)" }} />
                </div>
                <span className="score-pct">{(s.p * 100).toFixed(0)}%</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "lineups" && (
        <div className="lineups-area">
          {loading && <div className="lineups-empty">Loading lineups?</div>}
          {!loading && (!lineups || !lineups.available) && (
            <div className="lineups-empty">Lineups are not available yet. Check back closer to kickoff.</div>
          )}
          {!loading && lineups?.available && (
            <LineupPitch home={lineups.home} away={lineups.away} />
          )}
        </div>
      )}
    </div>
  );
}
