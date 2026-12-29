"use client";
import { useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8765";

export default function Leaderboard({ token }: { token: string | null }) {
  const [period, setPeriod] = useState<"all" | "weekly" | "monthly">("all");
  const [data, setData] = useState<any>(null);
  const [myPicks, setMyPicks] = useState<any>(null);

  useEffect(() => {
    fetch(`${API}/leaderboard?period=${period}`)
      .then((r) => r.json())
      .then(setData)
      .catch(() => {});
  }, [period]);

  useEffect(() => {
    if (!token) return;
    fetch(`${API}/my-picks`, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => r.json())
      .then(setMyPicks)
      .catch(() => {});
  }, [token]);

  const leaders = data?.leaders || [];

  return (
    <div className="board-wrap">
      <div className="board-head">
        <div>
          <h2>Leaderboard</h2>
          <p className="board-sub">Exact score = 3 pts / Close = 1.5 pts / Outcome = 1 pt</p>
        </div>
        <div className="board-tabs">
          {(["all", "weekly", "monthly"] as const).map((p) => (
            <button
              key={p}
              className={period === p ? "date-tab active" : "date-tab"}
              onClick={() => setPeriod(p)}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      {myPicks && (
        <div className="my-points-card">
          <div>
            <div className="stat-label">Your total points</div>
            <div className="stat-big">{myPicks.total_points}</div>
          </div>
          <div>
            <div className="stat-label">Picks submitted</div>
            <div className="stat-big">{myPicks.picks?.length || 0}</div>
          </div>
        </div>
      )}

      <table className="board-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Player</th>
            <th>Picks</th>
            <th>Exact</th>
            <th>Points</th>
          </tr>
        </thead>
        <tbody>
          {leaders.map((row: any) => (
            <tr key={`${row.user_id}-${row.name}`}>
              <td>{row.rank}</td>
              <td>{row.name}</td>
              <td>{row.picks}</td>
              <td>{row.exact}</td>
              <td className="pts-cell">{row.points}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
