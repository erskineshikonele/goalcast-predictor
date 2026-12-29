"use client";
import { useEffect, useMemo, useState } from "react";
import { leagueName } from "../lib/leagues";

const API = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8765";

function zoneClass(rank: number, total: number, slug: string) {
  const isUefa = slug === "uefa.champions" || slug === "uefa.europa" || slug === "uefa.europa.conf";
  if (isUefa && total >= 20) {
    if (rank <= 8) return "zone-uefa";
    if (rank <= 24) return "zone-uel";
    return "zone-releg";
  }
  if (total <= 5) {
    if (rank <= 2) return "zone-uefa";
    if (rank === total) return "zone-releg";
    return "";
  }
  if (rank <= 4) return "zone-uefa";
  if (rank === 5) return "zone-uel";
  if (rank === 6) return "zone-uecl";
  if (rank > total - 3) return "zone-releg";
  return "";
}

function sortRows(rows: any[]) {
  return [...rows].sort((a, b) => {
    const ar = a.rank && a.rank > 0 ? a.rank : 999;
    const br = b.rank && b.rank > 0 ? b.rank : 999;
    if (ar !== br) return ar - br;
    return (
      (b.pts || 0) - (a.pts || 0) ||
      (b.gd || 0) - (a.gd || 0) ||
      (b.gf || 0) - (a.gf || 0) ||
      String(a.team).localeCompare(String(b.team))
    );
  });
}

export default function LeagueTable({ slug, fallbackFixtures = [] }: { slug: string; fallbackFixtures?: any[] }) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(`${API}/leagues/${slug}/table`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("not found"))))
      .then((d) => {
        if (active) {
          setData(d);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) {
          setData({ groups: [], live_matches: [], table: [], error: true });
          setLoading(false);
        }
      });
    return () => { active = false; };
  }, [slug]);

  const groups: { name: string | null; rows: any[] }[] = data?.groups || [];
  const liveMatches: any[] = data?.live_matches || [];

  if (loading && groups.length === 0) {
    return <div className="empty">Loading table...</div>;
  }
  if (groups.length === 0 || groups.every((g) => (g.rows || []).length === 0)) {
    return <div className="empty">No teams or fixtures found for {leagueName(slug)} yet.</div>;
  }

  const multipleGroups = groups.length > 1 || (groups[0]?.name && groups[0].name !== "Overall");

  return (
    <div className="board-wrap">
      <div className="board-head">
        <div>
          <h2>{leagueName(slug)} Table</h2>
          <p className="board-sub">
            Live playing teams, completed matches & upcoming fixtures
            {data?.live_count ? ` ? ${data.live_count} playing now` : ""}
          </p>
        </div>
      </div>

      <div className="zone-legend">
        <span><i className="dot dot-uefa" /> UEFA / Champions League</span>
        <span><i className="dot dot-uel" /> Europa League</span>
        <span><i className="dot dot-uecl" /> Conference League</span>
        <span><i className="dot dot-releg" /> Relegation / Eliminated</span>
      </div>

      {liveMatches.length > 0 && (
        <div className="live-now-strip">
          <div className="live-now-title">Currently playing</div>
          <div className="live-now-grid">
            {liveMatches.map((m) => (
              <div key={m.id || `${m.home}-${m.away}`} className="live-now-card">
                <span className="live-pill">LIVE {m.status_detail || m.clock || ""}</span>
                <span className="live-now-team">{m.home}</span>
                <b className="live-now-score">{m.home_goals} - {m.away_goals}</b>
                <span className="live-now-team">{m.away}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {groups.map((grp, gi) => {
        const rows = sortRows(grp.rows || []);
        const total = rows.length;
        return (
          <div key={grp.name || `group-${gi}`} className="table-group-wrap">
            {multipleGroups && grp.name && <h3 className="group-title">{grp.name}</h3>}
            <table className="board-table">
              <thead>
                <tr>
                  <th>#</th><th>Team</th><th>P</th><th>W</th><th>D</th><th>L</th>
                  <th>GF</th><th>GA</th><th>GD</th><th>Pts</th><th>Form</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r: any, idx: number) => {
                  const displayRank = idx + 1;
                  const z = zoneClass(displayRank, total, slug);
                  return (
                    <tr key={`${grp.name || "g"}-${r.team}`} className={`${z} ${r.live ? "live-team-row" : ""}`}>
                      <td className="rank-cell">{displayRank}</td>
                      <td>
                        {r.team}
                        {r.live && (
                          <span className="live-pill">LIVE {r.live_minute || ""} ? {r.live_score || ""}</span>
                        )}
                        {!r.live && r.next_match && (
                          <span className="next-pill">{r.next_match}</span>
                        )}
                      </td>
                      <td>{r.played}</td>
                      <td>{r.w}</td>
                      <td>{r.d}</td>
                      <td>{r.l}</td>
                      <td>{r.gf}</td>
                      <td>{r.ga}</td>
                      <td>{r.gd}</td>
                      <td className="pts-cell">{r.pts}</td>
                      <td><span className="form-inline">{r.form || "-"}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        );
      })}
    </div>
  );
}
