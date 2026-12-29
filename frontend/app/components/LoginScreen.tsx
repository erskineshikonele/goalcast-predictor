"use client";
import { useState, type FormEvent } from "react";
import Logo from "./Logo";

const API = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8765";

type AuthUser = { id?: number; name: string; email: string };
type AuthPayload = { token: string; user: AuthUser };

export default function LoginScreen({
  onLogin,
}: {
  onLogin: (payload: AuthPayload) => void;
}) {
  const [mode, setMode] = useState<"login" | "register" | "forgot">("login");
  const [slideDir, setSlideDir] = useState<"left" | "right">("left");
  const [slideKey, setSlideKey] = useState(0);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);

  const goMode = (next: "login" | "register" | "forgot") => {
    const order = { login: 0, register: 1, forgot: 2 };
    setSlideDir(order[next] >= order[mode] ? "left" : "right");
    setSlideKey((k) => k + 1);
    setMode(next);
    setError("");
    setInfo("");
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setInfo("");

    if (!email.includes("@")) {
      setError("Enter a valid email address.");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    if (mode === "register" && !name.trim()) {
      setError("Enter your name.");
      return;
    }

    setBusy(true);
    try {
      const endpoint = mode === "register" ? "/auth/register" : "/auth/login";
      const body =
        mode === "register"
          ? { name: name.trim(), email: email.trim(), password }
          : { email: email.trim(), password };

      const res = await fetch(`${API}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.detail || "Authentication failed.");
        return;
      }
      onLogin({ token: data.access_token, user: data.user });
    } catch {
      setError("Server is waking up or unreachable. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  };

  const submitForgot = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setInfo("");
    if (!email.includes("@")) {
      setError("Enter a valid email address.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`${API}/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.detail || "Could not send reset email.");
        return;
      }
      setInfo(
        data.message ||
          "If that email exists, a password reset link has been sent. Check your inbox."
      );
    } catch {
      setError("Server is waking up or unreachable. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-shell">
        <section className="login-brand-panel">
          <Logo size={58} />
          <div>
            <h1>
              Every match.
              <br />
              <span>Clearer.</span>
            </h1>
            <p className="login-lead">
              Soccer-only predictions, live scores, and model probabilities across
              the world&apos;s biggest leagues.
            </p>
          </div>
          <div className="login-features">
            <div><b>Live</b> in-play scores and clocks</div>
            <div><b>Next</b> fixtures with kickoff times</div>
            <div><b>1X2 / BTTS / Over 2.5</b> probabilities</div>
            <div><b>Top scorelines</b> from Dixon-Coles</div>
          </div>
        </section>

        <section className="login-card">
          <div className="login-card-head">
            <div className="login-tabs">
              <button
                type="button"
                className={mode === "login" ? "login-tab active" : "login-tab"}
                onClick={() => goMode("login")}
              >
                Sign in
              </button>
              <button
                type="button"
                className={mode === "register" ? "login-tab active" : "login-tab"}
                onClick={() => goMode("register")}
              >
                Create account
              </button>
            </div>

            <div key={`${mode}-${slideKey}`} className={`slide-pane slide-${slideDir}`}>
              <h2>
                {mode === "login"
                  ? "Welcome back"
                  : mode === "register"
                  ? "Join GoalCast"
                  : "Reset password"}
              </h2>
              <p className="login-sub">
                {mode === "login"
                  ? "Sign in to see today's predictions."
                  : mode === "register"
                  ? "Create an account to access GoalCast."
                  : "Enter your email and we will send you a reset link."}
              </p>

              {mode === "forgot" ? (
                <form onSubmit={submitForgot} className="login-form" style={{ marginTop: 16 }}>
                  <label className="field">
                    <span>Email</span>
                    <input
                      className="input"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      autoComplete="email"
                    />
                  </label>

                  {error && <div className="login-error">{error}</div>}
                  {info && <div className="login-info">{info}</div>}

                  <button className="btn-primary" type="submit" disabled={busy}>
                    {busy ? "Sending..." : "Send reset link"}
                  </button>

                  <button
                    className="btn-ghost"
                    type="button"
                    onClick={() => goMode("login")}
                  >
                    Back to sign in
                  </button>
                </form>
              ) : (
                <form onSubmit={submit} className="login-form" style={{ marginTop: 16 }}>
                  {mode === "register" && (
                    <label className="field">
                      <span>Name</span>
                      <input
                        className="input"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Your name"
                        autoComplete="name"
                      />
                    </label>
                  )}

                  <label className="field">
                    <span>Email</span>
                    <input
                      className="input"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      autoComplete="email"
                    />
                  </label>

                  <label className="field">
                    <span>Password</span>
                    <input
                      className="input"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="********"
                      autoComplete={mode === "login" ? "current-password" : "new-password"}
                    />
                  </label>

                  {mode === "login" && (
                    <div className="forgot-row">
                      <button
                        type="button"
                        className="forgot-link"
                        onClick={() => goMode("forgot")}
                      >
                        Forgot password?
                      </button>
                    </div>
                  )}

                  {error && <div className="login-error">{error}</div>}

                  <button className="btn-primary" type="submit" disabled={busy}>
                    {busy ? "Please wait..." : mode === "login" ? "Sign in" : "Create account"}
                  </button>
                </form>
              )}
            </div>
          </div>

          <div className="login-foot">
            Passwords are securely hashed with bcrypt and never stored in plain text.
          </div>
        </section>
      </div>
    </div>
  );
}
