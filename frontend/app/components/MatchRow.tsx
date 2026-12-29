"use client";
import { useState } from "react";
import MatchDetail from "./MatchDetail";
import type { SlipLeg } from "../lib/slip";

function topOutcome(m: any) {
  const opts = [
    { kind: "home", label: "1", p: m.p_home },
    { kind: "draw", label: "X", p: m.p_draw },
    { kind: "away", label: "2", p: m.p_away },
  ];
  opts.sort((a, b) => b.p - a.p);
  return opts[0];
}

function confidenceClass(p: number) {
  if (p >= 0.6) return "high";
  if (p >= 0.45) return "medium";
  return "low";
}

function timeLabel(m: any) {
  if (m.kickoff) {
    const dt = new Date(m.kickoff);
    return dt.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false });
  }
  return m.date;
}

export default function MatchRow({
  match,
  token,
  onAddLeg,
}: {
  match: any;
  token?: string | null;
  onAddLeg?: (leg: SlipLeg) => void;
}) {
  const [open, setOpen] = useState(false);
  const pick = topOutcome(match);
  const topScore = match.top_scores?.[0];
  const evPct = match.best_value?.ev_pct;

  return (
    <div className={`match-row-wrap ${open ? "open" : ""}`}>
      <button className="match-row" onClick={() => setOpen(!open)}>
        <span className="match-time">{timeLabel(match)}</span>
        <span className="match-team home">{match.home}</span>
        <span className="score-col">
          <span className="pred-score">{topScore ? topScore.score.replace("-", " : ") : "-"}</span>
          <span className="pred-label">predicted</span>
        </span>
        <span className="match-team away">{match.away}</span>
        <span className={`pick-badge ${confidenceClass(pick.p)}`}>
          {pick.label}
          <small>{Math.round(pick.p * 100)}%</small>
          {typeof evPct === "number" && evPct >= 2 ? <em className="ev-mini">+{evPct}%</em> : null}
        </span>
      </button>
      {open && <MatchDetail match={match} token={token} onAddLeg={onAddLeg} />}
    </div>
  );
}
