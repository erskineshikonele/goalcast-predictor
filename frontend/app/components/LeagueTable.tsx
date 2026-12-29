"use client";
import { useEffect, useState } from "react";
import { leagueName } from "../lib/leagues";

const API = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8765";

export default function LeagueTable({ slug }: { slug: string }) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch(`${API}/leagues/${slug}/table`)
      .then((r) => r.json())
      .then((d) => {
        setData(d);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [slug]);

  if (loading) return <div className="empty">Loading table...</div>;
  const table = data?.table || [];
  if (table.length === 0) {
    return <div className="empty">No completed matches yet for this league.</div>;
  }

  return (
    <div className="board-wrap">
      <div className="board-head">
        <div>
          <h2>{leagueName(slug)} Table</h2>
          <p className="board-sub">Computed from completed matches in GoalCast database</p>
        </div>
      </div>
      <table className="board-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Team</th>
            <th>P</th>
            <th>W</th>
            <th>D</th>
            <th>L</th>
            <th>GF</th>
            <th>GA</th>
            <th>GD</th>
            <th>Pts</th>
            <th>Form</th>
          </tr>
        </thead>
        <tbody>
          {table.map((r: any) => (
            <tr key={r.team}>
              <td>{r.rank}</td>
              <td>{r.team}</td>
              <td>{r.played}</td>
              <td>{r.w}</td>
              <td>{r.d}</td>
              <td>{r.l}</td>
              <td>{r.gf}</td>
              <td>{r.ga}</td>
              <td>{r.gd}</td>
              <td className="pts-cell">{r.pts}</td>
              <td>
                <span className="form-inline">{r.form}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
