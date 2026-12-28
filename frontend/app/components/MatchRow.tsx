"use client";
import { useState } from "react";
import MatchDetail from "./MatchDetail";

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
  const dt = new Date(m.date + "T00:00:00");
  return dt.toLocaleDateString("en-US", { day: "2-digit", month: "short" });
}

export default function MatchRow({ match }: { match: any }) {
  const [open, setOpen] = useState(false);
  const pick = topOutcome(match);
  const topScore = match.top_scores?.[0];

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
        </span>
      </button>
      {open && <MatchDetail match={match} />}
    </div>
  );
}


