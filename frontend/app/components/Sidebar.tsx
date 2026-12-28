"use client";
import { leagueName, leagueBadge, leagueCountry, TOP_5 } from "../lib/leagues";

export default function Sidebar({
  leagues, selected, onSelect,
}: { leagues: Record<string, number>; selected: string | null; onSelect: (s: string | null) => void }) {
  const total = Object.values(leagues).reduce((a, b) => a + b, 0);
  const others = Object.keys(leagues).filter((s) => !TOP_5.includes(s));
  const grouped: Record<string, string[]> = {};
  others.forEach((s) => {
    const c = leagueCountry(s);
    if (!grouped[c]) grouped[c] = [];
    grouped[c].push(s);
  });
  const countries = Object.keys(grouped).sort();

  return (
    <aside className="sidebar">
      <button className={`side-item ${selected === null ? "active" : ""}`} onClick={() => onSelect(null)}>
        <span className="side-badge">ALL</span>
        <span className="side-name">All matches</span>
        <span className="side-count">{total}</span>
      </button>

      <div className="sidebar-title">Top 5 Leagues</div>
      {TOP_5.map((slug) => (
        <button key={slug} className={`side-item ${selected === slug ? "active" : ""}`} onClick={() => onSelect(slug)}>
          <span className="side-badge">{leagueBadge(slug)}</span>
          <span className="side-name">{leagueName(slug)}</span>
          <span className="side-count">{leagues[slug] || 0}</span>
        </button>
      ))}

      {countries.length > 0 && <div className="sidebar-title">More Leagues</div>}
      {countries.map((c) => (
        <div key={c}>
          <div className="side-country">{c}</div>
          {grouped[c].sort().map((slug) => (
            <button key={slug} className={`side-item ${selected === slug ? "active" : ""}`} onClick={() => onSelect(slug)}>
              <span className="side-badge">{leagueBadge(slug)}</span>
              <span className="side-name">{leagueName(slug)}</span>
              <span className="side-count">{leagues[slug] || 0}</span>
            </button>
          ))}
        </div>
      ))}
    </aside>
  );
}
