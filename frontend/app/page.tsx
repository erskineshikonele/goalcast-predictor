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
import { leagueName } from "./lib/leagues";

const API = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8765";
type Mode = "live" | "next" | "predictions" | "results";
const MODES: Mode[] = ["live", "next", "predictions", "results"];
type User = { id?: number; name: string; email: string };
type AuthPayload = { token: string; user: User };

export default function Home() {
  const [user, setUser] = useState<User | null>(null);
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

  useEffect(() => {
    const savedUser = localStorage.getItem("goalcast_user");
    const savedToken = localStorage.getItem("goalcast_token");
    if (savedUser && savedToken) {
      try {
        setUser(JSON.parse(savedUser));
      } catch {}
    }
    setAuthChecked(true);
  }, []);

  useEffect(() => {
    if (!user) return;
    const params = new URLSearchParams(window.location.search);
    const qMode = params.get("tab") as Mode | null;
    const qLeague = params.get("league");
    if (qMode && MODES.includes(qMode)) setMode(qMode);
    if (qLeague) setSelectedLeague(qLeague);
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const onPop = () => {
      const params = new URLSearchParams(window.location.search);
      const qMode = params.get("tab") as Mode | null;
      const qLeague = params.get("league");
      if (qMode && MODES.includes(qMode)) setMode(qMode);
      setSelectedLeague(qLeague || null);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [user]);

  const pushHistory = (nextMode: Mode, nextLeague: string | null) => {
    const params = new URLSearchParams();
    params.set("tab", nextMode);
    if (nextLeague) params.set("league", nextLeague);
    window.history.pushState({ tab: nextMode, league: nextLeague }, "", `?${params.toString()}`);
  };

  const switchMode = (nextMode: Mode, direction?: "left" | "right") => {
    if (nextMode === mode) return;
    const oldIdx = MODES.indexOf(mode);
    const newIdx = MODES.indexOf(nextMode);
    const dir = direction || (newIdx >= oldIdx ? "left" : "right");
    setSlideDir(dir);
    setSlideKey((k) => k + 1);
    setMode(nextMode);
    setSelectedDate(null);
    pushHistory(nextMode, selectedLeague);
  };

  const stepMode = (delta: number) => {
    const idx = MODES.indexOf(mode);
    const nextIdx = Math.max(0, Math.min(MODES.length - 1, idx + delta));
    if (nextIdx !== idx) switchMode(MODES[nextIdx], delta > 0 ? "left" : "right");
  };

  const selectLeague = (slug: string | null) => {
    setSelectedLeague(slug);
    setSelectedDate(null);
    pushHistory(mode, slug);
  };

  const goBack = () => {
    window.history.back();
  };

  const handleLogin = (payload: AuthPayload) => {
    localStorage.setItem("goalcast_token", payload.token);
    localStorage.setItem("goalcast_user", JSON.stringify(payload.user));
    setUser(payload.user);
  };

  const handleLogout = () => {
    localStorage.removeItem("goalcast_token");
    localStorage.removeItem("goalcast_user");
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

  const source = useMemo(() => {
    if (mode === "live") return live;
    if (mode === "next") return next;
    if (mode === "results") return results;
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

  const counts: Record<Mode, number> = {
    live: live.length,
    next: next.length,
    predictions: predictions.length,
    results: results.length,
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
  const modeIdx = MODES.indexOf(mode);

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
        <button className="slide-arrow" disabled={modeIdx === 0} onClick={() => stepMode(-1)} title="Previous tab">&lt;</button>
        <button className={`sub-tab ${mode === "live" ? "active" : ""}`} onClick={() => switchMode("live")}>
          Live <span className="cnt">{counts.live}</span>
        </button>
        <button className={`sub-tab ${mode === "next" ? "active" : ""}`} onClick={() => switchMode("next")}>
          Next <span className="cnt">{counts.next}</span>
        </button>
        <button className={`sub-tab ${mode === "predictions" ? "active" : ""}`} onClick={() => switchMode("predictions")}>
          Predictions <span className="cnt">{counts.predictions}</span>
        </button>
        <button className={`sub-tab ${mode === "results" ? "active" : ""}`} onClick={() => switchMode("results")}>
          Results <span className="cnt">{counts.results}</span>
        </button>
        <button className="slide-arrow" disabled={modeIdx === MODES.length - 1} onClick={() => stepMode(1)} title="Next tab">&gt;</button>
        {selectedLeague && (
          <button className="back-btn" onClick={goBack}>Back</button>
        )}
      </div>

      <div className="body">
        <Sidebar leagues={leagueCounts} selected={selectedLeague} onSelect={selectLeague} />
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
          <div className="league-summary">
            <span className="league-summary-name">{leagueLabel}</span>
            <span className="league-summary-count">{leagueFiltered.length} games</span>
            {selectedDate && <span className="league-summary-shown">/ {filtered.length} shown</span>}
          </div>

          {mode !== "live" && (
            <DateTabs dates={dates} selected={selectedDate} onSelect={setSelectedDate} />
          )}

          <div key={`${mode}-${slideKey}`} className={`slide-pane slide-${slideDir}`}>
            {loading ? (
              <div className="empty">Loading...</div>
            ) : mode === "live" ? (
              <LiveList matches={filtered} />
            ) : mode === "next" ? (
              <NextList matches={filtered} />
            ) : mode === "predictions" ? (
              filtered.length === 0 ? (
                <div className="empty">No predictions match this filter.</div>
              ) : (
                <MatchList predictions={filtered} />
              )
            ) : filtered.length === 0 ? (
              <div className="empty">No results match this filter.</div>
            ) : (
              <ResultsList results={filtered} />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
