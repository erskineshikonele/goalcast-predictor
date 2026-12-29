"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Logo from "./components/Logo";
import LoginScreen from "./components/LoginScreen";
import Sidebar from "./components/Sidebar";
import DateTabs from "./components/DateTabs";
import MatchList from "./components/MatchList";
import ResultsList from "./components/ResultsList";
import LiveList from "./components/LiveList";
import NextList from "./components/NextList";
import Leaderboard from "./components/Leaderboard";
import ModelPerformance from "./components/ModelPerformance";
import BetSlip from "./components/BetSlip";
import NotificationsBell from "./components/NotificationsBell";
import { leagueName } from "./lib/leagues";
import type { SlipLeg } from "./lib/slip";

const API = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8765";
type Mode = "live" | "next" | "predictions" | "value" | "results" | "leaderboard" | "performance";
const MODES: Mode[] = ["live", "next", "predictions", "value", "results", "leaderboard", "performance"];
type User = { id?: number; name: string; email: string };
type AuthPayload = { token: string; user: User };

export default function Home() {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  const [predictions, setPredictions] = useState<any[]>([]);
  const [results, setResults] = useState<any[]>([]);
  const [live, setLive] = useState<any[]>([]);
  const [next, setNext] = useState<any[]>([]);
  const [allLeagues, setAllLeagues] = useState<{ slug: string; name: string }[]>([]);
  const [backtest, setBacktest] = useState<any>(null);
  const [selectedLeague, setSelectedLeague] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [mode, setMode] = useState<Mode>("predictions");
  const [loading, setLoading] = useState(true);

  const [slideDir, setSlideDir] = useState<"left" | "right">("left");
  const [slideKey, setSlideKey] = useState(0);
  const touchStartX = useRef<number | null>(null);

  const [slipLegs, setSlipLegs] = useState<SlipLeg[]>([]);
  const [slipSubmitting, setSlipSubmitting] = useState(false);
  const [slipMsg, setSlipMsg] = useState("");
  const [favLeagues, setFavLeagues] = useState<string[]>([]);
  const [favTeams, setFavTeams] = useState<string[]>([]);

  useEffect(() => {
    const savedUser = localStorage.getItem("goalcast_user");
    const savedToken = localStorage.getItem("goalcast_token");
    if (savedUser && savedToken) {
      try {
        setUser(JSON.parse(savedUser));
        setToken(savedToken);
      } catch {}
    }
    try {
      const fl = localStorage.getItem("goalcast_fav_leagues");
      const ft = localStorage.getItem("goalcast_fav_teams");
      if (fl) setFavLeagues(JSON.parse(fl));
      if (ft) setFavTeams(JSON.parse(ft));
    } catch {}
    setAuthChecked(true);
  }, []);

  const handleLogin = (payload: AuthPayload) => {
    localStorage.setItem("goalcast_token", payload.token);
    localStorage.setItem("goalcast_user", JSON.stringify(payload.user));
    setToken(payload.token);
    setUser(payload.user);
  };

  const handleLogout = () => {
    localStorage.removeItem("goalcast_token");
    localStorage.removeItem("goalcast_user");
    setToken(null);
    setUser(null);
  };

  useEffect(() => {
    if (!user) return;
    fetch(`${API}/predictions?limit=5000`).then((r) => r.json()).then(setPredictions).catch(() => {});
    fetch(`${API}/results?limit=5000`).then((r) => r.json()).then(setResults).catch(() => {});
    fetch(`${API}/next?limit=2000`).then((r) => r.json()).then(setNext).catch(() => {});
    fetch(`${API}/leagues`).then((r) => r.json()).then(setAllLeagues).catch(() => {});
    fetch(`${API}/backtest/latest`)
      .then((r) => r.json())
      .then((data) => {
        const all = (data || []).find((d: any) => d.league === "all");
        if (all) setBacktest(all);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const load = () =>
      fetch(`${API}/live`).then((r) => r.json()).then(setLive).catch(() => {});
    load();
    const id = setInterval(load, 20000);
    return () => clearInterval(id);
  }, [user]);

  const switchMode = (nextMode: Mode) => {
    if (nextMode === mode) return;
    const dir = MODES.indexOf(nextMode) >= MODES.indexOf(mode) ? "left" : "right";
    setSlideDir(dir);
    setSlideKey((k) => k + 1);
    setMode(nextMode);
    setSelectedDate(null);
  };

  const stepMode = (delta: number) => {
    const idx = MODES.indexOf(mode);
    const nextIdx = Math.max(0, Math.min(MODES.length - 1, idx + delta));
    if (nextIdx !== idx) switchMode(MODES[nextIdx]);
  };

  const toggleFavLeague = (slug: string) => {
    setFavLeagues((prev) => {
      const next = prev.includes(slug) ? prev.filter((x) => x !== slug) : [...prev, slug];
      localStorage.setItem("goalcast_fav_leagues", JSON.stringify(next));
      return next;
    });
  };

  const toggleFavTeam = (team: string) => {
    setFavTeams((prev) => {
      const next = prev.includes(team) ? prev.filter((x) => x !== team) : [...prev, team];
      localStorage.setItem("goalcast_fav_teams", JSON.stringify(next));
      return next;
    });
  };

  const addLeg = (leg: SlipLeg) => {
    setSlipLegs((prev) => {
      const exists = prev.find((x) => x.id === leg.id);
      if (exists) return prev.filter((x) => x.id !== leg.id);
      return [...prev, leg];
    });
  };

  const submitSlip = async () => {
    if (!token || slipLegs.length === 0) return;
    setSlipSubmitting(true);
    setSlipMsg("");
    let ok = 0;
    for (const leg of slipLegs) {
      const pickType =
        leg.market === "home" || leg.market === "draw" || leg.market === "away" ? "1X2" : leg.market === "over25" ? "OVER25" : "BTTS";
      const pickVal =
        leg.market === "home" ? "1" : leg.market === "away" ? "2" : leg.market === "draw" ? "X" : "YES";
      try {
        const res = await fetch(`${API}/picks`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            fixture_external_id: leg.matchId,
            pick_type: pickType,
            pick_value: pickVal,
          }),
        });
        if (res.ok) ok += 1;
      } catch {}
    }
    setSlipSubmitting(false);
    setSlipMsg(ok > 0 ? `Saved ${ok} picks to your Leaderboard profile!` : "Could not submit picks.");
    if (ok > 0) setSlipLegs([]);
  };

  const source = useMemo(() => {
    if (mode === "live") return live;
    if (mode === "next") return next;
    if (mode === "results") return results;
    if (mode === "value") return predictions.filter((p) => (p.best_value?.ev_pct || 0) >= 2);
    return predictions;
  }, [mode, live, next, results, predictions]);

  const leagueCounts = useMemo(() => {
    const m: Record<string, number> = {};
    allLeagues.forEach((l) => { m[l.slug] = 0; });
    source.forEach((p: any) => { m[p.league] = (m[p.league] || 0) + 1; });
    return m;
  }, [source, allLeagues]);

  const leagueFiltered = useMemo(() => {
    return source.filter((p: any) => !selectedLeague || p.league === selectedLeague);
  }, [source, selectedLeague]);

  const dates = useMemo(() => {
    const s = new Set<string>();
    leagueFiltered.forEach((p: any) => {
      const d = (p.date || "").slice(0, 10);
      if (d) s.add(d);
    });
    return Array.from(s).sort();
  }, [leagueFiltered]);

  const filtered = useMemo(() => {
    return leagueFiltered.filter((p: any) => {
      if (selectedDate && (p.date || "").slice(0, 10) !== selectedDate) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        if (
          !(p.home || "").toLowerCase().includes(q) &&
          !(p.away || "").toLowerCase().includes(q)
        ) return false;
      }
      return true;
    });
  }, [leagueFiltered, selectedDate, search]);

  const counts: Record<string, number> = {
    live: live.length,
    next: next.length,
    predictions: predictions.length,
    value: predictions.filter((p) => (p.best_value?.ev_pct || 0) >= 2).length,
    results: results.length,
    leaderboard: 0,
    performance: 0,
  };

  if (!authChecked) {
    return (
      <div className="auth-splash">
        <Logo size={56} />
        <div>Loading GoalCast...</div>
      </div>
    );
  }

  if (!user) return <LoginScreen onLogin={handleLogin} />;

  const leagueLabel = selectedLeague ? leagueName(selectedLeague) : "All leagues";
  const showFilters = ["live", "next", "predictions", "value", "results"].includes(mode);

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-left">
          <Logo size={32} subtitle={false} />
        </div>
        <div className="topbar-center">
          <div className="search-wrap">
            <input
              className="search-box"
              placeholder="Search team..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
        <div className="topbar-right">
          <NotificationsBell token={token} />
          {backtest && (
            <span className="stat-pill">
              LL {backtest.log_loss.toFixed(2)} / Acc {(backtest.accuracy * 100).toFixed(0)}%
            </span>
          )}
          <div className="user-chip">
            <span className="avatar">{user.name.slice(0, 1).toUpperCase()}</span>
            <span className="user-name">{user.name}</span>
            <button className="logout-btn" onClick={handleLogout}>Log out</button>
          </div>
        </div>
      </header>

      <div className="subbar">
        <div className="subbar-label">SOCCER</div>
        <button className="slide-arrow" onClick={() => stepMode(-1)}>&lt;</button>
        {MODES.map((m) => (
          <button
            key={m}
            className={`sub-tab ${mode === m ? "active" : ""}`}
            onClick={() => switchMode(m)}
          >
            {m === "value" ? "Value +EV" : m === "leaderboard" ? "Leaderboard" : m === "performance" ? "Model Perf" : m.charAt(0).toUpperCase() + m.slice(1)}
            {showFilters && counts[m] !== undefined ? <span className="cnt">{counts[m]}</span> : null}
          </button>
        ))}
        <button className="slide-arrow" onClick={() => stepMode(1)}>&gt;</button>
      </div>

      <div className="body">
        <Sidebar
          leagues={leagueCounts}
          selected={selectedLeague}
          onSelect={setSelectedLeague}
          favoriteLeagues={favLeagues}
          favoriteTeams={favTeams}
          onToggleFavoriteLeague={toggleFavLeague}
          onToggleFavoriteTeam={toggleFavTeam}
        />
        <main
          className={`main ${mode === "live" ? "live-mode" : ""}`}
          onTouchStart={(e) => { touchStartX.current = e.touches[0].clientX; }}
          onTouchEnd={(e) => {
            if (touchStartX.current == null) return;
            const diff = touchStartX.current - e.changedTouches[0].clientX;
            if (Math.abs(diff) > 60) stepMode(diff > 0 ? 1 : -1);
            touchStartX.current = null;
          }}
        >
          {showFilters && (
            <div className="league-summary">
              <span className="league-summary-name">{leagueLabel}</span>
              <span className="league-summary-count">{leagueFiltered.length} games</span>
            </div>
          )}

          {showFilters && mode !== "live" && (
            <DateTabs dates={dates} selected={selectedDate} onSelect={setSelectedDate} />
          )}

          <div key={`${mode}-${slideKey}`} className={`slide-pane slide-${slideDir}`}>
            {mode === "leaderboard" ? (
              <Leaderboard token={token} />
            ) : mode === "performance" ? (
              <ModelPerformance />
            ) : loading ? (
              <div className="empty">Loading...</div>
            ) : mode === "live" ? (
              <LiveList matches={filtered} />
            ) : mode === "next" ? (
              <NextList matches={filtered} />
            ) : mode === "predictions" || mode === "value" ? (
              filtered.length === 0 ? (
                <div className="empty">No matches match this filter.</div>
              ) : (
                <MatchList predictions={filtered} token={token} onAddLeg={addLeg} />
              )
            ) : filtered.length === 0 ? (
              <div className="empty">No results match this filter.</div>
            ) : (
              <ResultsList results={filtered} />
            )}
          </div>
        </main>
      </div>

      <BetSlip
        legs={slipLegs}
        onRemove={(id) => setSlipLegs((prev) => prev.filter((x) => x.id !== id))}
        onClear={() => setSlipLegs([])}
        onSubmit={submitSlip}
        submitting={slipSubmitting}
        message={slipMsg}
      />
    </div>
  );
}
