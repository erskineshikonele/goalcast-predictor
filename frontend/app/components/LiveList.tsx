"use client";
import { leagueName, leagueBadge, leagueCountry } from "../lib/leagues";

function pickTop(m: any) {
  if (m.p_home == null) return null;
  return [
    { label: "1", p: m.p_home },
    { label: "X", p: m.p_draw },
    { label: "2", p: m.p_away },
  ].sort((a, b) => b.p - a.p)[0];
}

export default function LiveList({ matches }: { matches: any[] }) {
  const byLeague: Record<string, any[]> = {};
  matches.forEach((m) => {
    if (!byLeague[m.league]) byLeague[m.league] = [];
    byLeague[m.league].push(m);
  });

  if (matches.length === 0) {
    return <div className="empty">No live matches right now.</div>;
  }

  return (
    <div className="match-list">
      {Object.entries(byLeague).map(([slug, list]) => (
        <section key={slug} className="league-section">
          <div className="league-header">
            <span className="side-badge">{leagueBadge(slug)}</span>
            <span className="league-name">{leagueCountry(slug)} / {leagueName(slug)}</span>
            <span className="league-count">{list.length} live</span>
          </div>
          {list.map((m) => {
            const pick = pickTop(m);
            const clock = m.status_detail || m.clock || "LIVE";
            const lwp = m.live_win_prob;
            return (
              <div key={m.id} className="live-row-live">
                <div className="live-row">
                  <span className="live-clock">{clock}</span>
                  <span className="match-team home">{m.home}</span>
                  <span className="live-score">{m.home_goals} : {m.away_goals}</span>
                  <span className="match-team away">{m.away}</span>
                  {pick ? (
                    <span className="pick-badge high">
                      {pick.label}<small>{Math.round(pick.p * 100)}%</small>
                    </span>
                  ) : <span />}
                </div>
                {lwp && (
                  <div className="live-prob-bar">
                    <div className="lp-seg home" style={{ width: `${lwp.home * 100}%` }}>
                      H {Math.round(lwp.home * 100)}%
                    </div>
                    <div className="lp-seg draw" style={{ width: `${lwp.draw * 100}%` }}>
                      D {Math.round(lwp.draw * 100)}%
                    </div>
                    <div className="lp-seg away" style={{ width: `${lwp.away * 100}%` }}>
                      A {Math.round(lwp.away * 100)}%
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}
