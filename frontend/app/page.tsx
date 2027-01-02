"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Logo from "./components/Logo";
import LoginScreen from "./components/LoginScreen";
import Sidebar from "./components/Sidebar";
import DateTabs from "./components/DateTabs";
import MatchList from "./components/MatchList";
import ResultsList from "./components/ResultsList";
import LiveList from "./components/LiveList";
import Leaderboard from "./components/Leaderboard";
import ModelPerformance from "./components/ModelPerformance";
import LeagueTable from "./components/LeagueTable";
import TopValueStrip from "./components/TopValueStrip";
import BetSlip from "./components/BetSlip";
import NotificationsBell from "./components/NotificationsBell";
import LineupLab from "./components/LineupLab";
import MobileBottomNav from "./components/MobileBottomNav";
import MobileCompetitions from "./components/MobileCompetitions";
import { leagueName, TOP_5 } from "./lib/leagues";
import type { SlipLeg } from "./lib/slip";

const API = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8765";
type TopTab = "matches" | "tables" | "lineup" | "leaderboard" | "model";
const TOP_TABS: TopTab[] = ["matches", "tables", "lineup", "leaderboard", "model"];
type MatchSubTab = "live" | "upcoming" | "results";
type UpcomingFilter = "all" | "predicted" | "value";
type MobileTab = "predictions" | "live" | "lab" | "leagues" | "more";
type User = { id?: number; name: string; email: string };
type AuthPayload = { token: string; user: User };

function csvCell(v: any) {
  const s = v == null ? "" : String(v);
  return s.includes(",") || s.includes('"') ? `"${s.replace(/"/g, '""')}"` : s;
}

function mobDateLabel(d: string) {
  const dt = new Date(d + "T00:00:00");
  const today = new Date();
  const t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const t1 = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());
  const diff = Math.round((t1.getTime() - t0.getTime()) / 86400000);
  const day = dt.toLocaleDateString("en-US", { weekday: "short" }).toUpperCase();
  const dm = `${String(dt.getDate()).padStart(2, "0")}.${String(dt.getMonth() + 1).padStart(2, "0")}`;
  if (diff === 0) return `TODAY ${dm}`;
  if (diff === 1) return `TOMORROW ${dm}`;
  if (diff === -1) return `YESTERDAY ${dm}`;
  return `${day} ${dm}`;
}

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

  const [topTab, setTopTab] = useState<TopTab>("matches");
  const [matchSub, setMatchSub] = useState<MatchSubTab>("upcoming");
  const [upcomingFilter, setUpcomingFilter] = useState<UpcomingFilter>("predicted");
  const [leagueView, setLeagueView] = useState<"matches" | "table">("matches");
  const [loading, setLoading] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Mobile app state
  const [mobileTab, setMobileTab] = useState<MobileTab>("predictions");
  const [mobileMoreView, setMobileMoreView] = useState<"menu" | "leaderboard" | "model">("menu");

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

  const switchTopTab = (nextTab: TopTab) => {
    if (nextTab === topTab) return;
    const dir = TOP_TABS.indexOf(nextTab) >= TOP_TABS.indexOf(topTab) ? "left" : "right";
    setSlideDir(dir);
    setSlideKey((k) => k + 1);
    setTopTab(nextTab);
    setSidebarOpen(false);
  };

  const stepTopTab = (delta: number) => {
    const idx = TOP_TABS.indexOf(topTab);
    const nextIdx = Math.max(0, Math.min(TOP_TABS.length - 1, idx + delta));
    if (nextIdx !== idx) switchTopTab(TOP_TABS[nextIdx]);
  };

  const switchMatchSub = (nextSub: MatchSubTab) => {
    if (nextSub === matchSub) return;
    const order: MatchSubTab[] = ["live", "upcoming", "results"];
    const dir: "left" | "right" = order.indexOf(nextSub) >= order.indexOf(matchSub) ? "left" : "right";
    setSlideDir(dir);
    setSlideKey((k) => k + 1);
    setMatchSub(nextSub);
    setSelectedDate(null);
  };

  const handleSelectLeague = (slug: string | null) => {
    setSelectedLeague(slug);
    setSelectedDate(null);
    if (topTab === "matches") {
      setLeagueView("matches");
    }
  };

  const toggleFavLeague = (slug: string) => {
    setFavLeagues((prev) => {
      const nxt = prev.includes(slug) ? prev.filter((x) => x !== slug) : [...prev, slug];
      localStorage.setItem("goalcast_fav_leagues", JSON.stringify(nxt));
      return nxt;
    });
  };

  const toggleFavTeam = (team: string) => {
    setFavTeams((prev) => {
      const nxt = prev.includes(team) ? prev.filter((x) => x !== team) : [...prev, team];
      localStorage.setItem("goalcast_fav_teams", JSON.stringify(nxt));
      return nxt;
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
        leg.market === "home" || leg.market === "draw" || leg.market === "away"
          ? "1X2"
          : leg.market === "over25"
          ? "OVER25"
          : "BTTS";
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

  const valuePredictions = useMemo(
    () => predictions.filter((p) => (p.best_value?.ev_pct || 0) >= 2),
    [predictions]
  );

  const matchSource = useMemo(() => {
    if (matchSub === "live") return live;
    if (matchSub === "results") return results;
    if (upcomingFilter === "predicted") return predictions;
    if (upcomingFilter === "value") return valuePredictions;
    return next;
  }, [matchSub, upcomingFilter, live, results, predictions, valuePredictions, next]);

  const leagueCounts = useMemo(() => {
    const m: Record<string, number> = {};
    allLeagues.forEach((l) => { m[l.slug] = 0; });
    const all = [...predictions, ...next, ...results, ...live];
    const seen = new Set<string>();
    all.forEach((p: any) => {
      if (!p?.id || seen.has(String(p.id))) return;
      seen.add(String(p.id));
      m[p.league] = (m[p.league] || 0) + 1;
    });
    return m;
  }, [predictions, next, results, live, allLeagues]);

  const liveByLeague = useMemo(() => {
    const m: Record<string, number> = {};
    live.forEach((p: any) => {
      if (p?.league) m[p.league] = (m[p.league] || 0) + 1;
    });
    return m;
  }, [live]);

  const leagueFiltered = useMemo(() => {
    return matchSource.filter((p: any) => !selectedLeague || p.league === selectedLeague);
  }, [matchSource, selectedLeague]);

  const dates = useMemo(() => {
    const s = new Set<string>();
    leagueFiltered.forEach((p: any) => {
      const d = (p.date || "").slice(0, 10);
      if (d) s.add(d);
    });
    return Array.from(s).sort();
  }, [leagueFiltered]);

  const mobileDates = useMemo(() => {
    const base = matchSub === "live" ? live : predictions;
    const s = new Set<string>();
    base.forEach((p: any) => {
      const d = (p.date || "").slice(0, 10);
      if (d) s.add(d);
    });
    return Array.from(s).sort().slice(0, 10);
  }, [matchSub, live, predictions]);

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

  const exportCsv = () => {
    if (matchSub === "results") {
      const header = ["Date", "League", "Home", "Away", "HomeGoals", "AwayGoals"];
      const lines = [header.join(",")];
      filtered.forEach((r: any) => {
        lines.push([r.date, r.league, r.home, r.away, r.home_goals, r.away_goals].map(csvCell).join(","));
      });
      downloadCsv(lines.join("\n"), "goalcast-results.csv");
    } else {
      const header = ["Date", "Kickoff", "League", "Home", "Away", "P_HOME", "P_DRAW", "P_AWAY", "P_OVER25", "P_BTTS", "BestPick", "EV"];
      const lines = [header.join(",")];
      filtered.forEach((r: any) => {
        lines.push([
          r.date, r.kickoff || "", r.league, r.home, r.away,
          r.p_home ?? "", r.p_draw ?? "", r.p_away ?? "", r.p_over25 ?? "", r.p_btts ?? "",
          r.best_value ? r.best_value.label : "",
          r.best_value ? r.best_value.ev_pct : "",
        ].map(csvCell).join(","));
      });
      downloadCsv(lines.join("\n"), `goalcast-${matchSub}-${upcomingFilter}.csv`);
    }
  };

  function downloadCsv(text: string, filename: string) {
    const blob = new Blob([text], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  const handleMobileTab = (tab: MobileTab) => {
    setMobileTab(tab);
    if (tab === "predictions") {
      setTopTab("matches");
      setMatchSub("upcoming");
      setUpcomingFilter("predicted");
      setLeagueView("matches");
    } else if (tab === "live") {
      setTopTab("matches");
      setMatchSub("live");
      setLeagueView("matches");
    } else if (tab === "lab") {
      setTopTab("lineup");
    } else if (tab === "leagues") {
      setTopTab("matches");
      setMatchSub("upcoming");
      setSelectedLeague(null);
      setLeagueView("matches");
    } else if (tab === "more") {
      setMobileMoreView("menu");
    }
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

  const tableLeague = selectedLeague || "eng.1";
  const leagueLabel = selectedLeague ? leagueName(selectedLeague) : "All leagues";
  const fallbackFixtures = [...results, ...live, ...next, ...predictions];
  const showingLeagueTableInline = topTab === "matches" && selectedLeague && leagueView === "table";
  const specialTablePills = ["uefa.champions", "uefa.europa", "uefa.europa.conf", "rsa.1"];

  return (
    <div className="app-shell">
      {/* Desktop topbar */}
      <header className="topbar desktop-only">
        <div className="topbar-left">
          <button className="menu-btn" aria-label="Open menu" onClick={() => setSidebarOpen(true)}>
            {"\u2630"}
          </button>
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

      {/* Mobile app topbar */}
      <header className="mobile-topbar mobile-only">
        <div className="mobile-brand">
          <Logo size={28} subtitle={false} />
          <span className="mobile-sport-label">Football {"\u25BE"}</span>
        </div>
        <div className="mobile-top-actions">
          <NotificationsBell token={token} />
          <button className="mobile-more-btn" onClick={() => handleMobileTab("more")}>
            <span className="avatar">{user.name.slice(0, 1).toUpperCase()}</span>
          </button>
        </div>
      </header>

      {/* Desktop subbar */}
      <div className="subbar desktop-only">
        <div className="subbar-label">SOCCER</div>
        <button className="slide-arrow" onClick={() => stepTopTab(-1)}>&lt;</button>
        <button className={`sub-tab ${topTab === "matches" ? "active" : ""}`} onClick={() => switchTopTab("matches")}>
          Matches
          {live.length > 0 && <span className="cnt live-cnt">{live.length}</span>}
        </button>
        <button className={`sub-tab ${topTab === "tables" ? "active" : ""}`} onClick={() => switchTopTab("tables")}>
          Tables
        </button>
        <button className={`sub-tab ${topTab === "lineup" ? "active" : ""}`} onClick={() => switchTopTab("lineup")}>
          Lineup Lab
        </button>
        <button className={`sub-tab ${topTab === "leaderboard" ? "active" : ""}`} onClick={() => switchTopTab("leaderboard")}>
          Leaderboard
        </button>
        <button className={`sub-tab ${topTab === "model" ? "active" : ""}`} onClick={() => switchTopTab("model")}>
          Model
        </button>
        <button className="slide-arrow" onClick={() => stepTopTab(1)}>&gt;</button>
      </div>

      <div className="body">
        <div className={`sidebar-drawer desktop-only ${sidebarOpen ? "open" : ""}`}>
          <Sidebar
            leagues={leagueCounts}
            selected={selectedLeague}
            onSelect={(slug) => {
              handleSelectLeague(slug);
              setSidebarOpen(false);
            }}
            favoriteLeagues={favLeagues}
            favoriteTeams={favTeams}
            onToggleFavoriteLeague={toggleFavLeague}
            onToggleFavoriteTeam={toggleFavTeam}
          />
        </div>
        {sidebarOpen && <div className="sidebar-backdrop desktop-only" onClick={() => setSidebarOpen(false)} />}

        <main
          className={`main ${topTab === "matches" && matchSub === "live" ? "live-mode" : ""}`}
          onTouchStart={(e) => { touchStartX.current = e.touches[0].clientX; }}
          onTouchEnd={(e) => {
            if (touchStartX.current == null) return;
            const diff = touchStartX.current - e.changedTouches[0].clientX;
            if (Math.abs(diff) > 60) stepTopTab(diff > 0 ? 1 : -1);
            touchStartX.current = null;
          }}
        >
          {mobileTab === "predictions" && leagueView === "matches" && (
            <div className="mobile-date-strip mobile-only">
              <button
                className={`mobile-date-tab ${selectedDate === null ? "active" : ""}`}
                onClick={() => setSelectedDate(null)}
              >
                ALL
              </button>
              {mobileDates.map((d) => (
                <button
                  key={d}
                  className={`mobile-date-tab ${selectedDate === d ? "active" : ""}`}
                  onClick={() => setSelectedDate(d)}
                >
                  {mobDateLabel(d)}
                </button>
              ))}
            </div>
          )}
          {/* ===== MOBILE VIEWS ===== */}
          <div className="mobile-only mobile-main-content">
            {mobileTab === "leagues" && (
              <MobileCompetitions
                leagues={leagueCounts}
                liveCounts={liveByLeague}
                allCount={Object.values(leagueCounts).reduce((a, b) => a + b, 0)}
                liveTotal={live.length}
                onSelectLeague={(slug) => {
                  setSelectedLeague(slug);
                  setTopTab("matches");
                  setMatchSub("upcoming");
                  setUpcomingFilter("predicted");
                  setLeagueView("matches");
                  setMobileTab("predictions");
                }}
                onAllGames={() => {
                  setSelectedLeague(null);
                  setTopTab("matches");
                  setMatchSub("upcoming");
                  setUpcomingFilter("predicted");
                  setLeagueView("matches");
                  setMobileTab("predictions");
                }}
              />
            )}

            {mobileTab === "predictions" && (
              <>
                <div className="mobile-mode-toggle mobile-only">
                  <button
                    className={`mobile-mode-btn ${leagueView === "matches" ? "active" : ""}`}
                    onClick={() => setLeagueView("matches")}
                  >
                    Matches
                  </button>
                  <button
                    className={`mobile-mode-btn ${leagueView === "table" ? "active" : ""}`}
                    onClick={() => setLeagueView("table")}
                  >
                    Tables
                  </button>
                </div>

                {leagueView === "table" ? (
                  <>
                    <div className="mobile-table-pills">
                      {TOP_5.map((slug) => (
                        <button
                          key={slug}
                          className={`filter-pill ${(selectedLeague || "eng.1") === slug ? "active" : ""}`}
                          onClick={() => setSelectedLeague(slug)}
                        >
                          {leagueName(slug)}
                        </button>
                      ))}
                      {specialTablePills.map((slug) => (
                        <button
                          key={slug}
                          className={`filter-pill ${(selectedLeague || "eng.1") === slug ? "active" : ""}`}
                          onClick={() => setSelectedLeague(slug)}
                        >
                          {leagueName(slug)}
                        </button>
                      ))}
                    </div>
                    <LeagueTable slug={selectedLeague || "eng.1"} fallbackFixtures={fallbackFixtures} />
                  </>
                ) : (
                  <>
                    {selectedLeague && (
                      <div className="mobile-league-header">
                        <button
                          className="mini-add"
                          onClick={() => {
                            setSelectedLeague(null);
                            setMobileTab("leagues");
                          }}
                        >
                          {"\u2190"} Leagues
                        </button>
                        <span className="mobile-league-title">{leagueName(selectedLeague)}</span>
                      </div>
                    )}

                    {!selectedLeague && (
                      <div className="upcoming-filters mobile-filters">
                        <button
                          className={`filter-pill ${upcomingFilter === "predicted" ? "active" : ""}`}
                          onClick={() => setUpcomingFilter("predicted")}
                        >
                          Predictions ({predictions.length})
                        </button>
                        <button
                          className={`filter-pill ${upcomingFilter === "all" ? "active" : ""}`}
                          onClick={() => setUpcomingFilter("all")}
                        >
                          Upcoming ({next.length})
                        </button>
                        <button
                          className={`filter-pill ${upcomingFilter === "value" ? "active" : ""}`}
                          onClick={() => setUpcomingFilter("value")}
                        >
                          +EV ({valuePredictions.length})
                        </button>
                      </div>
                    )}

                    {loading ? (
                      <div className="empty">Loading...</div>
                    ) : filtered.length === 0 ? (
                      <div className="empty">No matches match this filter.</div>
                    ) : (
                      <>
                        {!selectedLeague && upcomingFilter === "value" && (
                          <TopValueStrip predictions={filtered} onAddLeg={addLeg} />
                        )}
                        <MatchList predictions={filtered} token={token} onAddLeg={addLeg} />
                      </>
                    )}
                  </>
                )}
              </>
            )}

            {mobileTab === "live" && (
              loading ? <div className="empty">Loading...</div> : <LiveList matches={live} />
            )}

            {mobileTab === "lab" && (
              <LineupLab predictions={predictions} token={token} />
            )}

            {mobileTab === "more" && (
              <div className="mobile-more-wrap">
                {mobileMoreView === "menu" && (
                  <div className="mobile-more-menu">
                    <div className="mobile-more-user">
                      <span className="avatar">{user.name.slice(0, 1).toUpperCase()}</span>
                      <div>
                        <div className="mobile-more-name">{user.name}</div>
                        <div className="mobile-more-email">{user.email}</div>
                      </div>
                    </div>
                    <button className="mobile-more-item" onClick={() => setMobileMoreView("leaderboard")}>
                      <span>Leaderboard</span>
                      <span>{"\u203A"}</span>
                    </button>
                    <button className="mobile-more-item" onClick={() => setMobileMoreView("model")}>
                      <span>Model Performance</span>
                      <span>{"\u203A"}</span>
                    </button>
                    <button
                      className="mobile-more-item"
                      onClick={() => {
                        setTopTab("matches");
                        setMatchSub("upcoming");
                        setSelectedLeague(null);
                        setMobileTab("leagues");
                      }}
                    >
                      <span>Competitions & Leagues</span>
                      <span>{"\u203A"}</span>
                    </button>
                    <button className="mobile-more-item danger" onClick={handleLogout}>
                      <span>Log out</span>
                      <span>{"\u203A"}</span>
                    </button>
                  </div>
                )}
                {mobileMoreView === "leaderboard" && (
                  <div>
                    <div className="mobile-subhead">
                      <button className="mini-add" onClick={() => setMobileMoreView("menu")}>{"\u2190"} Back</button>
                      <span>Leaderboard</span>
                    </div>
                    <Leaderboard token={token} />
                  </div>
                )}
                {mobileMoreView === "model" && (
                  <div>
                    <div className="mobile-subhead">
                      <button className="mini-add" onClick={() => setMobileMoreView("menu")}>{"\u2190"} Back</button>
                      <span>Model Performance</span>
                    </div>
                    <ModelPerformance />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* ===== DESKTOP VIEWS ===== */}
          <div className="desktop-only">
            {topTab === "matches" && (
              <>
                <div className="match-subbar">
                  {selectedLeague ? (
                    <div className="league-view-toggle">
                      <button
                        className={`filter-pill ${leagueView === "matches" ? "active" : ""}`}
                        onClick={() => setLeagueView("matches")}
                      >
                        Matches
                      </button>
                      <button
                        className={`filter-pill ${leagueView === "table" ? "active" : ""}`}
                        onClick={() => setLeagueView("table")}
                      >
                        Table
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        className={`sub-pill ${matchSub === "live" ? "active" : ""}`}
                        onClick={() => switchMatchSub("live")}
                      >
                        Live <span className="cnt">{live.length}</span>
                      </button>
                      <button
                        className={`sub-pill ${matchSub === "upcoming" ? "active" : ""}`}
                        onClick={() => switchMatchSub("upcoming")}
                      >
                        Upcoming <span className="cnt">{next.length}</span>
                      </button>
                      <button
                        className={`sub-pill ${matchSub === "results" ? "active" : ""}`}
                        onClick={() => switchMatchSub("results")}
                      >
                        Results <span className="cnt">{results.length}</span>
                      </button>
                    </>
                  )}

                  <div className="league-summary-inline">
                    <span className="league-summary-name">{leagueLabel}</span>
                    <span className="league-summary-count">{leagueFiltered.length} games</span>
                    {!showingLeagueTableInline && (
                      <button className="mini-add" onClick={exportCsv}>Export CSV</button>
                    )}
                  </div>
                </div>

                {!selectedLeague && matchSub === "upcoming" && !showingLeagueTableInline && (
                  <div className="upcoming-filters">
                    <button
                      className={`filter-pill ${upcomingFilter === "all" ? "active" : ""}`}
                      onClick={() => setUpcomingFilter("all")}
                    >
                      All fixtures ({next.length})
                    </button>
                    <button
                      className={`filter-pill ${upcomingFilter === "predicted" ? "active" : ""}`}
                      onClick={() => setUpcomingFilter("predicted")}
                    >
                      Predicted ({predictions.length})
                    </button>
                    <button
                      className={`filter-pill ${upcomingFilter === "value" ? "active" : ""}`}
                      onClick={() => setUpcomingFilter("value")}
                    >
                      +EV Value ({valuePredictions.length})
                    </button>
                  </div>
                )}

                {!selectedLeague && matchSub !== "live" && (
                  <DateTabs dates={dates} selected={selectedDate} onSelect={setSelectedDate} />
                )}
              </>
            )}

            {topTab === "tables" && (
              <div className="league-quick-pills">
                <span className="stat-label">League:</span>
                {TOP_5.map((slug) => (
                  <button
                    key={slug}
                    className={`filter-pill ${tableLeague === slug ? "active" : ""}`}
                    onClick={() => setSelectedLeague(slug)}
                  >
                    {leagueName(slug)}
                  </button>
                ))}
                {specialTablePills.map((slug) => (
                  <button
                    key={slug}
                    className={`filter-pill ${tableLeague === slug ? "active" : ""}`}
                    onClick={() => setSelectedLeague(slug)}
                  >
                    {leagueName(slug)}
                  </button>
                ))}
                {selectedLeague && !TOP_5.includes(selectedLeague) && !specialTablePills.includes(selectedLeague) && (
                  <button className="filter-pill active">{leagueName(selectedLeague)}</button>
                )}
              </div>
            )}

            <div key={`${topTab}-${matchSub}-${upcomingFilter}-${leagueView}-${slideKey}`} className={`slide-pane slide-${slideDir}`}>
              {topTab === "leaderboard" ? (
                <Leaderboard token={token} />
              ) : topTab === "model" ? (
                <ModelPerformance />
              ) : topTab === "tables" ? (
                <LeagueTable slug={tableLeague} fallbackFixtures={fallbackFixtures} />
              ) : topTab === "lineup" ? (
                <LineupLab predictions={predictions} token={token} />
              ) : showingLeagueTableInline ? (
                <LeagueTable slug={selectedLeague as string} fallbackFixtures={fallbackFixtures} />
              ) : loading ? (
                <div className="empty">Loading...</div>
              ) : matchSub === "live" ? (
                <LiveList matches={filtered} />
              ) : matchSub === "upcoming" ? (
                <>
                  {upcomingFilter === "value" && !selectedLeague && (
                    <TopValueStrip predictions={filtered} onAddLeg={addLeg} />
                  )}
                  {filtered.length === 0 ? (
                    <div className="empty">No matches match this filter.</div>
                  ) : (
                    <MatchList predictions={filtered} token={token} onAddLeg={addLeg} />
                  )}
                </>
              ) : filtered.length === 0 ? (
                <div className="empty">No results match this filter.</div>
              ) : (
                <ResultsList results={filtered} />
              )}
            </div>
          </div>
        </main>
      </div>

      {/* Mobile bottom nav */}
      <div className="mobile-only">
        <MobileBottomNav active={mobileTab} liveCount={live.length} onSelect={handleMobileTab} />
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
