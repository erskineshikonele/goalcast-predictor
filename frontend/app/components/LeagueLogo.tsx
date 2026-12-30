"use client";
import { useState } from "react";
import { leagueLogoUrl, leagueBadge } from "../lib/leagues";

export default function LeagueLogo({ slug, size = 20 }: { slug: string; size?: number }) {
  const [failed, setFailed] = useState(false);
  const url = leagueLogoUrl(slug);

  if (!url || failed) {
    return (
      <span className="side-badge" style={{ width: size + 8, height: size }}>
        {leagueBadge(slug)}
      </span>
    );
  }

  return (
    <img
      src={url}
      alt={slug}
      width={size}
      height={size}
      className="league-logo"
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  );
}
