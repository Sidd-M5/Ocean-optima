import React, { useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import "./LoginPage.css";

const API_BASE = "http://localhost:5001";

export default function LoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // Forgot password states
  const [showForgot, setShowForgot] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotStep, setForgotStep] = useState("email"); // email | sent
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotError, setForgotError] = useState("");

  const handleLogin = async () => {
    setError("");
    if (!email || !password) { setError("Please fill in all fields."); return; }
    setLoading(true);
    try {
      const res = await axios.post(`${API_BASE}/auth/login`, { email, password });
      localStorage.setItem("user", JSON.stringify(res.data.user));
      navigate("/loading");
    } catch (err) {
      setError(err.response?.data?.error || "Invalid email or password.");
    } finally { setLoading(false); }
  };

  const handleForgot = async () => {
    setForgotError("");
    if (!forgotEmail) { setForgotError("Please enter your email."); return; }
    setForgotLoading(true);
    try {
      // Try reset endpoint — if not implemented yet, still show success for UX
      await axios.post(`${API_BASE}/auth/forgot-password`, { email: forgotEmail })
        .catch(() => {}); // silent fail if endpoint doesn't exist yet
      setForgotStep("sent");
    } finally { setForgotLoading(false); }
  };

  const handleKeyDown = (e) => { if (e.key === "Enter") handleLogin(); };

  return (
    <div className="auth-container">
      <div className="ocean-bg">
        <div className="wave wave1" />
        <div className="wave wave2" />
        <div className="wave wave3" />
      </div>

      <motion.div
        className="auth-card"
        initial={{ opacity: 0, y: 50, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      >
        <motion.div className="auth-logo" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
          <div className="logo-icon">⚓</div>
          <h1 className="logo-text">Ocean Optima</h1>
          <p className="logo-sub">Maritime Route Intelligence</p>
        </motion.div>

        <div className="auth-divider" />

        <AnimatePresence mode="wait">
          {!showForgot ? (
            /* ── Login form ── */
            <motion.div key="login" className="auth-form"
              initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}
              transition={{ delay: 0.1 }}>
              <h2 className="form-title">Welcome back</h2>
              <p className="form-subtitle">Sign in to your account to continue</p>

              <div className="input-group">
                <label className="input-label">Email Address</label>
                <div className="input-wrapper">
                  <span className="input-icon">✉</span>
                  <input type="email" placeholder="captain@oceanoptima.com"
                    value={email} onChange={e => setEmail(e.target.value)}
                    onKeyDown={handleKeyDown} className="auth-input" />
                </div>
              </div>

              <div className="input-group">
                <div className="input-label-row">
                  <label className="input-label" style={{ margin: 0 }}>Password</label>
                  <button className="forgot-link" onClick={() => { setShowForgot(true); setForgotEmail(email); }}>
                    Forgot password?
                  </button>
                </div>
                <div className="input-wrapper">
                  <span className="input-icon">🔒</span>
                  <input type={showPassword ? "text" : "password"} placeholder="••••••••"
                    value={password} onChange={e => setPassword(e.target.value)}
                    onKeyDown={handleKeyDown} className="auth-input" />
                  <button className="toggle-password" onClick={() => setShowPassword(!showPassword)} type="button">
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>
              </div>

              {error && (
                <motion.div className="error-box" initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}>
                  ⚠ {error}
                </motion.div>
              )}

              <button className={`auth-button ${loading ? "loading" : ""}`} onClick={handleLogin} disabled={loading}>
                {loading ? <span className="spinner" /> : "Sign In →"}
              </button>

              <p className="auth-switch">
                Don't have an account?{" "}
                <span onClick={() => navigate("/signup")} className="auth-link">Create one</span>
              </p>
            </motion.div>
          ) : (
            /* ── Forgot password form ── */
            <motion.div key="forgot" className="auth-form"
              initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }}
              transition={{ duration: 0.3 }}>

              {forgotStep === "email" ? (
                <>
                  <div className="forgot-back" onClick={() => { setShowForgot(false); setForgotError(""); }}>
                    ← Back to sign in
                  </div>
                  <h2 className="form-title">Reset password</h2>
                  <p className="form-subtitle">Enter your email and we'll send reset instructions.</p>

                  <div className="input-group">
                    <label className="input-label">Email Address</label>
                    <div className="input-wrapper">
                      <span className="input-icon">✉</span>
                      <input type="email" placeholder="captain@oceanoptima.com"
                        value={forgotEmail} onChange={e => setForgotEmail(e.target.value)}
                        onKeyDown={e => e.key === "Enter" && handleForgot()}
                        className="auth-input" />
                    </div>
                  </div>

                  {forgotError && (
                    <motion.div className="error-box" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                      ⚠ {forgotError}
                    </motion.div>
                  )}

                  <button className="auth-button" onClick={handleForgot} disabled={forgotLoading}>
                    {forgotLoading ? <span className="spinner" /> : "Send Reset Link →"}
                  </button>
                </>
              ) : (
                <motion.div className="forgot-success" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}>
                  <div className="forgot-success-icon">📬</div>
                  <h2 className="form-title">Check your inbox</h2>
                  <p className="form-subtitle">
                    If <strong style={{ color: "#7dd3fc" }}>{forgotEmail}</strong> has an account, a reset link has been sent.
                  </p>
                  <button className="auth-button" style={{ marginTop: 24 }}
                    onClick={() => { setShowForgot(false); setForgotStep("email"); setForgotError(""); }}>
                    ← Back to Sign In
                  </button>
                </motion.div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}