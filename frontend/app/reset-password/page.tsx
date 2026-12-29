"use client";
import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import Logo from "../components/Logo";

const API = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8765";

export default function ResetPasswordPage() {
  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const t = params.get("token") || "";
    setToken(t);
    if (!t) setError("Missing reset token in the link.");
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`${API}/auth/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.detail || "Could not reset password.");
        return;
      }
      setDone(true);
    } catch {
      setError("Could not reach the server. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-shell" style={{ gridTemplateColumns: "1fr", maxWidth: 520 }}>
        <section className="login-card">
          <div style={{ marginBottom: 18 }}>
            <Logo size={44} />
          </div>
          <h2>{done ? "Password updated" : "Choose a new password"}</h2>

          {done ? (
            <>
              <p className="login-sub" style={{ marginBottom: 20 }}>
                Your password has been reset successfully. You can now sign in.
              </p>
              <Link href="/" className="btn-primary" style={{ textAlign: "center", display: "block" }}>
                Go to sign in
              </Link>
            </>
          ) : (
            <form onSubmit={submit} className="login-form" style={{ marginTop: 16 }}>
              <label className="field">
                <span>New password</span>
                <input
                  className="input"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                />
              </label>
              <label className="field">
                <span>Confirm password</span>
                <input
                  className="input"
                  type="password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder="Repeat new password"
                />
              </label>

              {error && <div className="login-error">{error}</div>}

              <button className="btn-primary" type="submit" disabled={busy || !token}>
                {busy ? "Updating..." : "Update password"}
              </button>

              <Link href="/" className="btn-ghost" style={{ textAlign: "center", display: "block" }}>
                Back to sign in
              </Link>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
