"use client";

function lastName(name: string) {
  if (!name) return "";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return name;
  return parts[parts.length - 1];
}

function parseFormation(formation: string | undefined | null, outfieldCount: number): number[] {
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
  if (outfieldCount === 11) return [4, 4, 3];
  return [outfieldCount];
}

function normPos(p: any): string {
  return String(p?.position || "").toUpperCase().trim();
}

function posGroup(p: any): "GK" | "DEF" | "MID" | "FWD" | "UNK" {
  const pos = normPos(p);
  if (!pos) return "UNK";
  if (["G", "GK", "GOALKEEPER"].includes(pos) || pos.includes("GOAL")) return "GK";
  if (
    ["D", "DEF", "DEFENDER", "CB", "CD", "LCB", "RCB", "LB", "RB", "LWB", "RWB", "SW"].includes(pos) ||
    pos.includes("BACK") || pos.includes("DEF")
  ) return "DEF";
  if (
    ["M", "MID", "MIDFIELDER", "CM", "DM", "CDM", "AM", "CAM", "LM", "RM", "LCM", "RCM", "LDM", "RDM", "LAM", "RAM"].includes(pos) ||
    pos.includes("MID")
  ) return "MID";
  if (
    ["F", "FWD", "FORWARD", "ST", "CF", "SS", "LW", "RW", "LF", "RF", "W", "STRIKER", "FW"].includes(pos) ||
    pos.includes("FOR") || pos.includes("STRIK") || pos.includes("WING")
  ) return "FWD";
  return "UNK";
}

function sideRank(p: any, mirror: boolean): number {
  const pos = normPos(p);
  let r = 2; // center
  if (["LB", "LWB", "LCB", "LM", "LW", "LF", "LDM", "LCM", "LAM", "L"].some((x) => pos === x || pos.startsWith(x))) r = 1;
  else if (["RB", "RWB", "RCB", "RM", "RW", "RF", "RDM", "RCM", "RAM", "R"].some((x) => pos === x || pos.startsWith(x))) r = 3;
  return mirror ? 4 - r : r;
}

function midDepth(p: any): number {
  const pos = normPos(p);
  if (["DM", "CDM", "LDM", "RDM"].some((x) => pos.includes(x))) return 1;
  if (["AM", "CAM", "LAM", "RAM", "LW", "RW", "W", "ATTACK"].some((x) => pos.includes(x))) return 3;
  return 2;
}

function formationPlaceNum(p: any): number {
  const n = Number(p?.formationPlace);
  return Number.isFinite(n) && n > 0 ? n : 99;
}

type Side = {
  teamName?: string;
  formation?: string | null;
  starters?: any[];
  substitutes?: any[];
};

function buildTeamLines(side: Side | null | undefined, mirror: boolean) {
  if (!side || !side.starters || side.starters.length === 0) return null;
  const starters = [...side.starters];

  let gk = starters.find((p) => posGroup(p) === "GK") || starters.find((p) => formationPlaceNum(p) === 1);
  if (!gk) {
    const sorted = [...starters].sort((a, b) => formationPlaceNum(a) - formationPlaceNum(b));
    gk = sorted[0];
  }
  let outfield = starters.filter((p) => p !== gk);
  if (outfield.length > 10) outfield = outfield.slice(0, 10);

  const linesCounts = parseFormation(side.formation, outfield.length);
  let counts = [...linesCounts];
  const sumCounts = counts.reduce((a, b) => a + b, 0);
  if (sumCounts !== outfield.length) counts = [outfield.length];

  const defs = outfield.filter((p) => posGroup(p) === "DEF");
  const pureFwds = outfield.filter((p) => {
    const pos = normPos(p);
    return ["F", "FWD", "FORWARD", "ST", "CF", "SS", "STRIKER", "FW"].includes(pos) || pos.includes("STRIK");
  });
  const wings = outfield.filter((p) => {
    const g = posGroup(p);
    if (g === "DEF" || g === "GK") return false;
    const pos = normPos(p);
    return pos === "LW" || pos === "RW" || pos === "LF" || pos === "RF" || pos === "W" || pos.includes("WING");
  });
  const ams = outfield.filter((p) => {
    const pos = normPos(p);
    return ["AM", "CAM", "LAM", "RAM"].some((x) => pos.includes(x));
  });

  const used = new Set<any>();
  const take = (pool: any[], count: number) => {
    const available = pool.filter((p) => !used.has(p));
    available.sort((a, b) => formationPlaceNum(a) - formationPlaceNum(b) || sideRank(a, mirror) - sideRank(b, mirror));
    const picked = available.slice(0, count);
    picked.forEach((p) => used.add(p));
    return picked;
  };

  const defCount = counts[0];
  const fwdCount = counts.length > 1 ? counts[counts.length - 1] : 0;
  const midCounts = counts.length > 2 ? counts.slice(1, -1) : (counts.length === 2 ? [counts[1]] : []);

  // DEF line
  let defLine = take(defs, defCount);
  if (defLine.length < defCount) defLine = defLine.concat(take(outfield, defCount - defLine.length));

  // FWD line
  let fwdLine: any[] = [];
  if (fwdCount > 0) {
    fwdLine = fwdLine.concat(take(pureFwds, fwdCount));
    if (fwdLine.length < fwdCount) fwdLine = fwdLine.concat(take(wings, fwdCount - fwdLine.length));
    if (fwdLine.length < fwdCount) fwdLine = fwdLine.concat(take(ams, fwdCount - fwdLine.length));
    if (fwdLine.length < fwdCount) fwdLine = fwdLine.concat(take(outfield, fwdCount - fwdLine.length));
  }

  // MID lines
  const middleLines: any[][] = [];
  if (midCounts.length > 0) {
    let remaining = outfield.filter((p) => !used.has(p) && p !== gk);
    remaining.sort(
      (a, b) =>
        midDepth(a) - midDepth(b) ||
        formationPlaceNum(a) - formationPlaceNum(b) ||
        sideRank(a, mirror) - sideRank(b, mirror)
    );
    let idx = 0;
    for (const c of midCounts) {
      const chunk = remaining.slice(idx, idx + c);
      if (chunk.length < c) chunk.push(...take(outfield, c - chunk.length));
      chunk.forEach((p) => used.add(p));
      middleLines.push(chunk);
      idx += c;
    }
    const leftover = outfield.filter((p) => !used.has(p) && p !== gk);
    if (leftover.length > 0 && middleLines.length > 0) {
      middleLines[middleLines.length - 1].push(...leftover);
      leftover.forEach((p) => used.add(p));
    }
  } else {
    const remaining = outfield.filter((p) => !used.has(p) && p !== gk);
    if (remaining.length > 0) middleLines.push(remaining);
  }

  const allLines: any[][] = [defLine, ...middleLines];
  if (fwdCount > 0) allLines.push(fwdLine);

  const included = new Set(allLines.flat());
  const missing = outfield.filter((p) => !included.has(p));
  if (missing.length > 0) {
    if (allLines.length > 0) allLines[allLines.length - 1].push(...missing);
    else allLines.push(missing);
  }

  allLines.forEach((line) => {
    line.sort((a, b) => sideRank(a, mirror) - sideRank(b, mirror) || formationPlaceNum(a) - formationPlaceNum(b));
  });

  return { gk, lines: allLines };
}

export default function LineupPitch({ home, away }: { home?: any; away?: any }) {
  const h = buildTeamLines(home, false);
  const a = buildTeamLines(away, true);
  if (!h || !a) {
    return <div className="lineups-empty">Lineups are not available for both teams yet.</div>;
  }

  const xHome = (li: number) => {
    const m = h.lines.length;
    if (m <= 1) return 30;
    return 18 + (44 - 18) * (li / (m - 1));
  };
  const xAway = (li: number) => {
    const m = a.lines.length;
    if (m <= 1) return 70;
    return 82 - (82 - 56) * (li / (m - 1));
  };
  const yFor = (i: number, count: number) => {
    if (count <= 1) return 50;
    return 15 + (85 - 15) * (i / (count - 1));
  };

  const renderPlayer = (p: any, x: number, y: number, key: string) => (
    <div className="fs-player" style={{ left: `${x}%`, top: `${y}%` }} key={key}>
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
              <span className="fs-sub-shirt">{p.jersey || "?"}</span>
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
          {home?.formation && <span className="fs-formation">{home.formation}</span>}
        </div>
        <div className="fs-team-head away">
          {away?.formation && <span className="fs-formation">{away.formation}</span>}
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
            line.map((p, pi) => renderPlayer(p, xHome(li), yFor(pi, line.length), `h-${li}-${pi}`))
          )}

          {renderPlayer(a.gk, 94, 50, "a-gk")}
          {a.lines.map((line, li) =>
            line.map((p, pi) => renderPlayer(p, xAway(li), yFor(pi, line.length), `a-${li}-${pi}`))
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
