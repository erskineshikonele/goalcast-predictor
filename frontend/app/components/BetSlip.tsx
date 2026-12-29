"use client";
import { combinedSlip, type SlipLeg } from "../lib/slip";

export default function BetSlip({
  legs,
  onRemove,
  onClear,
  onSubmit,
  submitting,
  message,
}: {
  legs: SlipLeg[];
  onRemove: (id: string) => void;
  onClear: () => void;
  onSubmit: () => void;
  submitting: boolean;
  message: string;
}) {
  if (legs.length === 0) return null;
  const combo = combinedSlip(legs);

  return (
    <div className="slip-box">
      <div className="slip-head">
        <span>Bet Slip ({legs.length})</span>
        <button className="slip-clear" onClick={onClear}>Clear</button>
      </div>
      <div className="slip-legs">
        {legs.map((l) => (
          <div key={l.id} className="slip-leg">
            <div className="slip-leg-main">
              <div className="slip-leg-title">{l.home} vs {l.away}</div>
              <div className="slip-leg-sub">
                {l.label} <span className="slip-odd">{l.marketOdd.toFixed(2)}</span>
                {l.evPct >= 2 ? <span className="ev-badge">+{l.evPct}% EV</span> : null}
              </div>
            </div>
            <button className="slip-remove" onClick={() => onRemove(l.id)}>x</button>
          </div>
        ))}
      </div>
      <div className="slip-totals">
        <div>
          <span>Combined prob</span>
          <b>{(combo.prob * 100).toFixed(1)}%</b>
        </div>
        <div>
          <span>Fair odd</span>
          <b>{combo.fairOdd.toFixed(2)}</b>
        </div>
        <div>
          <span>Market odd</span>
          <b>{combo.marketOdd.toFixed(2)}</b>
        </div>
        <div>
          <span>Acca EV</span>
          <b className={combo.evPct >= 0 ? "pos" : "neg"}>{combo.evPct >= 0 ? "+" : ""}{combo.evPct}%</b>
        </div>
      </div>
      <button className="btn-primary slip-submit" disabled={submitting} onClick={onSubmit}>
        {submitting ? "Submitting..." : "Submit Picks to Leaderboard"}
      </button>
      {message && <div className="slip-msg">{message}</div>}
    </div>
  );
}
