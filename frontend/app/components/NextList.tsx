"use client";
import { leagueName, leagueBadge, leagueCountry } from "../lib/leagues";

function shortDate(d: string) {
  const dt = new Date(d + "T00:00:00");
  return dt
    .toLocaleDateString("en-US", {
      weekday: "short",
      day: "2-digit",
      month: "short",
    })
    .toUpperCase();
}

function timeOf(kickoff?: string) {
  if (!kickoff) return "";
  const dt = new Date(kickoff);
  return dt.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function pickTop(m: any) {
  if (m.p_home == null) return null;
  return [
    { label: "1", p: m.p_home },
    { label: "X", p: m.p_draw },
    { label: "2", p: m.p_away },
  ].sort((a, b) => b.p - a.p)[0];
}

export default function NextList({ matches }: { matches: any[] }) {
  const byDate: Record<string, any[]> = {};
  matches.forEach((m) => {
    const d = (m.date || "").slice(0, 10);
    if (!byDate[d]) byDate[d] = [];
    byDate[d].push(m);
  });
  const dates = Object.keys(byDate).sort();

  if (matches.length === 0) {
    return <div className="empty">No upcoming fixtures.</div>;
  }

  return (
    <div className="match-list">
      {dates.map((d) => {
        const byLeague: Record<string, any[]> = {};
        byDate[d].forEach((m) => {
          if (!byLeague[m.league]) byLeague[m.league] = [];
          byLeague[m.league].push(m);
        });

        return (
          <div key={d}>
            <div className="date-header">{shortDate(d)}</div>
            {Object.entries(byLeague).map(([slug, list]) => (
              <section key={slug} className="league-section">
                <div className="league-header">
                  <span className="side-badge">{leagueBadge(slug)}</span>
                  <span className="league-name">
                    {leagueCountry(slug)} / {leagueName(slug)}
                  </span>
                  <span className="league-count">{list.length} games</span>
                </div>
                {[...list]
                  .sort((a, b) =>
                    (a.kickoff || a.date || "").localeCompare(
                      b.kickoff || b.date || ""
                    )
                  )
                  .map((m) => {
                    const pick = pickTop(m);
                    const topScore = m.top_scores?.[0];
                    return (
                      <div key={m.id} className="next-row">
                        <span className="next-time">{timeOf(m.kickoff)}</span>
                        <span className="match-team home">{m.home}</span>
                        <span className="pred-score">
                          {topScore ? topScore.score.replace("-", " : ") : "-"}
                        </span>
                        <span className="match-team away">{m.away}</span>
                        {pick ? (
                          <span className="pick-badge high">
                            {pick.label}
                            <small>{Math.round(pick.p * 100)}%</small>
                          </span>
                        ) : (
                          <span />
                        )}
                      </div>
                    );
                  })}
              </section>
            ))}
          </div>
        );
      })}
    </div>
  );
}
