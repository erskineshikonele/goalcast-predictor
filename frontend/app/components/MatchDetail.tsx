"use client";
import { useEffect, useState } from "react";
import ProbabilityBar from "./ProbabilityBar";
import LineupPitch from "./LineupPitch";
import MatchContext from "./MatchContext";
import type { SlipLeg } from "../lib/slip";

const API = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8765";

export default function MatchDetail({
  match,
  token,
  onAddLeg,
}: {
  match: any;
  token?: string | null;
  onAddLeg?: (leg: SlipLeg) => void;
}) {
  const [lineups, setLineups] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"stats" | "context" | "lineups">("stats");
  const [pickMsg, setPickMsg] = useState("");

  useEffect(() => {
    if (!match?.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    fetch(`${API}/lineups/${match.id}?league=${match.league || "auto"}`)
      .then((r) => r.json())
      .then((data) => { setLineups(data); setLoading(false); })
      .catch(() => { setLineups({ available: false }); setLoading(false); });
  }, [match?.id, match?.league]);

  const addLeg = (market: string, selection: string, label: string, prob: number, key: string) => {
    if (!onAddLeg) return;
    const fairOdd = match.fair_odds?.[key] || (prob > 0 ? Number((1 / prob).toFixed(2)) : 0);
    const marketOdd = match.market_odds?.[key] || fairOdd;
    const evPct = match.ev?.[key] || 0;
    onAddLeg({
      id: `${match.id}-${key}`,
      matchId: match.id,
      league: match.league,
      home: match.home,
      away: match.away,
      market,
      selection,
      label,
      prob,
      fairOdd,
      marketOdd,
      evPct,
    });
  };

  const submitPick = async (pickType: string, pickValue: string) => {
    if (!token) {
      setPickMsg("Sign in to earn leaderboard points.");
      return;
    }
    try {
      const res = await fetch(`${API}/picks`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          fixture_external_id: match.id,
          pick_type: pickType,
          pick_value: pickValue,
        }),
      });
      const d = await res.json();
      setPickMsg(res.ok ? `Saved: ${pickType} ${pickValue}` : d.detail || "Could not save pick");
    } catch {
      setPickMsg("Server unreachable");
    }
  };

  const hasPrediction = match.p_home != null;

  return (
    <div className="match-detail">
      <div className="detail-tabs">
        <button className={`detail-tab ${tab === "stats" ? "active" : ""}`} onClick={() => setTab("stats")}>
          Prediction
        </button>
        <button className={`detail-tab ${tab === "context" ? "active" : ""}`} onClick={() => setTab("context")}>
          Context
        </button>
        <button className={`detail-tab ${tab === "lineups" ? "active" : ""}`} onClick={() => setTab("lineups")}>
          Lineups {lineups?.injuries_home?.length || lineups?.injuries_away?.length ? "(Injuries)" : ""}
        </button>
      </div>

      {tab === "stats" && (
        <>
          {!hasPrediction ? (
            <div className="lineups-empty">
              Model prediction is not available for this fixture yet (teams may be new or missing history).
              Check Context or Lineups tabs.
            </div>
          ) : (
            <>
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

              {match.market_odds && (
                <div className="value-strip">
                  <div className="value-title">Betway Market vs Model Fair Odds</div>
                  <div className="value-grid">
                    {[
                      ["1 Home", "home", match.p_home],
                      ["X Draw", "draw", match.p_draw],
                      ["2 Away", "away", match.p_away],
                      ["Over 2.5", "over25", match.p_over25],
                      ["BTTS", "btts", match.p_btts],
                    ].map(([label, key, prob]: any) => {
                      const mkt = match.market_odds?.[key];
                      const fair = match.fair_odds?.[key];
                      const ev = match.ev?.[key] ?? 0;
                      if (!mkt) return null;
                      return (
                        <div key={key} className="value-cell">
                          <div className="value-cell-top">
                            <b>{label}</b>
                            {ev >= 2 ? <span className="ev-badge">+{ev}% EV</span> : <span className="ev-dim">{ev}%</span>}
                          </div>
                          <div className="value-odds">
                            <span>Mkt {mkt}</span> / <span>Fair {fair}</span>
                          </div>
                          {onAddLeg && (
                            <button
                              className="mini-add"
                              onClick={() => addLeg(key, label, `${match.home} vs ${match.away} - ${label}`, prob, key)}
                            >
                              + Slip
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="pick-row">
                <span className="stat-label">Supersport Points:</span>
                <button className="mini-add" onClick={() => submitPick("1X2", "1")}>Pick 1</button>
                <button className="mini-add" onClick={() => submitPick("1X2", "X")}>Pick X</button>
                <button className="mini-add" onClick={() => submitPick("1X2", "2")}>Pick 2</button>
                {match.top_scores?.[0] && (
                  <button className="mini-add" onClick={() => submitPick("SCORE", match.top_scores[0].score)}>
                    Pick Score {match.top_scores[0].score} (3pts)
                  </button>
                )}
              </div>
              {pickMsg && <div className="slip-msg">{pickMsg}</div>}

              {match.live_win_prob && (
                <div className="live-wp-detail">
                  <b>Live Win Probability ({match.live_win_prob.minute}')</b>
                  <span>Home {(match.live_win_prob.home * 100).toFixed(0)}%</span>
                  <span>Draw {(match.live_win_prob.draw * 100).toFixed(0)}%</span>
                  <span>Away {(match.live_win_prob.away * 100).toFixed(0)}%</span>
                </div>
              )}
            </>
          )}
        </>
      )}

      {tab === "context" && <MatchContext matchId={match.id} league={match.league} />}

      {tab === "lineups" && (
        <div className="lineups-area">
          {lineups?.injuries_home?.length > 0 || lineups?.injuries_away?.length > 0 ? (
            <div className="injury-banner">
              <b>Injury / Availability Alert:</b>{" "}
              Home: {lineups.injuries_home?.map((i: any) => `${i.player} (${i.status})`).join(", ") || "None"} |{" "}
              Away: {lineups.injuries_away?.map((i: any) => `${i.player} (${i.status})`).join(", ") || "None"}
            </div>
          ) : null}

          {loading && <div className="lineups-empty">Loading lineups...</div>}
          {!loading && (!lineups || !lineups.available) && (
            <div className="lineups-empty">
              Lineups are not available yet ({lineups?.lineup_status || "check back closer to kickoff"}).
            </div>
          )}
          {!loading && lineups?.available && <LineupPitch home={lineups.home} away={lineups.away} />}
        </div>
      )}
    </div>
  );
}
