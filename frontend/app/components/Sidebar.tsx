"use client";
import { leagueName, leagueCountry, TOP_5, PINNED } from "../lib/leagues";
import LeagueLogo from "./LeagueLogo";

export default function Sidebar({
  leagues,
  selected,
  onSelect,
  favoriteLeagues = [],
  favoriteTeams = [],
  onToggleFavoriteLeague,
  onToggleFavoriteTeam,
}: {
  leagues: Record<string, number>;
  selected: string | null;
  onSelect: (s: string | null) => void;
  favoriteLeagues?: string[];
  favoriteTeams?: string[];
  onToggleFavoriteLeague?: (slug: string) => void;
  onToggleFavoriteTeam?: (team: string) => void;
}) {
  const total = Object.values(leagues).reduce((a, b) => a + b, 0);
  const others = Object.keys(leagues).filter(
    (s) => !TOP_5.includes(s) && !PINNED.includes(s) && !favoriteLeagues.includes(s)
  );
  const grouped: Record<string, string[]> = {};
  others.forEach((s) => {
    const c = leagueCountry(s);
    if (!grouped[c]) grouped[c] = [];
    grouped[c].push(s);
  });
  const countries = Object.keys(grouped).sort();

  return (
    <aside className="sidebar">
      {favoriteTeams.length > 0 && (
        <>
          <div className="sidebar-title">My Teams</div>
          {favoriteTeams.map((t) => (
            <div key={t} className="side-item fav-static">
              <span className="side-badge">{"\u2605"}</span>
              <span className="side-name">{t}</span>
              {onToggleFavoriteTeam && (
                <button className="star-btn" onClick={() => onToggleFavoriteTeam(t)}>x</button>
              )}
            </div>
          ))}
        </>
      )}

      <button className={`side-item ${selected === null ? "active" : ""}`} onClick={() => onSelect(null)}>
        <span className="side-badge">ALL</span>
        <span className="side-name">All matches</span>
        <span className="side-count">{total}</span>
      </button>

      {PINNED.length > 0 && <div className="sidebar-title">Featured</div>}
      {PINNED.map((slug) => (
        <button key={slug} className={`side-item ${selected === slug ? "active" : ""}`} onClick={() => onSelect(slug)}>
          <LeagueLogo slug={slug} />
          <span className="side-name">{leagueName(slug)}</span>
          <span className="side-count">{leagues[slug] || 0}</span>
          {onToggleFavoriteLeague && (
            <span
              className={`star-btn ${favoriteLeagues.includes(slug) ? "on" : ""}`}
              onClick={(e) => { e.stopPropagation(); onToggleFavoriteLeague(slug); }}
            >
              {"\u2605"}
            </span>
          )}
        </button>
      ))}

      <div className="sidebar-title">Top 5 Leagues</div>
      {TOP_5.map((slug) => (
        <button key={slug} className={`side-item ${selected === slug ? "active" : ""}`} onClick={() => onSelect(slug)}>
          <LeagueLogo slug={slug} />
          <span className="side-name">{leagueName(slug)}</span>
          <span className="side-count">{leagues[slug] || 0}</span>
          {onToggleFavoriteLeague && (
            <span
              className={`star-btn ${favoriteLeagues.includes(slug) ? "on" : ""}`}
              onClick={(e) => { e.stopPropagation(); onToggleFavoriteLeague(slug); }}
            >
              {"\u2605"}
            </span>
          )}
        </button>
      ))}

      {favoriteLeagues.filter((s) => !TOP_5.includes(s) && !PINNED.includes(s)).length > 0 && (
        <>
          <div className="sidebar-title">Pinned Leagues</div>
          {favoriteLeagues.filter((s) => !TOP_5.includes(s) && !PINNED.includes(s)).map((slug) => (
            <button key={slug} className={`side-item ${selected === slug ? "active" : ""}`} onClick={() => onSelect(slug)}>
              <LeagueLogo slug={slug} />
              <span className="side-name">{leagueName(slug)}</span>
              <span className="side-count">{leagues[slug] || 0}</span>
            </button>
          ))}
        </>
      )}

      {countries.length > 0 && <div className="sidebar-title">More Leagues</div>}
      {countries.map((c) => (
        <div key={c}>
          <div className="side-country">{c}</div>
          {grouped[c].sort().map((slug) => (
            <button key={slug} className={`side-item ${selected === slug ? "active" : ""}`} onClick={() => onSelect(slug)}>
              <LeagueLogo slug={slug} />
              <span className="side-name">{leagueName(slug)}</span>
              <span className="side-count">{leagues[slug] || 0}</span>
            </button>
          ))}
        </div>
      ))}
    </aside>
  );
}
