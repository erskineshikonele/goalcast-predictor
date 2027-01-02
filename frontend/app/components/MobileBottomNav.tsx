"use client";

type Tab = "predictions" | "live" | "lab" | "leagues" | "more";

export default function MobileBottomNav({
  active,
  liveCount,
  onSelect,
}: {
  active: Tab;
  liveCount: number;
  onSelect: (tab: Tab) => void;
}) {
  const items: { id: Tab; label: string; icon: React.ReactNode }[] = [
    {
      id: "predictions",
      label: "Predictions",
      icon: (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 3v4M12 17v4M3 12h4M17 12h4" />
          <circle cx="12" cy="12" r="2.5" />
        </svg>
      ),
    },
    {
      id: "live",
      label: "Live",
      icon: (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <circle cx="12" cy="12" r="2.5" fill="currentColor" />
          <path d="M7.5 7.5a6.5 6.5 0 0 0 0 9M16.5 7.5a6.5 6.5 0 0 1 0 9" />
          <path d="M4.5 4.5a10.5 10.5 0 0 0 0 15M19.5 4.5a10.5 10.5 0 0 1 0 15" />
        </svg>
      ),
    },
    {
      id: "lab",
      label: "Lab",
      icon: (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path d="M12 4v16M3 12h18" />
          <circle cx="7.5" cy="8" r="1.2" fill="currentColor" />
          <circle cx="16.5" cy="16" r="1.2" fill="currentColor" />
        </svg>
      ),
    },
    {
      id: "leagues",
      label: "Leagues",
      icon: (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M7 4h10v5a5 5 0 0 1-10 0V4z" />
          <path d="M5 5H3v3a3 3 0 0 0 3 3M19 5h2v3a3 3 0 0 1-3 3" />
          <path d="M12 14v4M8 21h8" />
        </svg>
      ),
    },
    {
      id: "more",
      label: "More",
      icon: (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <circle cx="12" cy="8" r="3.2" />
          <path d="M5 20a7 7 0 0 1 14 0" />
        </svg>
      ),
    },
  ];

  return (
    <nav className="mobile-bottom-nav">
      {items.map((it) => (
        <button
          key={it.id}
          className={`mobile-nav-item ${active === it.id ? "active" : ""}`}
          onClick={() => onSelect(it.id)}
        >
          <span className="mobile-nav-icon">
            {it.icon}
            {it.id === "live" && liveCount > 0 && (
              <span className="mobile-live-badge">{liveCount}</span>
            )}
          </span>
          <span className="mobile-nav-label">{it.label}</span>
        </button>
      ))}
    </nav>
  );
}
