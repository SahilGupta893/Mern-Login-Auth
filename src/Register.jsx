import React, { useEffect, useState } from "react";
import "./Login.css";

function Register({ onSwitchToLogin }) {
  const [firstName, setFirstName]       = useState("");
  const [lastName, setLastName]         = useState("");
  const [email, setEmail]               = useState("");
  const [phone, setPhone]               = useState("");
  const [states, setStates]             = useState([]);
  const [selectedState, setSelectedState] = useState("");
  const [cities, setCities]             = useState([]);
  const [selectedCity, setSelectedCity] = useState("");
  const [loadingStates, setLoadingStates] = useState(false);
  const [loadingCities, setLoadingCities] = useState(false);
  const [dob, setDob]                   = useState("");
  const [password, setPassword]         = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [passwordStrength, setPasswordStrength] = useState(0);

  const [loading, setLoading]           = useState(false);
  const [error, setError]               = useState("");
  const [success, setSuccess]           = useState("");
  const [fe, setFe]                     = useState({}); // field errors

  const emailRegex    = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const phoneRegex    = /^[0-9]{10}$/;
  const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,20}$/;

  const addFe = (k, msg) => setFe((p) => ({ ...p, [k]: msg }));
  const clrFe = (k)      => setFe((p) => { const n = { ...p }; delete n[k]; return n; });

  // Load India states on mount
  useEffect(() => {
    setLoadingStates(true);
    fetch("https://countriesnow.space/api/v0.1/countries/states", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ country: "India" }),
    })
      .then((r) => r.json())
      .then((d) => setStates(d.data?.states || []))
      .catch(console.error)
      .finally(() => setLoadingStates(false));
  }, []);

  const handleStateChange = async (e) => {
    const state = e.target.value;
    setSelectedState(state);
    setSelectedCity(""); setCities([]);
    clrFe("state"); clrFe("city");
    if (!state) return;
    setLoadingCities(true);
    try {
      const res  = await fetch("https://countriesnow.space/api/v0.1/countries/state/cities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ country: "India", state }),
      });
      const data = await res.json();
      setCities(data.data || []);
    } catch (err) { console.error(err); }
    finally { setLoadingCities(false); }
  };

  const calcStrength = (val) => {
    let s = 0;
    if (val.length >= 8)         s++;
    if (val.length >= 12)        s++;
    if (/[a-z]/.test(val))       s++;
    if (/[A-Z]/.test(val))       s++;
    if (/\d/.test(val))          s++;
    if (/[@$!%*?&]/.test(val))   s++;
    return Math.min(s, 5);
  };

  const handlePasswordChange = (e) => {
    const val = e.target.value;
    setPassword(val); clrFe("password");
    setPasswordStrength(calcStrength(val));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(""); setSuccess(""); setFe({});

    let ok = true;
    if (!firstName.trim())              { addFe("firstName", "First name is required"); ok = false; }
    if (!lastName.trim())               { addFe("lastName",  "Last name is required"); ok = false; }
    if (!email)                         { addFe("email",     "Email is required"); ok = false; }
    else if (!emailRegex.test(email))   { addFe("email",     "Enter a valid email address"); ok = false; }
    if (!phone)                         { addFe("phone",     "Phone number is required"); ok = false; }
    else if (!phoneRegex.test(phone))   { addFe("phone",     "Phone must be 10 digits"); ok = false; }
    if (!selectedState)                 { addFe("state",     "Please select a state"); ok = false; }
    if (!selectedCity)                  { addFe("city",      "Please select a city"); ok = false; }
    if (!dob)                           { addFe("dob",       "Date of birth is required"); ok = false; }
    if (!password)                      { addFe("password",  "Password is required"); ok = false; }
    else if (!passwordRegex.test(password)) {
      addFe("password", "8–20 chars, must include uppercase, lowercase, number & special character (@$!%*?&)");
      ok = false;
    }
    if (!ok) return;

    setLoading(true);
    try {
      const res = await fetch("http://localhost:8000/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email, password, firstName, lastName, phone,
          country: "India", state: selectedState, city: selectedCity, dob,
        }),
      });
      const ct   = res.headers.get("content-type") || "";
      if (!ct.includes("application/json"))
        throw new Error("Server error — check if backend is running.");
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || data.error || "Registration failed");

      setSuccess("🎉 Registration successful! You can now sign in.");
      setPassword(""); setPasswordStrength(0);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const strengthLabel = ["", "Weak", "Weak", "Fair", "Good", "Strong"][passwordStrength] || "";
  const strengthColor = passwordStrength <= 2 ? "#ef4444" : passwordStrength <= 3 ? "#f59e0b" : "#10b981";

  return (
    <>
      {/* Brand badge */}
      <div className="brand-badge">
        <span className="brand-badge-dot">M</span>
        TaskManager — Create Account
      </div>

      <h1>Create account</h1>
      <h2>Join thousands of teams managing their work smarter.</h2>

      <div className="divider">Personal details</div>

      <form onSubmit={handleSubmit} noValidate>

        {/* Name row */}
        <div className="two-column">
          <div className="input-wrapper">
            <input
              type="text"
              placeholder="First name"
              value={firstName}
              className={fe.firstName ? "error-input" : ""}
              onChange={(e) => { setFirstName(e.target.value); clrFe("firstName"); }}
            />
            {fe.firstName && <span className="field-error">{fe.firstName}</span>}
          </div>
          <div className="input-wrapper">
            <input
              type="text"
              placeholder="Last name"
              value={lastName}
              className={fe.lastName ? "error-input" : ""}
              onChange={(e) => { setLastName(e.target.value); clrFe("lastName"); }}
            />
            {fe.lastName && <span className="field-error">{fe.lastName}</span>}
          </div>
        </div>

        {/* Email */}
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

        {/* Phone */}
        <div className="input-wrapper">
          <input
            type="tel"
            placeholder="Phone number (10 digits)"
            value={phone}
            maxLength={10}
            inputMode="numeric"
            className={fe.phone ? "error-input" : ""}
            onChange={(e) => { setPhone(e.target.value.replace(/\D/g, "")); clrFe("phone"); }}
          />
          {fe.phone && <span className="field-error">{fe.phone}</span>}
        </div>

        {/* Country + State */}
        <div className="two-column">
          <div className="input-wrapper">
            <select value="India" disabled className="select-input">
              <option value="India">🇮🇳 India</option>
            </select>
          </div>
          <div className="input-wrapper">
            <select
              value={selectedState}
              onChange={handleStateChange}
              className={`select-input${fe.state ? " error-input" : ""}`}
            >
              <option value="">
                {loadingStates ? "Loading states…" : "Select state"}
              </option>
              {states.map((s) => (
                <option key={s.state_code} value={s.name}>{s.name}</option>
              ))}
            </select>
            {fe.state && <span className="field-error">{fe.state}</span>}
          </div>
        </div>

        {/* City + DOB */}
        <div className="two-column">
          <div className="input-wrapper">
            <select
              value={selectedCity}
              onChange={(e) => { setSelectedCity(e.target.value); clrFe("city"); }}
              disabled={!selectedState || loadingCities}
              className={`select-input${fe.city ? " error-input" : ""}`}
            >
              <option value="">
                {loadingCities ? "Loading cities…" : selectedState ? "Select city" : "Select state first"}
              </option>
              {cities.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            {fe.city && <span className="field-error">{fe.city}</span>}
          </div>
          <div className="input-wrapper">
            <input
              type="date"
              value={dob}
              max={new Date().toISOString().split("T")[0]}
              className={fe.dob ? "error-input" : ""}
              onChange={(e) => { setDob(e.target.value); clrFe("dob"); }}
            />
            {fe.dob && <span className="field-error">{fe.dob}</span>}
          </div>
        </div>

        {/* Password */}
        <div className="input-wrapper">
          <div className="password-container">
            <input
              type={showPassword ? "text" : "password"}
              placeholder="Password"
              value={password}
              autoComplete="new-password"
              className={fe.password ? "error-input" : ""}
              onChange={handlePasswordChange}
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

          {/* Strength meter */}
          {password && (
            <div className="password-strength">
              <div className="strength-bar">
                <div
                  className={`strength-fill strength-${passwordStrength}`}
                  style={{ width: `${(passwordStrength / 5) * 100}%` }}
                />
              </div>
              <span className="strength-text" style={{ color: strengthColor }}>
                {strengthLabel}
              </span>
            </div>
          )}
          {password && (
            <div style={{ marginTop: 6 }}>
              {[
                [/.{8,}/, "At least 8 characters"],
                [/[A-Z]/, "Uppercase letter"],
                [/[a-z]/, "Lowercase letter"],
                [/\d/,    "Number"],
                [/[@$!%*?&]/, "Special character (@$!%*?&)"],
              ].map(([re, label]) => (
                <div key={label} style={{
                  display: "flex", alignItems: "center", gap: 6,
                  fontSize: 12, color: re.test(password) ? "#10b981" : "#9ca3af",
                  marginTop: 3, fontWeight: 500,
                }}>
                  <span>{re.test(password) ? "✓" : "○"}</span>
                  {label}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Submit */}
        <button type="submit" className="submit-btn" disabled={loading}>
          {loading ? (
            <span className="loading-content">
              <span className="spinner" />
              Creating account…
            </span>
          ) : (
            "Create Account"
          )}
        </button>

        {error   && <div className="error-message">{error}</div>}
        {success && (
          <div className="success-message">
            {success}{" "}
            <span
              onClick={onSwitchToLogin}
              style={{ cursor: "pointer", textDecoration: "underline", fontWeight: 700 }}
            >
              Sign in now →
            </span>
          </div>
        )}
      </form>

      <p className="mt-4 text-center text-sm text-slate-600">
        Already have an account?{" "}
        <a
          href="#"
          onClick={(e) => { e.preventDefault(); onSwitchToLogin?.(); }}
          className="inline-block font-medium text-indigo-600 underline decoration-indigo-300 underline-offset-2 transition-all duration-200 hover:scale-105 hover:decoration-indigo-500"
        >
          Sign in here
        </a>
      </p>

      <p className="terms">
        By registering, you agree to our <a href="#">Terms of Service</a> and{" "}
        <a href="#">Privacy Policy</a>
      </p>
    </>
  );
}

export default Register;