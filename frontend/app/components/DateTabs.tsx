"use client";

function labelFor(d: string) {
  const today = new Date();
  const dt = new Date(d + "T00:00:00");
  const t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const t1 = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());
  const diff = Math.round((t1.getTime() - t0.getTime()) / 86400000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  return dt.toLocaleDateString("en-US", { month: "short", day: "numeric" }).toUpperCase();
}

export default function DateTabs({
  dates,
  selected,
  onSelect,
}: {
  dates: string[];
  selected: string | null;
  onSelect: (d: string | null) => void;
}) {
  return (
    <div
      className="date-tabs"
      onTouchStart={(e) => e.stopPropagation()}
      onTouchEnd={(e) => e.stopPropagation()}
    >
      <button className={`date-tab ${selected === null ? "active" : ""}`} onClick={() => onSelect(null)}>
        All
      </button>
      {dates.map((d) => (
        <button
          key={d}
          className={`date-tab ${selected === d ? "active" : ""}`}
          onClick={() => onSelect(d)}
        >
          {labelFor(d)}
        </button>
      ))}
    </div>
  );
}
