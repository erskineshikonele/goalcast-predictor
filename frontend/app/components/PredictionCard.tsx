export default function PredictionCard({ p }: { p: any }) {
  const bar = (label: string, val: number, color: string) => (
    <div style={{ margin: "4px 0" }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
        <span>{label}</span><span>{(val * 100).toFixed(1)}%</span>
      </div>
      <div style={{ background: "#eee", height: 8, borderRadius: 4 }}>
        <div style={{ width: `${val * 100}%`, background: color, height: 8, borderRadius: 4 }} />
      </div>
    </div>
  );

  return (
    <div style={{ border: "1px solid #ddd", borderRadius: 10, padding: 16, margin: "12px 0" }}>
      <div style={{ fontSize: 12, color: "#888" }}>{p.league} ? {p.date}</div>
      <h3 style={{ margin: "4px 0 12px" }}>{p.home} vs {p.away}</h3>
      {bar("Home win", p.p_home, "#2563eb")}
      {bar("Draw", p.p_draw, "#9ca3af")}
      {bar("Away win", p.p_away, "#dc2626")}
      <div style={{ display: "flex", gap: 24, marginTop: 12, fontSize: 13 }}>
        <span>Over 2.5: <b>{(p.p_over25 * 100).toFixed(0)}%</b></span>
        <span>BTTS: <b>{(p.p_btts * 100).toFixed(0)}%</b></span>
      </div>
      <div style={{ marginTop: 8, fontSize: 13 }}>
        Top scores: {p.top_scores.slice(0, 3).map((s: any) =>
          `${s.score} (${(s.p * 100).toFixed(0)}%)`).join(" ? ")}
      </div>
    </div>
  );
}
