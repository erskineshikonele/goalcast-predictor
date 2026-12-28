"use client";

export default function ProbabilityBar({
  label, value, color,
}: { label: string; value: number; color: string }) {
  return (
    <div className="pbar">
      <div className="pbar-head">
        <span>{label}</span>
        <span className="pbar-val">{(value * 100).toFixed(1)}%</span>
      </div>
      <div className="pbar-track">
        <div className="pbar-fill" style={{ width: `${value * 100}%`, background: color }} />
      </div>
    </div>
  );
}
