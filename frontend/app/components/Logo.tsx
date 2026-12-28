"use client";

export default function Logo({
  size = 36,
  showText = true,
  subtitle = true,
}: { size?: number; showText?: boolean; subtitle?: boolean }) {
  return (
    <div className="brand">
      <svg width={size} height={size} viewBox="0 0 48 48" role="img" aria-label="GoalCast logo">
        <defs>
          <linearGradient id="gc-bg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#18e65a" />
            <stop offset="100%" stopColor="#00963f" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="44" height="44" rx="12" fill="url(#gc-bg)" />
        <rect x="8" y="8" width="32" height="32" rx="4" fill="none" stroke="#fff" strokeOpacity=".92" strokeWidth="2" />
        <line x1="24" y1="8" x2="24" y2="40" stroke="#fff" strokeOpacity=".75" strokeWidth="1.5" />
        <circle cx="24" cy="24" r="6.2" fill="none" stroke="#fff" strokeOpacity=".9" strokeWidth="1.6" />
        <circle cx="24" cy="24" r="2.4" fill="#fff" />
        <path d="M8 15h7M8 33h7M33 15h7M33 33h7" stroke="#fff" strokeOpacity=".65" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
      {showText && (
        <div className="brand-text">
          <div className="brand-name">Goal<span>Cast</span></div>
          {subtitle && <div className="brand-sub">SOCCER PREDICTIONS</div>}
        </div>
      )}
    </div>
  );
}
