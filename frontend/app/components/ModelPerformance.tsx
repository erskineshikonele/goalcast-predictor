"use client";
import { useEffect, useState } from "react";
import { leagueName, leagueBadge } from "../lib/leagues";

const API = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8765";

export default function ModelPerformance() {
  const [perf, setPerf] = useState<any>(null);

  useEffect(() => {
    fetch(`${API}/model/performance`)
      .then((r) => r.json())
      .then(setPerf)
      .catch(() => {});
  }, []);

  if (!perf) return <div className="empty">Loading model performance...</div>;
  if (!perf.sample_size) return <div className="empty">No historical samples yet.</div>;

  return (
    <div className="perf-wrap">
      <div className="perf-cards">
        <div className="perf-card">
          <div className="stat-label">Accuracy</div>
          <div className="stat-big">{(perf.accuracy * 100).toFixed(1)}%</div>
        </div>
        <div className="perf-card">
          <div className="stat-label">Log Loss</div>
          <div className="stat-big">{perf.log_loss}</div>
        </div>
        <div className="perf-card">
          <div className="stat-label">Brier Score</div>
          <div className="stat-big">{perf.brier}</div>
        </div>
        <div className="perf-card">
          <div className="stat-label">Samples</div>
          <div className="stat-big">{perf.sample_size}</div>
        </div>
      </div>

      <h3 className="section-h">Calibration Curve</h3>
      <div className="calib-grid">
        {perf.calibration.map((c: any) => (
          <div key={c.bucket} className="calib-row">
            <span className="calib-bucket">{c.bucket}</span>
            <div className="calib-track">
              <div className="calib-pred" style={{ width: `${c.avg_predicted * 100}%` }} />
            </div>
            <span className="calib-val">
              pred {(c.avg_predicted * 100).toFixed(0)}% / actual {(c.actual_rate * 100).toFixed(0)}% ({c.count})
            </span>
          </div>
        ))}
      </div>

      <h3 className="section-h">Performance by League</h3>
      <table className="board-table">
        <thead>
          <tr>
            <th>League</th>
            <th>Matches</th>
            <th>Accuracy</th>
            <th>Avg Conf</th>
            <th>Log Loss</th>
          </tr>
        </thead>
        <tbody>
          {perf.leagues.map((l: any) => (
            <tr key={l.league}>
              <td>
                <span className="side-badge" style={{ marginRight: 8 }}>{leagueBadge(l.league)}</span>
                {leagueName(l.league)}
              </td>
              <td>{l.count}</td>
              <td>{(l.accuracy * 100).toFixed(1)}%</td>
              <td>{(l.avg_conf * 100).toFixed(1)}%</td>
              <td>{l.log_loss}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h3 className="section-h">Recent Model Predictions</h3>
      <div className="recent-grid">
        {perf.recent.map((r: any, i: number) => (
          <div key={i} className={`recent-chip ${r.hit ? "hit" : "miss"}`}>
            <span>{r.date}</span>
            <span>{r.home} {r.score} {r.away}</span>
            <b>{r.pick} ({Math.round(r.conf * 100)}%)</b>
          </div>
        ))}
      </div>
    </div>
  );
}
