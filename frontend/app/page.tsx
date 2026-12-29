"use client";
import { useEffect, useMemo, useState } from "react";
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
    fetch(`${API}/predictions?limit=5000`)
      .then((r) => r.json())
      .then(setPredictions)
      .catch(() => {});
    fetch(`${API}/results?limit=5000`)
      .then((r) => r.json())
      .then(setResults)
      .catch(() => {});
    fetch(`${API}/next?limit=2000`)
      .then((r) => r.json())
      .then(setNext)
      .catch(() => {});
    fetch(`${API}/leagues`)
      .then((r) => r.json())
      .then(setAllLeagues)
      .catch(() => {});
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
      fetch(`${API}/live`)
        .then((r) => r.json())
        .then(setLive)
        .catch(() => {});
    load();
    const id = setInterval(load, 20000);
    return () => clearInterval(id);
  }, [user]);

  useEffect(() => {
    setSelectedDate(null);
  }, [selectedLeague]);

  const source = useMemo(() => {
    if (mode === "live") return live;
    if (mode === "next") return next;
    if (mode === "results") return results;
    return predictions;
  }, [mode, live, next, results, predictions]);

  const leagueCounts = useMemo(() => {
    const m: Record<string, number> = {};
    allLeagues.forEach((l) => {
      m[l.slug] = 0;
    });
    source.forEach((p: any) => {
      m[p.league] = (m[p.league] || 0) + 1;
    });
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
        ) {
          return false;
        }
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
              LL {backtest.log_loss.toFixed(2)} / Acc{" "}
              {(backtest.accuracy * 100).toFixed(0)}%
            </span>
          )}
          <div className="user-chip">
            <span className="avatar">{user.name.slice(0, 1).toUpperCase()}</span>
            <span className="user-name">{user.name}</span>
            <button className="logout-btn" onClick={handleLogout}>
              Log out
            </button>
          </div>
        </div>
      </header>

      <div className="subbar">
        <div className="subbar-label">SOCCER</div>
        <button
          className={`sub-tab ${mode === "live" ? "active" : ""}`}
          onClick={() => {
            setMode("live");
            setSelectedDate(null);
          }}
        >
          Live <span className="cnt">{counts.live}</span>
        </button>
        <button
          className={`sub-tab ${mode === "next" ? "active" : ""}`}
          onClick={() => {
            setMode("next");
            setSelectedDate(null);
          }}
        >
          Next <span className="cnt">{counts.next}</span>
        </button>
        <button
          className={`sub-tab ${mode === "predictions" ? "active" : ""}`}
          onClick={() => {
            setMode("predictions");
            setSelectedDate(null);
          }}
        >
          Predictions <span className="cnt">{counts.predictions}</span>
        </button>
        <button
          className={`sub-tab ${mode === "results" ? "active" : ""}`}
          onClick={() => {
            setMode("results");
            setSelectedDate(null);
          }}
        >
          Results <span className="cnt">{counts.results}</span>
        </button>
      </div>

      <div className="body">
        <Sidebar
          leagues={leagueCounts}
          selected={selectedLeague}
          onSelect={setSelectedLeague}
        />
        <main className={`main ${mode === "live" ? "live-mode" : ""}`}>
          <div className="league-summary">
            <span className="league-summary-name">{leagueLabel}</span>
            <span className="league-summary-count">
              {leagueFiltered.length} games
            </span>
            {selectedDate && (
              <span className="league-summary-shown">
                / {filtered.length} shown
              </span>
            )}
          </div>
          {mode !== "live" && (
            <DateTabs
              dates={dates}
              selected={selectedDate}
              onSelect={setSelectedDate}
            />
          )}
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
        </main>
      </div>
    </div>
  );
}
