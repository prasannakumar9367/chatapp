import React, { useState, useRef } from "react";
import { API_BASE } from "./config";
import "./App.css";

const STEP = { IDLE: "idle", CHECKING: "checking", READY: "ready" };

function Login({ onLogin }) {
  const [email, setEmail]             = useState("");
  const [displayName, setDisplayName] = useState("");
  const [step, setStep]               = useState(STEP.IDLE);
  const [isExisting, setIsExisting]   = useState(false);
  const [loading, setLoading]         = useState(false);
  const [error, setError]             = useState("");
  const nameInputRef = useRef(null);

  const checkEmail = async () => {
    setError("");
    const em = email.trim().toLowerCase();
    if (!em || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) {
      setError("Enter a valid email address.");
      return;
    }
    setStep(STEP.CHECKING);
    try {
      const res  = await fetch(`${API_BASE}/lookup?email=${encodeURIComponent(em)}`);
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.exists) {
        // Existing user — pre-fill name, but they can edit it
        setDisplayName(data.display_name);
        setIsExisting(true);
      } else {
        // New user — blank name field
        setDisplayName("");
        setIsExisting(false);
      }
      setStep(STEP.READY);
      setTimeout(() => nameInputRef.current?.focus(), 50);
    } catch {
      setError("Cannot reach the server. Make sure the backend is running.");
      setStep(STEP.IDLE);
    }
  };

  const handleEmailKeyDown = (e) => {
    if (e.key === "Enter") { e.preventDefault(); checkEmail(); }
  };

  const submit = async () => {
    setError("");
    const em   = email.trim().toLowerCase();
    const name = displayName.trim();
    if (!em || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) {
      setError("Enter a valid email address.");
      return;
    }
    if (name.length < 1) {
      setError("Enter a display name.");
      return;
    }
    if (name.length > 80) {
      setError("Display name must be under 80 characters.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: em, display_name: name }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg =
          (Array.isArray(data.detail) && data.detail[0]?.msg) ||
          data.detail || "Could not sign in";
        throw new Error(typeof msg === "string" ? msg : JSON.stringify(msg));
      }
      onLogin({ email: data.email, displayName: data.display_name });
    } catch (e) {
      const msg = e?.message || "";
      setError(
        msg === "Failed to fetch" || msg.includes("NetworkError")
          ? "Cannot reach the API. Start the backend on port 8000."
          : msg || "Sign-in failed."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleNameKeyDown = (e) => {
    if (e.key === "Enter") { e.preventDefault(); submit(); }
  };

  const resetEmail = () => {
    setStep(STEP.IDLE);
    setDisplayName("");
    setIsExisting(false);
    setError("");
  };

  return (
    <div className="login-page">
      <div className="login-card">
        <h1 className="login-title">Chat</h1>

        <p className="login-sub">
          {step === STEP.READY
            ? isExisting
              ? "Welcome back! Confirm or edit your name, then continue."
              : "New here! Choose a display name to get started."
            : "Enter your email to continue."}
        </p>

        {/* ── Email ── */}
        <label className="login-label" htmlFor="email">Email</label>
        <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
          <input
            id="email"
            className="login-input"
            style={{ flex: 1 }}
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (step !== STEP.IDLE) resetEmail();
            }}
            onBlur={checkEmail}
            onKeyDown={handleEmailKeyDown}
            disabled={step === STEP.READY || step === STEP.CHECKING}
          />
          {step === STEP.READY && (
            <button
              type="button"
              onClick={resetEmail}
              title="Change email"
              style={{
                background: "none",
                border: "none",
                cursor: "pointer",
                fontSize: "18px",
                opacity: 0.55,
                flexShrink: 0,
              }}
            >
              ✕
            </button>
          )}
        </div>

        {step === STEP.CHECKING && (
          <p style={{ fontSize: "13px", color: "#888", margin: "6px 0 0" }}>
            Checking account…
          </p>
        )}

        {/* ── Display name — shown after lookup ── */}
        {step === STEP.READY && (
          <>
            <label
              className="login-label"
              htmlFor="displayName"
              style={{ marginTop: "14px" }}
            >
              Display name
              {isExisting && (
                <span style={{ fontWeight: 400, fontSize: "12px", color: "#888", marginLeft: "6px" }}>
                  (you can edit this)
                </span>
              )}
            </label>
            <input
              id="displayName"
              ref={nameInputRef}
              className="login-input"
              type="text"
              autoComplete="nickname"
              placeholder="e.g. Alex"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              onKeyDown={handleNameKeyDown}
            />

            <button
              className="login-btn"
              type="button"
              onClick={submit}
              disabled={loading}
            >
              {loading
                ? "Signing in…"
                : isExisting
                ? "Continue"
                : "Create account & continue"}
            </button>
          </>
        )}

        {/* ── Initial state — just email + Continue ── */}
        {step === STEP.IDLE && (
          <button
            className="login-btn"
            type="button"
            onClick={checkEmail}
          >
            Continue
          </button>
        )}

        {error && <p className="login-error">{error}</p>}
      </div>
    </div>
  );
}

export default Login;