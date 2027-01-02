"use client";
import { useEffect, useMemo, useState } from "react";
import { leagueName } from "../lib/leagues";
import LeagueLogo from "./LeagueLogo";

const API = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8765";

type ZoneDef = {
  className: string;
  label: string;
  color: string;
  from: number;
  to: number;
};

function zoneDefs(slug: string, total: number): ZoneDef[] {
  if (slug === "rsa.1") {
    return [
      { className: "zone-caf-cl", label: "CAF Champions League", color: "#3b9dff", from: 1, to: 2 },
      { className: "zone-caf-cc", label: "CAF Confederation Cup", color: "#5ad1ff", from: 3, to: 3 },
      { className: "zone-releg-playoff", label: "Relegation Playoff", color: "#ffb020", from: total - 1, to: total - 1 },
      { className: "zone-releg", label: "Relegated", color: "#ff0046", from: total, to: total },
    ].filter((z) => z.from <= total && z.to >= 1);
  }

  if (slug.startsWith("uefa.")) {
    if (total >= 20) {
      return [
        { className: "zone-uefa", label: "Round of 16", color: "#3b9dff", from: 1, to: 8 },
        { className: "zone-uel", label: "Knockout Playoffs", color: "#5ad1ff", from: 9, to: 24 },
        { className: "zone-releg", label: "Eliminated", color: "#ff0046", from: 25, to: total },
      ];
    }
    return [];
  }

  const isSecond = slug.endsWith(".2");
  if (isSecond) {
    return [
      { className: "zone-promotion", label: "Promotion", color: "#14dc4b", from: 1, to: 2 },
      { className: "zone-playoff", label: "Promotion Playoffs", color: "#5ad1ff", from: 3, to: 6 },
      { className: "zone-releg", label: "Relegation", color: "#ff0046", from: total - 2, to: total },
    ];
  }

  return [
    { className: "zone-uefa", label: "UEFA Champions League", color: "#3b9dff", from: 1, to: 4 },
    { className: "zone-uel", label: "UEFA Europa League", color: "#5ad1ff", from: 5, to: 5 },
    { className: "zone-uecl", label: "UEFA Conference League", color: "#2dd4bf", from: 6, to: 6 },
    { className: "zone-releg", label: "Relegation", color: "#ff0046", from: total - 2, to: total },
  ];
}

function zoneFor(slug: string, rank: number, total: number): ZoneDef | null {
  return zoneDefs(slug, total).find((z) => rank >= z.from && rank <= z.to) || null;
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

function buildFallbackTable(fixtures: any[]) {
  const stats: Record<string, any> = {};
  const ensure = (team: string) => {
    if (!stats[team]) {
      stats[team] = {
        team,
        logo: null,
        played: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0,
        form: [] as string[],
        live: false, live_score: null, live_minute: null, next_match: null,
      };
    }
  };

  fixtures.forEach((f) => {
    if (f.home) ensure(f.home);
    if (f.away) ensure(f.away);
    if (f.status === "scheduled" && stats[f.home]) {
      if (!stats[f.home].next_match && f.away) stats[f.home].next_match = `vs ${f.away} (${f.date || ""})`;
      if (!stats[f.away].next_match && f.home) stats[f.away].next_match = `vs ${f.home} (${f.date || ""})`;
    }
    const isLive = f.status === "in" || !!f.live_win_prob;
    if (isLive) {
      const hg = Number(f.home_goals ?? 0);
      const ag = Number(f.away_goals ?? 0);
      const clock = f.status_detail || f.clock || "LIVE";
      [[f.home, hg, ag], [f.away, ag, hg]].forEach(([team, gf, ga]: any) => {
        if (!team) return;
        ensure(team);
        const s = stats[team];
        s.live = true; s.live_score = `${hg}-${ag}`; s.live_minute = clock;
        s.played += 1; s.gf += gf; s.ga += ga;
        if (gf > ga) { s.w += 1; s.form.push("W"); }
        else if (gf === ga) { s.d += 1; s.form.push("D"); }
        else { s.l += 1; s.form.push("L"); }
      });
    } else if (f.home_goals != null && f.away_goals != null) {
      const hg = Number(f.home_goals);
      const ag = Number(f.away_goals);
      [[f.home, hg, ag], [f.away, ag, hg]].forEach(([team, gf, ga]: any) => {
        if (!team) return;
        ensure(team);
        const s = stats[team];
        s.played += 1; s.gf += gf; s.ga += ga;
        if (gf > ga) { s.w += 1; s.form.push("W"); }
        else if (gf === ga) { s.d += 1; s.form.push("D"); }
        else { s.l += 1; s.form.push("L"); }
      });
    }
  });

  const table = Object.values(stats).map((s: any) => ({
    ...s, gd: s.gf - s.ga, pts: s.w * 3 + s.d, form: s.form.slice(-5).join(""),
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

  if (groups.length === 0 || groups.every((g) => (g.rows || []).length === 0)) {
    return (
      <div className="empty">
        No teams or fixtures found for {leagueName(slug)} yet.
      </div>
    );
  }

  const multipleGroups = groups.length > 1;
  const firstTotal = groups[0]?.rows?.length || 0;
  const legendDefs = zoneDefs(slug, firstTotal);

  return (
    <div
      className="board-wrap league-board"
      onTouchStart={(e) => e.stopPropagation()}
      onTouchEnd={(e) => e.stopPropagation()}
    >
      <div className="board-head">
        <div>
          <h2 className="board-title">
            <LeagueLogo slug={slug} size={28} />
            <span>{leagueName(slug)} Table</span>
          </h2>
          <p className="board-sub">
            Live playing teams, completed matches & upcoming fixtures
            {data?.live_count ? ` - ${data.live_count} playing now` : ""}
          </p>
        </div>
      </div>

      {legendDefs.length > 0 && (
        <div className="zone-legend">
          {legendDefs.map((z) => (
            <span key={z.className}>
              <i className="dot" style={{ background: z.color }} /> {z.label}
            </span>
          ))}
        </div>
      )}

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
            <table className="board-table league-table">
              <thead>
                <tr>
                  <th className="col-rank">#</th>
                  <th className="col-team">Team</th>
                  <th className="col-p">P</th>
                  <th className="col-w">W</th>
                  <th className="col-d">D</th>
                  <th className="col-l">L</th>
                  <th className="col-gf">GF</th>
                  <th className="col-ga">GA</th>
                  <th className="col-gd">GD</th>
                  <th className="col-pts">Pts</th>
                  <th className="col-form">Form</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r: any, idx: number) => {
                  const displayRank = idx + 1;
                  const z = zoneFor(slug, displayRank, total);
                  return (
                    <tr key={`${grp.name || "g"}-${r.team}`} className={`${z ? z.className : ""} ${r.live ? "live-team-row" : ""}`}>
                      <td className="rank-cell col-rank">{displayRank}</td>
                      <td className="col-team">
                        <span className="team-cell">
                          {r.logo ? (
                            <img
                              src={r.logo}
                              alt=""
                              className="team-logo"
                              loading="lazy"
                              onError={(e) => {
                                (e.currentTarget as HTMLImageElement).style.display = "none";
                              }}
                            />
                          ) : null}
                          <span className="team-name-text">{r.team}</span>
                          {r.live && (
                            <span className="live-pill">LIVE {r.live_minute || ""} - {r.live_score || ""}</span>
                          )}
                          {!r.live && r.next_match && (
                            <span className="next-pill">{r.next_match}</span>
                          )}
                        </span>
                      </td>
                      <td className="col-p">{r.played}</td>
                      <td className="col-w">{r.w}</td>
                      <td className="col-d">{r.d}</td>
                      <td className="col-l">{r.l}</td>
                      <td className="col-gf">{r.gf}</td>
                      <td className="col-ga">{r.ga}</td>
                      <td className="col-gd">{r.gd}</td>
                      <td className="pts-cell col-pts">{r.pts}</td>
                      <td className="col-form">
                        <span className="form-inline">{r.form || "-"}</span>
                      </td>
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
