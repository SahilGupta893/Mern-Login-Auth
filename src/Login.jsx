import React, { useEffect, useRef, useState } from "react";
import "./Login.css";

/* ─────────────────────────────────────────────────────────────
   6-BOX OTP INPUT — auto-advance, backspace, paste, arrow keys
───────────────────────────────────────────────────────────── */
function OtpBoxes({ value, onChange, hasError }) {
  // Must call all hooks at top level — create 6 refs
  const r0 = useRef(null); const r1 = useRef(null);
  const r2 = useRef(null); const r3 = useRef(null);
  const r4 = useRef(null); const r5 = useRef(null);
  const refs = [r0, r1, r2, r3, r4, r5];

  const digits = Array.from({ length: 6 }, (_, i) => value[i] || "");

  const focus = (i) => { if (i >= 0 && i < 6) refs[i].current?.focus(); };

  const handleChange = (i, e) => {
    const char = e.target.value.replace(/\D/g, "").slice(-1);
    if (!char) return;
    const arr = [...digits]; arr[i] = char;
    onChange(arr.join(""));
    if (i < 5) focus(i + 1);
  };

  const handleKeyDown = (i, e) => {
    if (e.key === "Backspace") {
      e.preventDefault();
      const arr = [...digits];
      if (arr[i]) { arr[i] = ""; onChange(arr.join("")); }
      else if (i > 0) { arr[i - 1] = ""; onChange(arr.join("")); focus(i - 1); }
    }
    if (e.key === "ArrowLeft")  { e.preventDefault(); focus(i - 1); }
    if (e.key === "ArrowRight") { e.preventDefault(); focus(i + 1); }
  };

  const handlePaste = (e) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    onChange(pasted);
    focus(Math.min(pasted.length, 5));
  };

  return (
    <div className="otp-boxes" onPaste={handlePaste}>
      {digits.map((d, i) => (
        <input
          key={i}
          ref={refs[i]}
          type="text"
          inputMode="numeric"
          maxLength={1}
          value={d}
          autoComplete={i === 0 ? "one-time-code" : "off"}
          className={`otp-box${d ? " filled" : ""}${hasError ? " otp-err" : ""}`}
          onChange={(e) => handleChange(i, e)}
          onKeyDown={(e) => handleKeyDown(i, e)}
          onFocus={(e) => e.target.select()}
        />
      ))}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────
   MAIN LOGIN COMPONENT
───────────────────────────────────────────────────────────── */
function Login({ onSwitchToRegister, onLoginSuccess }) {
  const [tab, setTab] = useState("password");

  // Password fields
  const [email, setEmail] = useState(() =>
    localStorage.getItem("rememberMe") === "true"
      ? localStorage.getItem("savedEmail") || ""
      : ""
  );
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(
    () => localStorage.getItem("rememberMe") === "true"
  );

  // OTP fields
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpMsg, setOtpMsg] = useState("");
  const [countdown, setCountdown] = useState(0);

  // Shared
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [fe, setFe] = useState({}); // field errors

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const phoneRegex = /^[0-9]{10}$/;

  // Countdown for OTP resend
  useEffect(() => {
    if (countdown <= 0) return;
    const id = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [countdown]);

  const switchTab = (t) => {
    setTab(t); setError(""); setFe({});
    setOtpSent(false); setOtp(""); setOtpMsg(""); setCountdown(0);
  };

  const addFe = (k, msg) => setFe((p) => ({ ...p, [k]: msg }));
  const clrFe = (k) => setFe((p) => { const n = { ...p }; delete n[k]; return n; });

  /* ── Send OTP ────────────────────────────────────────────── */
  const sendOtp = async () => {
    setError(""); clrFe("phone"); setOtpMsg("");
    if (!phone)              { addFe("phone", "Phone number is required"); return; }
    if (!phoneRegex.test(phone)) { addFe("phone", "Enter a valid 10-digit number"); return; }

    setLoading(true);
    try {
      const res  = await fetch("http://localhost:8000/api/auth/request-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "OTP request failed");
      setOtpSent(true);
      setOtp("");
      setOtpMsg(data.message || "OTP sent to your phone. Please check your messages.");
      setCountdown(60);
    } catch (e) {
      setError(e.message || "Network error. Is the backend running on port 8000?");
    } finally {
      setLoading(false);
    }
  };

  /* ── Form submit ─────────────────────────────────────────── */
  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(""); setFe({});

    /* PASSWORD LOGIN */
    if (tab === "password") {
      let ok = true;
      if (!email)                   { addFe("email",    "Email is required"); ok = false; }
      else if (!emailRegex.test(email)) { addFe("email", "Enter a valid email address"); ok = false; }
      if (!password)                { addFe("password", "Password is required"); ok = false; }
      else if (password.length < 8) { addFe("password", "Must be at least 8 characters"); ok = false; }
      if (!ok) return;

      setLoading(true);
      try {
        const res = await fetch("http://localhost:8000/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password }),
        });
        const ct = res.headers.get("content-type") || "";
        if (!ct.includes("application/json"))
          throw new Error("Server error — check if backend is running.");
        const data = await res.json();
        if (!res.ok)    throw new Error(data.message || data.error || "Login failed");
        if (!data.token) throw new Error("No token received from server");

        localStorage.setItem("token", data.token);
        if (rememberMe) {
          localStorage.setItem("rememberMe", "true");
          localStorage.setItem("savedEmail", email);
        } else {
          localStorage.removeItem("rememberMe");
          localStorage.removeItem("savedEmail");
        }

        onLoginSuccess?.({
          email:     data.user?.email || email,
          token:     data.token,
          firstName: data.user?.firstName,
          lastName:  data.user?.lastName,
          id:        data.user?.id || data.user?._id,
          lastLogin: data.user?.lastLogin,
          role:      data.user?.role,
        });
      } catch (e) {
        setError(e.message);
      } finally {
        setLoading(false);
      }
      return;
    }

    /* OTP LOGIN */
    if (!otpSent)       { setError("Please request an OTP first before signing in."); return; }
    let ok = true;
    if (!phone)         { addFe("phone", "Phone number is required"); ok = false; }
    if (otp.length < 6) { addFe("otp",   "Enter the complete 6-digit OTP"); ok = false; }
    if (!ok) return;

    setLoading(true);
    try {
      const res  = await fetch("http://localhost:8000/api/auth/login-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, otp }),
      });
      const data = await res.json();
      if (!res.ok)     throw new Error(data.message || data.error || "OTP login failed");
      if (!data.token) throw new Error("No token received from server");

      localStorage.setItem("token", data.token);
      localStorage.removeItem("rememberMe");
      localStorage.removeItem("savedEmail");

      onLoginSuccess?.({
        email:     data.user?.email || "",
        token:     data.token,
        firstName: data.user?.firstName,
        lastName:  data.user?.lastName,
        id:        data.user?.id || data.user?._id,
        lastLogin: data.user?.lastLogin,
        role:      data.user?.role,
      });
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  /* ── Render ──────────────────────────────────────────────── */
  return (
    <>
      {/* Brand badge */}
      <div className="brand-badge">
        <span className="brand-badge-dot">M</span>
        TaskManager — Sign In
      </div>

      <h1>Welcome back</h1>
      <h2>Sign in to continue to your workspace.</h2>

      {/* Tab switcher */}
      <div className="login-method-switch">
        <button
          type="button"
          className={tab === "password" ? "active" : ""}
          onClick={() => switchTab("password")}
        >
          Email & Password
        </button>
        <button
          type="button"
          className={tab === "otp" ? "active" : ""}
          onClick={() => switchTab("otp")}
        >
          Phone + OTP
        </button>
      </div>

      <div className="divider">
        {tab === "password" ? "Login with email" : "Login with phone OTP"}
      </div>

      <form onSubmit={handleSubmit} noValidate>

        {/* ── PASSWORD TAB ── */}
        {tab === "password" ? (
          <>
            <div className="input-wrapper">
              <input
                type="email"
                placeholder="Email address"
                value={email}
                autoComplete="email"
                className={fe.email ? "error-input" : ""}
                onChange={(e) => { setEmail(e.target.value); clrFe("email"); }}
              />
              {fe.email && <span className="field-error">{fe.email}</span>}
            </div>

            <div className="input-wrapper">
              <div className="password-container">
                <input
                  type={showPassword ? "text" : "password"}
                  placeholder="Password"
                  value={password}
                  autoComplete="current-password"
                  className={fe.password ? "error-input" : ""}
                  onChange={(e) => { setPassword(e.target.value); clrFe("password"); }}
                />
                <button
                  type="button"
                  className="eye-icon"
                  tabIndex={-1}
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? (
                    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                      <line x1="1" y1="1" x2="23" y2="23" />
                    </svg>
                  ) : (
                    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  )}
                </button>
              </div>
              {fe.password && <span className="field-error">{fe.password}</span>}
            </div>

            <div className="remember-me">
              <label>
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                />
                <span>Remember me on this device</span>
              </label>
            </div>
          </>
        ) : (
          /* ── OTP TAB ── */
          <>
            {/* Phone + Send button */}
            <div className="input-wrapper">
              <div style={{ display: "flex", gap: 10 }}>
                <input
                  type="tel"
                  placeholder="10-digit mobile number"
                  value={phone}
                  maxLength={10}
                  inputMode="numeric"
                  style={{ flex: 1 }}
                  className={fe.phone ? "error-input" : ""}
                  disabled={otpSent && countdown > 0}
                  onChange={(e) => {
                    setPhone(e.target.value.replace(/\D/g, ""));
                    clrFe("phone");
                  }}
                />
                <button
                  type="button"
                  className="otp-send-btn"
                  onClick={sendOtp}
                  disabled={loading || countdown > 0}
                >
                  {loading && !otpSent ? (
                    <span className="loading-content">
                      <span className="spinner" /> Sending
                    </span>
                  ) : countdown > 0 ? (
                    <span className="otp-countdown">{countdown}s</span>
                  ) : otpSent ? (
                    "Resend OTP"
                  ) : (
                    "Send OTP"
                  )}
                </button>
              </div>
              {fe.phone && <span className="field-error">{fe.phone}</span>}
            </div>

            {/* Resend hint */}
            {otpSent && countdown > 0 && (
              <div className="otp-resend-row">
                Resend OTP in <strong>{countdown}s</strong>
              </div>
            )}
            {otpSent && countdown === 0 && (
              <div className="otp-resend-row">
                Didn't receive it?{" "}
                <button type="button" onClick={sendOtp}>Resend OTP</button>
              </div>
            )}

            {/* Success banner */}
            {otpSent && (
              <div className="success-message">
                ✓ {otpMsg}
              </div>
            )}

            {/* 6-box OTP — only after OTP is sent */}
            {otpSent && (
              <div className="input-wrapper">
                <p className="otp-hint" style={{ marginBottom: 12 }}>
                  Enter the 6-digit code sent to{" "}
                  <strong style={{ color: "#4338ca" }}>+91 {phone}</strong>
                </p>
                <OtpBoxes value={otp} onChange={setOtp} hasError={!!fe.otp} />
                {fe.otp && (
                  <span className="field-error" style={{ textAlign: "center", display: "block", marginTop: 8 }}>
                    {fe.otp}
                  </span>
                )}
              </div>
            )}

            {/* Hint before OTP is requested */}
            {!otpSent && (
              <p className="otp-hint">
                Enter your phone number and tap <strong>Send OTP</strong> to receive a verification code.
              </p>
            )}
          </>
        )}

        {/* Submit */}
        <button
          type="submit"
          className="submit-btn"
          disabled={loading || (tab === "otp" && !otpSent)}
        >
          {loading ? (
            <span className="loading-content">
              <span className="spinner" />
              {tab === "otp" ? "Verifying OTP…" : "Signing in…"}
            </span>
          ) : tab === "otp" ? (
            otpSent ? "Verify & Sign In" : "Sign In"
          ) : (
            "Sign In"
          )}
        </button>

        {error && <div className="error-message">{error}</div>}
      </form>

      <p className="mt-4 text-center text-sm text-slate-600">
        Don't have an account?{" "}
        <a
          href="#"
          onClick={(e) => { e.preventDefault(); onSwitchToRegister?.(); }}
          className="inline-block font-medium text-indigo-600 underline decoration-indigo-300 underline-offset-2 transition-all duration-200 hover:scale-105 hover:decoration-indigo-500"
        >
          Register here
        </a>
      </p>

      <p className="terms">
        By signing in, you agree to our <a href="#">Terms of Service</a> and{" "}
        <a href="#">Privacy Policy</a>
      </p>
    </>
  );
}

export default Login;