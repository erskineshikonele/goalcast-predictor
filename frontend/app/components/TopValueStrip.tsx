"use client";
import type { SlipLeg } from "../lib/slip";
import { leagueName } from "../lib/leagues";

export default function TopValueStrip({
  predictions,
  onAddLeg,
}: {
  predictions: any[];
  onAddLeg: (leg: SlipLeg) => void;
}) {
  const top = [...predictions]
    .filter((p) => p.best_value && (p.best_value.ev_pct || 0) >= 2)
    .sort((a, b) => (b.best_value?.ev_pct || 0) - (a.best_value?.ev_pct || 0))
    .slice(0, 3);

  if (top.length === 0) return null;

  return (
    <div className="top-value-strip">
      <div className="value-title">Top Value Picks (+EV)</div>
      <div className="top-value-grid">
        {top.map((p) => {
          const bv = p.best_value;
          const key = bv.market;
          const leg: SlipLeg = {
            id: `${p.id}-tv-${key}`,
            matchId: p.id,
            league: p.league,
            home: p.home,
            away: p.away,
            market: key,
            selection: bv.label,
            label: `${p.home} vs ${p.away} - ${bv.label}`,
            prob: bv.prob,
            fairOdd: bv.fair_odd,
            marketOdd: bv.market_odd,
            evPct: bv.ev_pct,
          };
          return (
            <div key={p.id} className="top-value-card">
              <div className="tv-league">{leagueName(p.league)}</div>
              <div className="tv-match">{p.home} vs {p.away}</div>
              <div className="tv-row">
                <span className="ev-badge">+{bv.ev_pct}% EV</span>
                <b>{bv.label}</b>
                <span>Mkt {bv.market_odd} / Fair {bv.fair_odd}</span>
              </div>
              <button className="mini-add" onClick={() => onAddLeg(leg)}>+ Slip</button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
