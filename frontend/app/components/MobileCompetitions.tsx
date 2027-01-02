"use client";
import { leagueName, leagueCountry, TOP_5, PINNED } from "../lib/leagues";
import LeagueLogo from "./LeagueLogo";

export default function MobileCompetitions({
  leagues,
  liveCounts,
  allCount,
  liveTotal,
  onSelectLeague,
  onAllGames,
}: {
  leagues: Record<string, number>;
  liveCounts: Record<string, number>;
  allCount: number;
  liveTotal: number;
  onSelectLeague: (slug: string) => void;
  onAllGames: () => void;
}) {
  const topList = Array.from(new Set([...PINNED, ...TOP_5])).filter(
    (s) => (leagues[s] || 0) > 0 || PINNED.includes(s)
  );
  const others = Object.keys(leagues).filter((s) => !topList.includes(s));

  const grouped: Record<string, string[]> = {};
  others.forEach((s) => {
    const c = leagueCountry(s);
    if (!grouped[c]) grouped[c] = [];
    grouped[c].push(s);
  });
  const countries = Object.keys(grouped).sort();

  const renderRow = (slug: string) => {
    const count = leagues[slug] || 0;
    const liveN = liveCounts[slug] || 0;
    return (
      <button key={slug} className="mob-comp-row" onClick={() => onSelectLeague(slug)}>
        <span className="mob-comp-logo">
          <LeagueLogo slug={slug} size={26} />
        </span>
        <span className="mob-comp-main">
          <span className="mob-comp-name">{leagueName(slug)}</span>
          <span className="mob-comp-country">{leagueCountry(slug)}</span>
        </span>
        <span className="mob-comp-right">
          {liveN > 0 && <span className="mob-live-pill">{liveN}</span>}
          <span className="mob-comp-count">{count}</span>
        </span>
      </button>
    );
  };

  return (
    <div className="mob-comp-wrap">
      <button className="mob-comp-all" onClick={onAllGames}>
        <span className="mob-comp-all-left">
          <span className="mob-all-icon">{"\u2630"}</span>
          <span className="mob-comp-name">All games</span>
        </span>
        <span className="mob-comp-right">
          {liveTotal > 0 && <span className="mob-live-pill">{liveTotal}</span>}
          <span className="mob-comp-count">{allCount}</span>
        </span>
      </button>

      <div className="mob-comp-section">FAVOURITE COMPETITIONS</div>
      <div className="mob-comp-list">{topList.map((slug) => renderRow(slug))}</div>

      {countries.length > 0 && (
        <>
          <div className="mob-comp-section">OTHER COMPETITIONS [A-Z]</div>
          {countries.map((c) => (
            <div key={c} className="mob-country-group">
              <div className="mob-country-label">{c}</div>
              {grouped[c].sort().map((slug) => renderRow(slug))}
            </div>
          ))}
        </>
      )}
    </div>
  );
}
