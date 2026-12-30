"use client";
import { useState } from "react";
import { LEAGUE_LOGO_PRIMARY, LEAGUE_LOGO_FALLBACK, leagueBadge } from "../lib/leagues";

export default function LeagueLogo({ slug, size = 20 }: { slug: string; size?: number }) {
  const [stage, setStage] = useState<0 | 1 | 2>(0);
  const primary = LEAGUE_LOGO_PRIMARY[slug];
  const fallback = LEAGUE_LOGO_FALLBACK[slug];

  const src = stage === 0 ? primary : stage === 1 ? fallback : null;

  if (!src) {
    return (
      <span className="side-badge" style={{ width: size + 8, height: size }}>
        {leagueBadge(slug)}
      </span>
    );
  }

  return (
    <img
      src={src}
      alt={slug}
      width={size}
      height={size}
      className="league-logo"
      loading="lazy"
      onError={() => setStage((s) => (s === 0 ? 1 : 2))}
    />
  );
}
