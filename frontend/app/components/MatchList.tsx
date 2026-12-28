"use client";
import MatchRow from "./MatchRow";
import { leagueName, leagueBadge, leagueCountry } from "../lib/leagues";

export default function MatchList({ predictions }: { predictions: any[] }) {
  const byLeague: Record<string, any[]> = {};
  predictions.forEach((p) => {
    if (!byLeague[p.league]) byLeague[p.league] = [];
    byLeague[p.league].push(p);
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
            <span className="league-count">{matches.length} games</span>
          </div>
          {[...matches]
            .sort(
              (a, b) =>
                (a.date || "").localeCompare(b.date || "") ||
                a.id.localeCompare(b.id)
            )
            .map((m) => (
              <MatchRow key={m.id} match={m} />
            ))}
        </section>
      ))}
    </div>
  );
}
