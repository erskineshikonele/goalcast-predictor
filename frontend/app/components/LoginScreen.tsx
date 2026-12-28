"use client";
import { useState, type FormEvent } from "react";
import Logo from "./Logo";

export default function LoginScreen({
  onLogin,
}: {
  onLogin: (user: { name: string; email: string }) => void;
}) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError("");

    if (!email.includes("@")) {
      setError("Enter a valid email address.");
      return;
    }
    if (password.length < 4) {
      setError("Password must be at least 4 characters.");
      return;
    }
    if (mode === "register" && !name.trim()) {
      setError("Enter your name.");
      return;
    }

    const displayName =
      mode === "register" ? name.trim() : email.split("@")[0];

    onLogin({ name: displayName, email: email.trim().toLowerCase() });
  };

  const demo = () => {
    onLogin({ name: "Demo Analyst", email: "demo@goalcast.app" });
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
              Soccer-only predictions, live scores, and model probabilities
              across the world&apos;s biggest leagues.
            </p>
          </div>
          <div className="login-features">
            <div>
              <b>Live</b> in-play scores and clocks
            </div>
            <div>
              <b>Next</b> fixtures with kickoff times
            </div>
            <div>
              <b>1X2 / BTTS / Over 2.5</b> probabilities
            </div>
            <div>
              <b>Top scorelines</b> from Dixon-Coles
            </div>
          </div>
        </section>

        <section className="login-card">
          <div className="login-card-head">
            <div className="login-tabs">
              <button
                type="button"
                className={mode === "login" ? "login-tab active" : "login-tab"}
                onClick={() => {
                  setMode("login");
                  setError("");
                }}
              >
                Sign in
              </button>
              <button
                type="button"
                className={
                  mode === "register" ? "login-tab active" : "login-tab"
                }
                onClick={() => {
                  setMode("register");
                  setError("");
                }}
              >
                Create account
              </button>
            </div>

            <h2>{mode === "login" ? "Welcome back" : "Join GoalCast"}</h2>
            <p className="login-sub">
              {mode === "login"
                ? "Sign in to see today's predictions."
                : "Create a local account to personalise your view."}
            </p>
          </div>

          <form onSubmit={submit} className="login-form">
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
                autoComplete={
                  mode === "login" ? "current-password" : "new-password"
                }
              />
            </label>

            {error && <div className="login-error">{error}</div>}

            <button className="btn-primary" type="submit">
              {mode === "login" ? "Sign in" : "Create account"}
            </button>

            <button className="btn-ghost" type="button" onClick={demo}>
              Continue with demo account
            </button>

            <div className="login-foot">
              Demo authentication - this account stays in your browser only.
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
