"use client";
import { leagueName, leagueBadge, leagueCountry } from "../lib/leagues";

function shortDate(d: string) {
  const dt = new Date(d + "T00:00:00");
  return dt.toLocaleDateString("en-US", { day: "2-digit", month: "short" });
}

export default function ResultsList({ results }: { results: any[] }) {
  const byLeague: Record<string, any[]> = {};
  results.forEach((r) => {
    if (!byLeague[r.league]) byLeague[r.league] = [];
    byLeague[r.league].push(r);
  });

  return (
    <div className="match-list">
      {Object.entries(byLeague).map(([slug, matches]) => (
        <section key={slug} className="league-section">
          <div className="league-header">
            <span className="side-badge">{leagueBadge(slug)}</span>
            <span className="league-name">
              {leagueCountry(slug)} / {leagueName(slug)}
            </span>
            <span className="league-count">{matches.length} results</span>
          </div>
          {[...matches]
            .sort((a, b) => (b.date || "").localeCompare(a.date || ""))
            .map((m) => (
              <div key={m.id} className="result-row">
                <span className="match-time">{shortDate(m.date)}</span>
                <span className="match-team home">{m.home}</span>
                <span className="result-score">
                  {m.home_goals} : {m.away_goals}
                </span>
                <span className="match-team away">{m.away}</span>
                <span className="result-badge">FT</span>
              </div>
            ))}
        </section>
      ))}
    </div>
  );
}
