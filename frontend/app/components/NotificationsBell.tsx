"use client";
import { useCallback, useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8765";
const SEEN_KEY = "goalcast_notif_seen_ids";

function readSeen(): Set<string> {
  try {
    const raw = localStorage.getItem(SEEN_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

function writeSeen(ids: Set<string>) {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(Array.from(ids).slice(-200)));
  } catch {}
}

export default function NotificationsBell({ token }: { token: string | null }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<any[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(false);
  const [digestMsg, setDigestMsg] = useState("");

  const load = useCallback(
    async (showSpinner = false, markSeen = false): Promise<void> => {
      if (!token) return;
      if (showSpinner) setLoading(true);
      try {
        const r = await fetch(`${API}/notifications`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!r.ok) return;
        const d = await r.json();
        const list: any[] = d.items || [];
        setItems(list);

        const seen = readSeen();
        if (markSeen) {
          list.forEach((x: any) => seen.add(String(x.id)));
          writeSeen(seen);
          setUnread(0);
        } else {
          const newCount = list.filter((x: any) => !seen.has(String(x.id))).length;
          setUnread(newCount);
        }
      } catch {
      } finally {
        if (showSpinner) setLoading(false);
      }
    },
    [token]
  );

  useEffect(() => {
    if (!token) return;
    void load(false, false);
    const id = setInterval(() => void load(false, false), 60000);
    return () => clearInterval(id);
  }, [token, load]);

  const toggleOpen = () => {
    const next = !open;
    setOpen(next);
    if (next) {
      void load(true, true);
    }
  };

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
      <button className="notif-btn" onClick={toggleOpen} title="Alerts">
        Bell {unread > 0 && <span className="notif-dot">{unread}</span>}
      </button>
      {open && (
        <div className="notif-panel">
          <div className="notif-head">
            <b>Alerts & Picks</b>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <button
                className="slip-clear"
                onClick={() => void load(true, false)}
                disabled={loading}
              >
                {loading ? "..." : "Refresh"}
              </button>
              <button className="slip-clear" onClick={() => setOpen(false)}>
                Close
              </button>
            </div>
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
