"use client";
import { useEffect, useMemo, useState } from "react";
import { leagueName } from "../lib/leagues";

const API = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8765";
const FORMATIONS = [
  "4-3-3", "4-4-2", "4-2-3-1", "3-5-2", "3-4-3", "5-3-2",
  "4-5-1", "5-4-1", "3-4-2-1", "4-1-4-1",
];

type PosGroup = "GK" | "DEF" | "MID" | "FWD";
type Player = {
  id: string;
  name: string;
  shortName?: string;
  jersey?: string;
  position?: string;
  posGroup: PosGroup;
  formationPlace?: number | string;
  officialStarter?: boolean;
};
type Slot = { slotGroup: PosGroup; player: Player | null };
type Mentality = "defensive" | "balanced" | "attacking";
type SideState = {
  teamName: string;
  formation: string;
  mentality: Mentality;
  slots: Slot[];
  bench: Player[];
  source: string;
};
type Selection = { side: "home" | "away"; kind: "slot" | "bench"; index: number } | null;

function lastName(name: string) {
  if (!name) return "";
  const parts = name.trim().split(/\s+/);
  return parts.length === 1 ? name : parts[parts.length - 1];
}

function posGroupFromStr(pos?: string): PosGroup {
  const p = (pos || "").toUpperCase().trim();
  if (!p) return "MID";
  if (["G", "GK", "GOALKEEPER", "KEEPER"].includes(p) || p.includes("GOAL")) return "GK";
  if (["D", "DEF", "DEFENDER", "DF", "CB", "CD", "LCB", "RCB", "LB", "RB", "LWB", "RWB", "SW"].includes(p) || p.includes("BACK") || p.includes("DEF")) return "DEF";
  if (["F", "FWD", "FORWARD", "FW", "ST", "CF", "SS", "LW", "RW", "LF", "RF", "W", "STRIKER"].includes(p) || p.includes("FOR") || p.includes("STRIK") || p.includes("WING") || p.includes("ATTACK")) return "FWD";
  return "MID";
}

function sideRank(pos?: string): number {
  const p = (pos || "").toUpperCase();
  if (["LB", "LWB", "LCB", "LM", "LW", "LF", "LDM", "LCM", "LAM", "L"].some((x) => p === x || p.startsWith(x))) return 1;
  if (["RB", "RWB", "RCB", "RM", "RW", "RF", "RDM", "RCM", "RAM", "R"].some((x) => p === x || p.startsWith(x))) return 3;
  return 2;
}

function midDepth(pos?: string): number {
  const p = (pos || "").toUpperCase();
  if (["DM", "CDM", "LDM", "RDM"].some((x) => p.includes(x))) return 1;
  if (["AM", "CAM", "LAM", "RAM", "LW", "RW", "W", "ATTACK"].some((x) => p.includes(x))) return 3;
  return 2;
}

function formationLines(formation: string): { group: PosGroup; count: number }[] {
  const nums = (formation.match(/\d+/g) || []).map(Number);
  if (nums.length === 0) {
    return [
      { group: "FWD", count: 2 },
      { group: "MID", count: 4 },
      { group: "DEF", count: 4 },
      { group: "GK", count: 1 },
    ];
  }
  const def = nums[0];
  const fwd = nums.length > 1 ? nums[nums.length - 1] : 2;
  const midTotal = Math.max(0, 10 - def - fwd);
  let midParts = nums.slice(1, nums.length - 1);
  if (midParts.length === 0) {
    midParts = [midTotal];
  } else {
    const sum = midParts.reduce((a, b) => a + b, 0);
    if (sum !== midTotal) midParts = [midTotal];
  }
  const lines: { group: PosGroup; count: number }[] = [{ group: "FWD", count: fwd }];
  [...midParts].reverse().forEach((c) => lines.push({ group: "MID", count: c }));
  lines.push({ group: "DEF", count: def });
  lines.push({ group: "GK", count: 1 });
  return lines.filter((l) => l.count > 0 || l.group === "GK");
}

function pickBestForLine(players: Player[], used: Set<string>, group: PosGroup): Player | null {
  const avail = players.filter((p) => !used.has(p.id));
  if (avail.length === 0) return null;

  const exact = avail.filter((p) => p.posGroup === group);
  const pool = exact.length > 0 ? exact : avail;

  const sorted = [...pool].sort((a, b) => {
    if (group === "GK") return 0;
    if (group === "MID") {
      const dd = midDepth(b.position) - midDepth(a.position);
      if (dd !== 0) return dd;
    }
    const sr = sideRank(a.position) - sideRank(b.position);
    if (sr !== 0) return sr;
    const ap = Number(a.formationPlace || 99);
    const bp = Number(b.formationPlace || 99);
    return ap - bp;
  });
  return sorted[0] || null;
}

function buildSlots(formation: string, players: Player[]): { slots: Slot[]; bench: Player[] } {
  const lines = formationLines(formation);
  const used = new Set<string>();
  const slots: Slot[] = [];

  for (const line of lines) {
    for (let i = 0; i < line.count; i++) {
      const chosen = pickBestForLine(players, used, line.group);
      if (chosen) {
        used.add(chosen.id);
        slots.push({ slotGroup: line.group, player: chosen });
      } else {
        slots.push({ slotGroup: line.group, player: null });
      }
    }
  }
  const bench = players.filter((p) => !used.has(p.id));
  return { slots, bench };
}

function toPlayer(p: any): Player {
  const rawGroup = (p.posGroup || "").toUpperCase();
  const posGroup: PosGroup =
    rawGroup === "GK" || rawGroup === "DEF" || rawGroup === "MID" || rawGroup === "FWD"
      ? (rawGroup as PosGroup)
      : posGroupFromStr(p.position || "");
  return {
    id: String(p.id),
    name: p.name || p.shortName || "Player",
    shortName: p.shortName || p.name || "Player",
    jersey: p.jersey ? String(p.jersey) : "",
    position: p.position || "",
    posGroup,
    formationPlace: p.formationPlace,
    officialStarter: !!p.officialStarter,
  };
}

function initSide(opt: any): SideState {
  const starters: Player[] = (opt.starters || []).map(toPlayer);
  const bench: Player[] = (opt.bench || []).map(toPlayer);
  const formation = opt.formation || "4-4-2";
  const { slots, bench: leftover } = buildSlots(formation, [...starters, ...bench]);
  const benchFinal = [...leftover];
  return {
    teamName: opt.team || "",
    formation,
    mentality: "balanced",
    slots,
    bench: benchFinal,
    source: opt.source || "none",
  };
}

function changeFormation(side: SideState, formation: string): SideState {
  const current = side.slots.map((s) => s.player).filter(Boolean) as Player[];
  const all = [...current, ...side.bench];
  const { slots, bench } = buildSlots(formation, all);
  return { ...side, formation, slots, bench };
}

function swapSlotBench(side: SideState, slotIdx: number, benchIdx: number): SideState {
  const slots = [...side.slots];
  const bench = [...side.bench];
  const slotPlayer = slots[slotIdx].player;
  const benchPlayer = bench[benchIdx];
  if (!benchPlayer) return side;
  slots[slotIdx] = { ...slots[slotIdx], player: benchPlayer };
  if (slotPlayer) {
    bench[benchIdx] = slotPlayer;
  } else {
    bench.splice(benchIdx, 1);
  }
  return { ...side, slots, bench };
}

function swapSlots(side: SideState, a: number, b: number): SideState {
  const slots = [...side.slots];
  const tmp = slots[a].player;
  slots[a] = { ...slots[a], player: slots[b].player };
  slots[b] = { ...slots[b], player: tmp };
  return { ...side, slots };
}

export default function LineupLab({
  predictions,
  token,
}: {
  predictions: any[];
  token?: string | null;
}) {
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [options, setOptions] = useState<any>(null);
  const [optionsLoading, setOptionsLoading] = useState(false);
  const [optionsError, setOptionsError] = useState("");
  const [sides, setSides] = useState<{ home: SideState; away: SideState } | null>(null);
  const [selection, setSelection] = useState<Selection>(null);
  const [result, setResult] = useState<any>(null);
  const [simLoading, setSimLoading] = useState(false);
  const [simError, setSimError] = useState("");
  const [saveMsg, setSaveMsg] = useState("");
  const [savedAvailable, setSavedAvailable] = useState<any>(null);

  const { upcomingFixtures, pastFixtures } = useMemo(() => {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayMs = todayStart.getTime();
    const up: any[] = [];
    const pa: any[] = [];
    for (const p of predictions) {
      if (!p || !p.id || !p.home || !p.away) continue;
      const ts = new Date(p.kickoff || p.date || "").getTime();
      const isFinal = String(p.status || "").toLowerCase() === "final";
      if (!isFinal && Number.isFinite(ts) && ts >= todayMs) up.push(p);
      else pa.push(p);
    }
    up.sort((a, b) => String(a.kickoff || a.date || "").localeCompare(String(b.kickoff || b.date || "")));
    pa.sort((a, b) => String(b.kickoff || b.date || "").localeCompare(String(a.kickoff || a.date || "")));
    return { upcomingFixtures: up, pastFixtures: pa };
  }, [predictions]);

  useEffect(() => {
    if (selectedId) return;
    const first = upcomingFixtures[0] || pastFixtures[0];
    if (first) setSelectedId(String(first.id));
  }, [upcomingFixtures, pastFixtures, selectedId]);

  const q = search.trim().toLowerCase();
  const matchesSearch = (p: any) => {
    if (!q) return true;
    return (
      String(p.home).toLowerCase().includes(q) ||
      String(p.away).toLowerCase().includes(q) ||
      leagueName(p.league).toLowerCase().includes(q)
    );
  };

  const filteredUpcoming = useMemo(() => upcomingFixtures.filter(matchesSearch).slice(0, 80), [upcomingFixtures, q]);
  const filteredPast = useMemo(() => pastFixtures.filter(matchesSearch).slice(0, 40), [pastFixtures, q]);

  useEffect(() => {
    if (!selectedId) return;
    let active = true;
    setOptionsLoading(true);
    setOptionsError("");
    setOptions(null);
    setSides(null);
    setResult(null);
    setSelection(null);
    setSaveMsg("");
    setSavedAvailable(null);

    fetch(`${API}/lineup-lab/options/${encodeURIComponent(selectedId)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("options failed"))))
      .then((data) => {
        if (!active) return;
        setOptions(data);
        setSides({ home: initSide(data.home), away: initSide(data.away) });
        setOptionsLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setOptionsError("Could not load lineups or squads for this fixture yet.");
        setOptionsLoading(false);
      });

    if (token) {
      fetch(`${API}/lineup-lab/saved/${encodeURIComponent(selectedId)}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then((r) => r.json())
        .then((d) => {
          if (active && d && d.saved) setSavedAvailable(d.saved);
        })
        .catch(() => {});
    }

    return () => {
      active = false;
    };
  }, [selectedId, token]);

  const updateSide = (sideKey: "home" | "away", fn: (s: SideState) => SideState) => {
    setSides((prev) => {
      if (!prev) return prev;
      return { ...prev, [sideKey]: fn(prev[sideKey]) };
    });
  };

  const handleSlotClick = (sideKey: "home" | "away", slotIdx: number) => {
    if (!sides) return;
    if (!selection || selection.side !== sideKey) {
      setSelection({ side: sideKey, kind: "slot", index: slotIdx });
      return;
    }
    if (selection.kind === "slot") {
      if (selection.index === slotIdx) {
        setSelection(null);
        return;
      }
      updateSide(sideKey, (s) => swapSlots(s, selection.index, slotIdx));
      setSelection(null);
      return;
    }
    updateSide(sideKey, (s) => swapSlotBench(s, slotIdx, selection.index));
    setSelection(null);
  };

  const handleBenchClick = (sideKey: "home" | "away", benchIdx: number) => {
    if (!sides) return;
    if (!selection || selection.side !== sideKey) {
      setSelection({ side: sideKey, kind: "bench", index: benchIdx });
      return;
    }
    if (selection.kind === "bench") {
      if (selection.index === benchIdx) setSelection(null);
      else setSelection({ side: sideKey, kind: "bench", index: benchIdx });
      return;
    }
    updateSide(sideKey, (s) => swapSlotBench(s, selection.index, benchIdx));
    setSelection(null);
  };

  const buildPayloadSides = () => {
    if (!sides) return null;
    const pack = (s: SideState) => ({
      formation: s.formation,
      mentality: s.mentality,
      slots: s.slots.map((sl) => ({
        slotGroup: sl.slotGroup,
        player: sl.player
          ? {
              id: sl.player.id,
              name: sl.player.name,
              posGroup: sl.player.posGroup,
              officialStarter: !!sl.player.officialStarter,
            }
          : null,
      })),
    });
    return { home: pack(sides.home), away: pack(sides.away) };
  };

  const simulate = async () => {
    if (!sides || !selectedId) return;
    const packed = buildPayloadSides();
    if (!packed) return;
    setSimLoading(true);
    setSimError("");
    try {
      const res = await fetch(`${API}/lineup-lab/simulate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fixture_id: selectedId,
          home: packed.home,
          away: packed.away,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSimError(data.detail || "Could not simulate lineup.");
      } else {
        setResult(data);
      }
    } catch {
      setSimError("Server unreachable. Try again in a moment.");
    } finally {
      setSimLoading(false);
    }
  };

  const saveLineup = async () => {
    if (!token || !sides || !selectedId) {
      setSaveMsg("Sign in to save your lineup.");
      return;
    }
    setSaveMsg("Saving...");
    try {
      const res = await fetch(`${API}/lineup-lab/save`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ fixture_id: selectedId, payload: { home: sides.home, away: sides.away } }),
      });
      const d = await res.json();
      setSaveMsg(res.ok && d.saved ? "Lineup saved!" : d.detail || "Could not save.");
    } catch {
      setSaveMsg("Server unreachable.");
    }
  };

  const loadSaved = () => {
    if (!savedAvailable || !savedAvailable.home || !savedAvailable.away) return;
    setSides({
      home: savedAvailable.home as SideState,
      away: savedAvailable.away as SideState,
    });
    setSelection(null);
    setSaveMsg("Loaded saved lineup.");
  };

  const resetOfficial = async () => {
    if (!selectedId) return;
    setOptionsLoading(true);
    try {
      const res = await fetch(`${API}/lineup-lab/options/${encodeURIComponent(selectedId)}`);
      const data = await res.json();
      if (res.ok) {
        setOptions(data);
        setSides({ home: initSide(data.home), away: initSide(data.away) });
        setResult(null);
        setSelection(null);
      }
    } catch {}
    setOptionsLoading(false);
  };

  const renderTeam = (sideKey: "home" | "away") => {
    if (!sides) return null;
    const side = sides[sideKey];
    const lines = formationLines(side.formation);
    let ptr = 0;
    const lineNodes = lines.map((line, li) => {
      const start = ptr;
      ptr += line.count;
      const items = [];
      for (let i = 0; i < line.count; i++) {
        const slotIdx = start + i;
        const sl = side.slots[slotIdx];
        const isSel = selection && selection.side === sideKey && selection.kind === "slot" && selection.index === slotIdx;
        const outPos = sl && sl.player && sl.player.posGroup !== sl.slotGroup;
        items.push(
          <button
            key={`${sideKey}-slot-${slotIdx}`}
            className={`lab-player ${isSel ? "selected" : ""} ${outPos ? "out-pos" : ""}`}
            onClick={() => handleSlotClick(sideKey, slotIdx)}
          >
            <span className="lab-jersey">{sl?.player?.jersey || "-"}</span>
            <span className="lab-name">
              {sl?.player ? lastName(sl.player.shortName || sl.player.name) : "Empty"}
            </span>
          </button>
        );
      }
      return (
        <div key={`${sideKey}-line-${li}`} className="lab-line">
          {items}
        </div>
      );
    });

    const benchGroups: Record<PosGroup, { p: Player; idx: number }[]> = { GK: [], DEF: [], MID: [], FWD: [] };
    side.bench.forEach((p, idx) => {
      benchGroups[p.posGroup].push({ p, idx });
    });

    return (
      <div className="lab-team">
        <div className="lab-team-head">
          <div>
            <div className="lab-team-name">{side.teamName}</div>
            <div className="lab-team-sub">
              {side.source === "official" ? "Official XI" : side.source === "last_match" ? "Previous squad (ESPN XI pending)" : side.source === "placeholder" ? "Standard 4-4-2 (ESPN XI pending)" : "No lineup data"}
            </div>
          </div>
          <div className="lab-controls">
            <select
              className="lab-select"
              value={side.formation}
              onChange={(e) => updateSide(sideKey, (s) => changeFormation(s, e.target.value))}
            >
              {FORMATIONS.map((f) => (
                <option key={f} value={f}>{f}</option>
              ))}
            </select>
            <div className="lab-mentality">
              {(["defensive", "balanced", "attacking"] as Mentality[]).map((m) => (
                <button
                  key={m}
                  className={`filter-pill ${side.mentality === m ? "active" : ""}`}
                  onClick={() => updateSide(sideKey, (s) => ({ ...s, mentality: m }))}
                >
                  {m.charAt(0).toUpperCase() + m.slice(1)}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="lab-pitch">
          {lineNodes}
        </div>

        <div className="lab-bench">
          <div className="lab-bench-title">Bench</div>
          {(["GK", "DEF", "MID", "FWD"] as PosGroup[]).map((g) =>
            benchGroups[g].length > 0 ? (
              <div key={g} className="lab-bench-group">
                <div className="lab-bench-label">{g}</div>
                <div className="lab-bench-list">
                  {benchGroups[g].map(({ p, idx }) => {
                    const isSel = selection && selection.side === sideKey && selection.kind === "bench" && selection.index === idx;
                    const posLabel = p.position && p.position.toUpperCase() !== p.posGroup ? `${p.posGroup} ${p.position}` : p.posGroup;
                    return (
                      <button
                        key={`${sideKey}-bench-${idx}`}
                        className={`lab-bench-player ${isSel ? "selected" : ""}`}
                        onClick={() => handleBenchClick(sideKey, idx)}
                      >
                        <span className="lab-jersey">{p.jersey || "-"}</span>
                        <span>{lastName(p.shortName || p.name)}</span>
                        <span className="lab-bench-pos">{posLabel}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null
          )}
        </div>
      </div>
    );
  };

  const fixture = options?.fixture;

  return (
    <div className="lab-wrap">
      <div className="lab-head">
        <div>
          <h2>Lineup Lab</h2>
          <p className="board-sub">
            Build your XI, change formation and mentality, and see how the model's expected goals and win probabilities change.
          </p>
        </div>
      </div>

      <div className="lab-layout">
        <div className="lab-picker">
          <input
            className="search-box"
            placeholder="Search fixture or team..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div className="lab-fixture-list">
            {filteredUpcoming.length === 0 && filteredPast.length === 0 && (
              <div className="empty">No fixtures match.</div>
            )}
            {filteredUpcoming.length > 0 && (
              <>
                <div className="lab-section-label">Today &amp; upcoming ({filteredUpcoming.length})</div>
                {filteredUpcoming.map((p: any) => (
                  <button
                    key={p.id}
                    className={`lab-fixture ${selectedId === String(p.id) ? "active" : ""}`}
                    onClick={() => setSelectedId(String(p.id))}
                  >
                    <span className="lab-fixture-league">{leagueName(p.league)}</span>
                    <span className="lab-fixture-teams">{p.home} vs {p.away}</span>
                    <span className="lab-fixture-date">
                      {p.kickoff ? String(p.kickoff).slice(0, 16).replace("T", " ") : p.date}
                    </span>
                  </button>
                ))}
              </>
            )}
            {filteredPast.length > 0 && (
              <>
                <div className="lab-section-label">Past fixtures ({filteredPast.length})</div>
                {filteredPast.map((p: any) => (
                  <button
                    key={p.id}
                    className={`lab-fixture ${selectedId === String(p.id) ? "active" : ""}`}
                    onClick={() => setSelectedId(String(p.id))}
                  >
                    <span className="lab-fixture-league">{leagueName(p.league)}</span>
                    <span className="lab-fixture-teams">{p.home} vs {p.away}</span>
                    <span className="lab-fixture-date">
                      {p.kickoff ? String(p.kickoff).slice(0, 16).replace("T", " ") : p.date}
                    </span>
                  </button>
                ))}
              </>
            )}
          </div>
        </div>

        <div className="lab-main">
          {optionsLoading && <div className="empty">Loading squads and lineups...</div>}
          {!optionsLoading && optionsError && <div className="empty">{optionsError}</div>}

          {!optionsLoading && !optionsError && sides && (
            <>
              <div className="lab-fixture-head">
                <div>
                  <div className="league-summary-name">{fixture ? leagueName(fixture.league) : ""}</div>
                  <div className="lab-match-title">{fixture ? `${fixture.home} vs ${fixture.away}` : ""}</div>
                </div>
                <div className="lab-head-actions">
                  {savedAvailable && <button className="mini-add" onClick={loadSaved}>Load saved XI</button>}
                  <button className="mini-add" onClick={resetOfficial}>Reset to default XI</button>
                </div>
              </div>

              <div className="lab-builder">
                {renderTeam("home")}
                {renderTeam("away")}
              </div>

              <div className="lab-actions">
                <button className="btn-primary" onClick={simulate} disabled={simLoading}>
                  {simLoading ? "Simulating..." : "Simulate Impact"}
                </button>
                <button className="btn-ghost" onClick={saveLineup}>Save lineup</button>
                {saveMsg && <span className="slip-msg">{saveMsg}</span>}
              </div>

              {simError && <div className="login-error">{simError}</div>}

              {result && (
                <div className="lab-result">
                  <h3 className="section-h">Impact vs Baseline XI</h3>
                  <p className="lab-summary">{result.summary}</p>

                  <div className="lab-prob-grid">
                    {[
                      ["Home win", "p_home", "home"],
                      ["Draw", "p_draw", "draw"],
                      ["Away win", "p_away", "away"],
                    ].map(([label, key, cls]: any) => {
                      const base = result.baseline[key] * 100;
                      const cust = result.custom[key] * 100;
                      const dp = result.deltas[key];
                      return (
                        <div key={key} className="lab-prob-row">
                          <div className="lab-prob-label">{label}</div>
                          <div className="lab-prob-values">
                            <span className="lab-base">{base.toFixed(1)}%</span>
                            <span className="lab-arrow">{"\u2192"}</span>
                            <span className="lab-custom">{cust.toFixed(1)}%</span>
                            <span className={`delta-chip ${dp >= 0 ? "pos" : "neg"}`}>
                              {dp >= 0 ? "+" : ""}{dp.toFixed(1)} pts
                            </span>
                          </div>
                          <div className="pbar-track">
                            <div className={`pbar-fill lab-fill-${cls}`} style={{ width: `${Math.min(100, Math.max(0, cust))}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="lab-eg">
                    <div>
                      <span>Expected goals (Home)</span>
                      <b>{result.baseline.lambda_home.toFixed(2)} {"\u2192"} {result.custom.lambda_home.toFixed(2)} ({result.deltas.lambda_home >= 0 ? "+" : ""}{result.deltas.lambda_home.toFixed(2)})</b>
                    </div>
                    <div>
                      <span>Expected goals (Away)</span>
                      <b>{result.baseline.lambda_away.toFixed(2)} {"\u2192"} {result.custom.lambda_away.toFixed(2)} ({result.deltas.lambda_away >= 0 ? "+" : ""}{result.deltas.lambda_away.toFixed(2)})</b>
                    </div>
                    <div>
                      <span>Over 2.5</span>
                      <b>{(result.baseline.p_over25 * 100).toFixed(1)}% {"\u2192"} {(result.custom.p_over25 * 100).toFixed(1)}% ({result.deltas.p_over25 >= 0 ? "+" : ""}{result.deltas.p_over25.toFixed(1)} pts)</b>
                    </div>
                    <div>
                      <span>BTTS</span>
                      <b>{(result.baseline.p_btts * 100).toFixed(1)}% {"\u2192"} {(result.custom.p_btts * 100).toFixed(1)}% ({result.deltas.p_btts >= 0 ? "+" : ""}{result.deltas.p_btts.toFixed(1)} pts)</b>
                    </div>
                  </div>

                  <h3 className="section-h">Team Strength Index (official XI = 100)</h3>
                  <div className="lab-strength-grid">
                    {(["home", "away"] as const).map((sk) => {
                      const t = result.teams[sk];
                      return (
                        <div key={sk} className="lab-strength-card">
                          <div className="lab-strength-title">{sk === "home" ? fixture?.home : fixture?.away}</div>
                          {(["att", "mid", "def", "overall"] as const).map((k) => {
                            const v = t.custom_index[k];
                            const dv = t.delta[k];
                            return (
                              <div key={k} className="lab-strength-row">
                                <span className="lab-strength-label">{k.toUpperCase()}</span>
                                <span className="lab-strength-val">{v}</span>
                                <span className={`delta-chip ${dv >= 0 ? "pos" : "neg"}`}>
                                  {dv >= 0 ? "+" : ""}{dv}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>

                  <h3 className="section-h">Top Scorelines with your XI</h3>
                  <div className="lab-scores">
                    {(result.custom.top_scores || []).map((s: any) => (
                      <div key={s.score} className="lab-score-chip">
                        <b>{s.score}</b>
                        <span>{(s.p * 100).toFixed(1)}%</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
