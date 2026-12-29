"use client";
import { useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8765";

export default function NotificationsBell({ token }: { token: string | null }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<any[]>([]);
  const [digestMsg, setDigestMsg] = useState("");

  const load = () => {
    if (!token) return;
    fetch(`${API}/notifications`, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => r.json())
      .then((d) => setItems(d.items || []))
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, [token]);

  const sendDigest = async () => {
    if (!token) return;
    setDigestMsg("Sending...");
    try {
      const res = await fetch(`${API}/notifications/email-digest`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({}),
      });
      const d = await res.json();
      setDigestMsg(d.sent ? "Digest sent to your email" : "Could not send digest");
    } catch {
      setDigestMsg("Server busy, try again");
    }
  };

  return (
    <div className="notif-wrap">
      <button className="notif-btn" onClick={() => setOpen(!open)} title="Alerts">
        Bell {items.length > 0 && <span className="notif-dot">{items.length}</span>}
      </button>
      {open && (
        <div className="notif-panel">
          <div className="notif-head">
            <b>Alerts & Picks</b>
            <button className="slip-clear" onClick={() => setOpen(false)}>Close</button>
          </div>
          <div className="notif-list">
            {items.length === 0 && <div className="notif-empty">No alerts yet.</div>}
            {items.map((n) => (
              <div key={n.id} className="notif-item">
                <div className="notif-title">{n.title}</div>
                <div className="notif-body">{n.body}</div>
              </div>
            ))}
          </div>
          <button className="btn-primary notif-digest" onClick={sendDigest}>
            Email me top picks digest
          </button>
          {digestMsg && <div className="slip-msg">{digestMsg}</div>}
        </div>
      )}
    </div>
  );
}
