"use client";
import { useEffect, useMemo, useState } from "react";
import { leagueName } from "../lib/leagues";

const API = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8765";

function buildFallbackTable(fixtures: any[]) {
  const stats: Record<string, any> = {};
  const ensure = (team: string) => {
    if (!stats[team]) {
      stats[team] = {
        team,
        played: 0,
        w: 0,
        d: 0,
        l: 0,
        gf: 0,
        ga: 0,
        form: [] as string[],
        live: false,
        live_score: null as string | null,
        live_minute: null as string | null,
        next_match: null as string | null,
      };
    }
  };

  fixtures.forEach((f) => {
    if (f.home) ensure(f.home);
    if (f.away) ensure(f.away);
    if (f.status === "scheduled" && stats[f.home]) {
      if (!stats[f.home].next_match && f.away) {
        stats[f.home].next_match = `vs ${f.away} (${f.date || ""})`;
      }
      if (!stats[f.away].next_match && f.home) {
        stats[f.away].next_match = `vs ${f.home} (${f.date || ""})`;
      }
    }
    const isLive = f.status === "in" || !!f.live_win_prob;
    if (isLive) {
      const hg = Number(f.home_goals ?? 0);
      const ag = Number(f.away_goals ?? 0);
      const clock = f.status_detail || f.clock || "LIVE";
      [
        [f.home, hg, ag],
        [f.away, ag, hg],
      ].forEach(([team, gf, ga]: any) => {
        if (!team) return;
        ensure(team);
        const s = stats[team];
        s.live = true;
        s.live_score = `${hg}-${ag}`;
        s.live_minute = clock;
        s.played += 1;
        s.gf += gf;
        s.ga += ga;
        if (gf > ga) { s.w += 1; s.form.push("W"); }
        else if (gf === ga) { s.d += 1; s.form.push("D"); }
        else { s.l += 1; s.form.push("L"); }
      });
    } else if (f.home_goals != null && f.away_goals != null) {
      const hg = Number(f.home_goals);
      const ag = Number(f.away_goals);
      [
        [f.home, hg, ag],
        [f.away, ag, hg],
      ].forEach(([team, gf, ga]: any) => {
        if (!team) return;
        ensure(team);
        const s = stats[team];
        s.played += 1;
        s.gf += gf;
        s.ga += ga;
        if (gf > ga) { s.w += 1; s.form.push("W"); }
        else if (gf === ga) { s.d += 1; s.form.push("D"); }
        else { s.l += 1; s.form.push("L"); }
      });
    }
  });

  const table = Object.values(stats).map((s: any) => ({
    ...s,
    gd: s.gf - s.ga,
    pts: s.w * 3 + s.d,
    form: s.form.slice(-5).join(""),
  }));
  table.sort((a: any, b: any) => b.pts - a.pts || b.gd - a.gd || b.gf - a.gf || a.team.localeCompare(b.team));
  table.forEach((r: any, i: number) => { r.rank = i + 1; });
  return [{ name: null, rows: table }];
}

export default function LeagueTable({
  slug,
  fallbackFixtures = [],
}: {
  slug: string;
  fallbackFixtures?: any[];
}) {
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

  const fallbackGroups = useMemo(() => {
    if (!data || (data.table || []).length > 0) return [];
    const relevant = fallbackFixtures.filter((f) => !f.league || f.league === slug);
    return buildFallbackTable(relevant);
  }, [data, fallbackFixtures, slug]);

  const groups: { name: string | null; rows: any[] }[] =
    (data?.groups && data.groups.length > 0 ? data.groups : fallbackGroups) || [];
  const liveMatches: any[] = data?.live_matches || [];

  if (loading && groups.length === 0) {
    return <div className="empty">Loading table...</div>;
  }

  if (groups.length === 0 || groups.every((g) => g.rows.length === 0)) {
    return (
      <div className="empty">
        No teams or fixtures found for {leagueName(slug)} yet.
      </div>
    );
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

      {groups.map((grp, gi) => (
        <div key={grp.name || `group-${gi}`} className="table-group-wrap">
          {multipleGroups && grp.name && (
            <h3 className="group-title">{grp.name}</h3>
          )}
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
              {grp.rows.map((r: any) => (
                <tr key={`${grp.name || "g"}-${r.team}`} className={r.live ? "live-team-row" : ""}>
                  <td>{r.rank}</td>
                  <td>
                    {r.team}
                    {r.live && (
                      <span className="live-pill">
                        LIVE {r.live_minute || ""} ? {r.live_score || ""}
                      </span>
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
                  <td>
                    <span className="form-inline">{r.form || "-"}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}
