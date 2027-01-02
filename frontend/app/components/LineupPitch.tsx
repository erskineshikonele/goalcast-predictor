"use client";

function lastName(name: string) {
  if (!name) return "";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return name;
  return parts[parts.length - 1];
}

function posGroup(pos?: string): "GK" | "DEF" | "MID" | "FWD" | "UNK" {
  const p = (pos || "").toUpperCase().trim();
  if (!p) return "UNK";
  if (["G", "GK", "GOALKEEPER"].includes(p) || p.includes("GOAL")) return "GK";
  if (
    ["D", "DEF", "DEFENDER", "CB", "CD", "LCB", "RCB", "LB", "RB", "LWB", "RWB", "SW"].includes(p) ||
    p.includes("BACK") || p.includes("DEF")
  ) return "DEF";
  if (
    ["M", "MID", "MIDFIELDER", "CM", "DM", "CDM", "AM", "CAM", "LM", "RM", "LCM", "RCM", "LDM", "RDM", "LAM", "RAM"].includes(p) ||
    p.includes("MID")
  ) return "MID";
  if (
    ["F", "FWD", "FORWARD", "ST", "CF", "SS", "LW", "RW", "LF", "RF", "W", "STRIKER", "FW"].includes(p) ||
    p.includes("FOR") || p.includes("STRIK") || p.includes("WING")
  ) return "FWD";
  return "UNK";
}

function sideRank(pos?: string, mirror = false): number {
  const p = (pos || "").toUpperCase();
  let r = 2;
  if (["LB", "LWB", "LCB", "LM", "LW", "LF", "LDM", "LCM", "LAM", "L"].some((x) => p === x || p.startsWith(x))) r = 1;
  else if (["RB", "RWB", "RCB", "RM", "RW", "RF", "RDM", "RCM", "RAM", "R"].some((x) => p === x || p.startsWith(x))) r = 3;
  return mirror ? 4 - r : r;
}

function midDepth(pos?: string): number {
  const p = (pos || "").toUpperCase();
  if (["DM", "CDM", "LDM", "RDM"].some((x) => p.includes(x))) return 1;
  if (["AM", "CAM", "LAM", "RAM", "LW", "RW", "W", "ATTACK"].some((x) => p.includes(x))) return 3;
  return 2;
}

function formationCounts(formation?: string | null, outfieldCount = 10): number[] {
  if (formation) {
    const parts = formation
      .split(/[^0-9]+/)
      .filter(Boolean)
      .map(Number)
      .filter((n) => n > 0);
    if (parts.length > 0) {
      let sum = parts.reduce((a, b) => a + b, 0);
      let p = parts;
      if (sum === outfieldCount + 1 && parts[0] === 1) {
        p = parts.slice(1);
        sum = p.reduce((a, b) => a + b, 0);
      }
      if (sum === outfieldCount) return p;
    }
  }
  if (outfieldCount === 10) return [4, 4, 2];
  if (outfieldCount === 9) return [4, 3, 2];
  return [outfieldCount];
}

type Side = {
  teamName?: string;
  formation?: string | null;
  starters?: any[];
  substitutes?: any[];
};

function buildLines(side: Side | null | undefined, mirror: boolean) {
  if (!side || !side.starters || side.starters.length === 0) return null;
  const starters = [...side.starters];

  // 1) Find GK by position or formationPlace === 1
  let gk = starters.find((p) => posGroup(p.position) === "GK");
  if (!gk) gk = starters.find((p) => String(p.formationPlace) === "1");
  if (!gk) gk = starters[0];

  const outfield = starters.filter((p) => p !== gk).slice(0, 10);

  // 2) Split outfield by position group
  const defs = outfield.filter((p) => posGroup(p.position) === "DEF");
  const fwds = outfield.filter((p) => posGroup(p.position) === "FWD");
  const mids = outfield.filter((p) => posGroup(p.position) === "MID");
  const unknowns = outfield.filter((p) => posGroup(p.position) === "UNK");

  // 3) If position data is poor, fall back to formationPlace order
  if (defs.length === 0 && mids.length === 0 && fwds.length === 0) {
    const sorted = [...outfield].sort((a, b) => Number(a.formationPlace || 99) - Number(b.formationPlace || 99));
    const counts = formationCounts(side.formation, sorted.length);
    let idx = 0;
    const lines: any[][] = [];
    for (const c of counts) {
      lines.push(sorted.slice(idx, idx + c));
      idx += c;
    }
    if (idx < sorted.length) lines[lines.length - 1].push(...sorted.slice(idx));
    lines.forEach((l) => l.sort((a, b) => sideRank(a.position, mirror) - sideRank(b.position, mirror)));
    return { gk, lines };
  }

  // 4) Distribute any unknown players into the most sensible outfield line
  const unknownForMid = unknowns.slice();
  if (fwds.length === 0 && mids.length > 0) {
    fwds.push(unknownForMid.pop());
  } else if (mids.length === 0 && defs.length > 0) {
    mids.push(unknownForMid.pop());
  }
  while (unknownForMid.length > 0) {
    if (defs.length < 4) defs.push(unknownForMid.pop());
    else if (fwds.length < 3) fwds.push(unknownForMid.pop());
    else mids.push(unknownForMid.pop());
  }

  // 5) Sort each line left-to-right (mirrored for away team)
  defs.sort((a, b) => sideRank(a.position, mirror) - sideRank(b.position, mirror));
  fwds.sort((a, b) => sideRank(a.position, mirror) - sideRank(b.position, mirror));

  const midLines: any[][] = [];
  if (mids.length > 0) {
    const buckets: Record<number, any[]> = {};
    mids.forEach((p) => {
      const d = midDepth(p.position);
      if (!buckets[d]) buckets[d] = [];
      buckets[d].push(p);
    });
    Object.keys(buckets)
      .map(Number)
      .sort((a, b) => b - a) // attacking mid at top, defensive mid near defence
      .forEach((d) => {
        const bucket = buckets[d];
        bucket.sort((a, b) => sideRank(a.position, mirror) - sideRank(b.position, mirror));
        midLines.push(bucket);
      });
  }

  // 6) Order from attack ? defence (GK is separate, bottom)
  const lines: any[][] = [];
  if (fwds.length > 0) lines.push(fwds);
  midLines.forEach((m) => lines.push(m));
  if (defs.length > 0) lines.push(defs);

  return { gk, lines };
}

export default function LineupPitch({ home, away }: { home?: any; away?: any }) {
  const h = buildLines(home, false);
  const a = buildLines(away, true);
  if (!h || !a) {
    return <div className="lineups-empty">Lineups are not available for both teams yet.</div>;
  }

  const xHome = (li: number, total: number) => {
    if (total <= 1) return 28;
    return 18 + (42 - 18) * (li / (total - 1));
  };
  const xAway = (li: number, total: number) => {
    if (total <= 1) return 72;
    return 82 - (82 - 58) * (li / (total - 1));
  };
  const yFor = (i: number, count: number) => {
    if (count <= 1) return 50;
    return 15 + (85 - 15) * (i / (count - 1));
  };

  const renderPlayer = (p: any, x: number, y: number, key: string) => (
    <div
      className={`fs-player ${p.placeholder ? "placeholder" : ""}`}
      style={{ left: `${x}%`, top: `${y}%` }}
      key={key}
    >
      <div className="fs-shirt">{p.jersey || ""}</div>
      <div className="fs-name" title={p.name}>{lastName(p.shortName || p.name || "")}</div>
    </div>
  );

  const renderSubs = (side: Side | null | undefined, title: string) => {
    const subs = side?.substitutes || [];
    return (
      <div className="fs-sub-col">
        <div className="fs-sub-title">{title} substitutes ({subs.length})</div>
        <div className="fs-sub-list">
          {subs.map((p: any, i: number) => (
            <div className="fs-sub-item" key={p.id || `${p.name}-${i}`}>
              <span className="fs-sub-shirt">{p.jersey || "-"}</span>
              <span className="fs-sub-name">{p.name}</span>
              <span className="fs-sub-pos">{p.position || ""}</span>
              {p.subbedIn && <span className="fs-sub-in">IN</span>}
              {p.subbedOut && <span className="fs-sub-out">OUT</span>}
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="fs-lineup-wrap">
      <div className="fs-pitch-head">
        <div className="fs-team-head">
          <span className="fs-team-name">{home?.teamName}</span>
          {home?.source === "last_match" && <span className="fs-source-badge">PROJECTED</span>}
          {home?.source === "placeholder" && <span className="fs-source-badge tbd">TBD</span>}
          {home?.formation && <span className="fs-formation">{home.formation}</span>}
        </div>
        <div className="fs-team-head away">
          {away?.formation && <span className="fs-formation">{away.formation}</span>}
          {away?.source === "last_match" && <span className="fs-source-badge">PROJECTED</span>}
          {away?.source === "placeholder" && <span className="fs-source-badge tbd">TBD</span>}
          <span className="fs-team-name">{away?.teamName}</span>
        </div>
      </div>

      <div className="fs-pitch-scroll">
        <div className="fs-pitch">
          <div className="fs-halfway" />
          <div className="fs-center-circle" />
          <div className="fs-center-spot" />
          <div className="fs-penalty-box left" />
          <div className="fs-penalty-box right" />
          <div className="fs-six-box left" />
          <div className="fs-six-box right" />
          <div className="fs-goal-box left" />
          <div className="fs-goal-box right" />

          {renderPlayer(h.gk, 6, 50, "h-gk")}
          {h.lines.map((line, li) =>
            line.map((p, pi) => renderPlayer(p, xHome(li, h.lines.length), yFor(pi, line.length), `h-${li}-${pi}`))
          )}

          {renderPlayer(a.gk, 94, 50, "a-gk")}
          {a.lines.map((line, li) =>
            line.map((p, pi) => renderPlayer(p, xAway(li, a.lines.length), yFor(pi, line.length), `a-${li}-${pi}`))
          )}
        </div>
      </div>

      <div className="fs-subs-grid">
        {renderSubs(home, home?.teamName || "Home")}
        {renderSubs(away, away?.teamName || "Away")}
      </div>
    </div>
  );
}
