"use client";
import { useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8765";

function FormPills({ form }: { form: any }) {
  if (!form) return null;
  return (
    <div className="form-pills">
      {(form.matches || []).map((m: any, i: number) => (
        <span key={i} className={`form-pill ${m.result === "W" ? "w" : m.result === "D" ? "d" : "l"}`}>
          {m.result}
        </span>
      ))}
    </div>
  );
}

export default function MatchContext({ matchId }: { matchId: string; league?: string }) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!matchId) return;
    setLoading(true);
    fetch(`${API}/match-context/${matchId}`)
      .then((r) => r.json())
      .then((d) => {
        setData(d);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [matchId]);

  if (loading) return <div className="lineups-empty">Loading match context...</div>;
  if (!data) return <div className="lineups-empty">Match context unavailable.</div>;

  const h2h = data.h2h || { matches: [] };
  const homeForm = data.home_form;
  const awayForm = data.away_form;

  return (
    <div className="ctx-wrap">
      <div className="ctx-grid">
        <div className="ctx-col">
          <h4>{data.home_team} form (last 5)</h4>
          <FormPills form={homeForm} />
          <div className="ctx-stats">
            <span>{homeForm?.wins || 0}W {homeForm?.draws || 0}D {homeForm?.losses || 0}L</span>
            <span>PPG {homeForm?.ppg ?? 0}</span>
            <span>GF {homeForm?.goals_for ?? 0} / GA {homeForm?.goals_against ?? 0}</span>
          </div>
          {data.home_table && (
            <div className="ctx-rank">
              League rank #{data.home_table.rank} / {data.home_table.pts} pts ({data.home_table.played} played)
            </div>
          )}
        </div>

        <div className="ctx-col">
          <h4>{data.away_team} form (last 5)</h4>
          <FormPills form={awayForm} />
          <div className="ctx-stats">
            <span>{awayForm?.wins || 0}W {awayForm?.draws || 0}D {awayForm?.losses || 0}L</span>
            <span>PPG {awayForm?.ppg ?? 0}</span>
            <span>GF {awayForm?.goals_for ?? 0} / GA {awayForm?.goals_against ?? 0}</span>
          </div>
          {data.away_table && (
            <div className="ctx-rank">
              League rank #{data.away_table.rank} / {data.away_table.pts} pts ({data.away_table.played} played)
            </div>
          )}
        </div>
      </div>

      <h4 className="ctx-h2h-title">Head-to-Head (last 5 meetings)</h4>
      <div className="ctx-h2h-summary">
        <span>{data.home_team} wins: {h2h.team_a_wins}</span>
        <span>Draws: {h2h.draws}</span>
        <span>{data.away_team} wins: {h2h.team_b_wins}</span>
        <span>Avg goals: {h2h.avg_goals}</span>
      </div>
      <div className="ctx-h2h-list">
        {(h2h.matches || []).length === 0 && (
          <div className="lineups-empty">No recent H2H matches in database.</div>
        )}
        {(h2h.matches || []).map((m: any, i: number) => (
          <div key={i} className="ctx-h2h-row">
            <span className="ctx-h2h-date">{m.date}</span>
            <span>{m.home}</span>
            <b>{m.score}</b>
            <span>{m.away}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
