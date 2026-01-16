import React, { useState, useEffect } from "react";
import "./Login.css";

function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [isRegistering, setIsRegistering] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [emailError, setEmailError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [passwordStrength, setPasswordStrength] = useState(0);
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const passwordRegex =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,20}$/;

  // Load saved email if remember me was checked
  useEffect(() => {
    const savedRememberMe = localStorage.getItem("rememberMe");
    const savedEmail = localStorage.getItem("savedEmail");
    if (savedRememberMe === "true" && savedEmail) {
      setEmail(savedEmail);
      setRememberMe(true);
    }
  }, []);

  // Real-time email validation
  const handleEmailChange = (e) => {
    const value = e.target.value;
    setEmail(value);
    if (value && !emailRegex.test(value)) {
      setEmailError("Please enter a valid email address");
    } else {
      setEmailError("");
    }
  };

  // Real-time password validation and strength
  const handlePasswordChange = (e) => {
    const value = e.target.value;
    setPassword(value);
    
    if (isRegistering) {
      // Calculate password strength
      let strength = 0;
      if (value.length >= 8) strength++;
      if (value.length >= 12) strength++;
      if (/[a-z]/.test(value)) strength++;
      if (/[A-Z]/.test(value)) strength++;
      if (/\d/.test(value)) strength++;
      if (/[@$!%*?&]/.test(value)) strength++;
      setPasswordStrength(Math.min(strength, 5));
    }

    if (value && !passwordRegex.test(value)) {
      setPasswordError(
        "Password must be 8-20 chars, include uppercase, lowercase, number & special character"
      );
    } else {
      setPasswordError("");
    }
  };

  // Reset form when switching between login/register
  const switchMode = (mode) => {
    setIsRegistering(mode);
    setError("");
    setSuccessMessage("");
    setEmailError("");
    setPasswordError("");
    setPasswordStrength(0);
    if (!mode) {
      // Switching to login - keep email if remember me was checked
      const savedRememberMe = localStorage.getItem("rememberMe");
      const savedEmail = localStorage.getItem("savedEmail");
      if (savedRememberMe === "true" && savedEmail) {
        setEmail(savedEmail);
        setRememberMe(true);
      } else {
        setEmail("");
      }
    } else {
      // Switching to register - clear everything
      setEmail("");
      setPassword("");
      setRememberMe(false);
    }
  };



  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccessMessage("");
    setEmailError("");
    setPasswordError("");

    // Validation
    let hasError = false;
    if (!email) {
      setEmailError("Email cannot be empty");
      hasError = true;
    } else if (!emailRegex.test(email)) {
      setEmailError("Invalid email format");
      hasError = true;
    }

    if (!password) {
      setPasswordError("Password cannot be empty");
      hasError = true;
    } else if (isRegistering && !passwordRegex.test(password)) {
      setPasswordError(
        "Password must be 8-20 chars, include uppercase, lowercase, number & special character"
      );
      hasError = true;
    }

    if (hasError) return;

    setLoading(true);

    try {
      const endpoint = isRegistering ? "/register" : "/login";
      const response = await fetch(`http://localhost:5000/api/auth${endpoint}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email, password }),
      });

      // Check if response is JSON
      const contentType = response.headers.get("content-type");
      if (!contentType || !contentType.includes("application/json")) {
        const text = await response.text();
        console.error("Non-JSON response:", text);
        setError("Server returned an error. Please check if the backend is running correctly.");
        setLoading(false);
        return;
      }

      const data = await response.json();

      if (!response.ok) {
        const errorMessage = data.message || data.error || (isRegistering ? "Registration failed" : "Login failed");
        setError(errorMessage);
        setLoading(false);
        console.error(isRegistering ? "Registration failed:" : "Login failed:", errorMessage, data);
        return;
      }

      if (isRegistering) {
        setSuccessMessage("Registration successful! You can now login.");
        setLoading(false);
        setPassword("");
        setPasswordStrength(0);
        setTimeout(() => {
          switchMode(false);
        }, 2000);
      } else {
        // Store token in localStorage
        if (data.token) {
          localStorage.setItem("token", data.token);
          
          // Store remember me preference
          if (rememberMe) {
            localStorage.setItem("rememberMe", "true");
            localStorage.setItem("savedEmail", email);
          } else {
            localStorage.removeItem("rememberMe");
            localStorage.removeItem("savedEmail");
          }
          
          setLoading(false);
          setError("");
          setSuccessMessage("Login successful! Redirecting...");
          setTimeout(() => {
            // You can redirect here: window.location.href = "/dashboard";
            // For now, just clear the form
            setPassword("");
          }, 1500);
        } else {
          setError("Invalid response from server");
          setLoading(false);
        }
      }
    } catch (err) {
      console.error(isRegistering ? "Registration error:" : "Login error:", err);
      setError("Network error. Please check if the server is running on port 5000.");
      setLoading(false);
    }
  };


  return (
    <div className="page">
      <div className="card">
        {/* LEFT SECTION */}
        <div className="left">
          <h1>{isRegistering ? "Register" : "Login"}</h1>

          {!isRegistering && (
            <>
              <button className="social google">Login with Google</button>
              <button className="social github">Login with GitHub</button>
              <div className="divider">OR LOGIN WITH EMAIL</div>
            </>
          )}

          <form onSubmit={handleSubmit}>
            <div className="input-wrapper">
              <input
                type="email"
                placeholder="Email"
                value={email}
                onChange={handleEmailChange}
                className={emailError ? "error-input" : ""}
                required
              />
              {emailError && <span className="field-error">{emailError}</span>}
            </div>

            <div className="input-wrapper">
              <div className="password-container">
                <input
                  type={showPassword ? "text" : "password"}
                  placeholder="Password"
                  value={password}
                  onChange={handlePasswordChange}
                  className={passwordError ? "error-input" : ""}
                  required
                />
                <button
                  type="button"
                  className="eye-icon"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  tabIndex={-1}
                >
                  {showPassword ? (
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path>
                      <line x1="1" y1="1" x2="23" y2="23"></line>
                    </svg>
                  ) : (
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                      <circle cx="12" cy="12" r="3"></circle>
                    </svg>
                  )}
                </button>
              </div>
              {passwordError && <span className="field-error">{passwordError}</span>}
              {isRegistering && password && (
                <div className="password-strength">
                  <div className="strength-bar">
                    <div 
                      className={`strength-fill strength-${passwordStrength}`}
                      style={{ width: `${(passwordStrength / 5) * 100}%` }}
                    ></div>
                  </div>
                  <span className="strength-text">
                    {passwordStrength <= 2 ? "Weak" : passwordStrength <= 4 ? "Medium" : "Strong"}
                  </span>
                </div>
              )}
            </div>

            {!isRegistering && (
              <div className="remember-me">
                <label>
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                  />
                  <span>Remember me</span>
                </label>
              </div>
            )}

            <button type="submit" className="submit-btn" disabled={loading}>
              {loading ? (
                <span className="loading-content">
                  <span className="spinner"></span>
                  {isRegistering ? "Registering..." : "Logging in..."}
                </span>
              ) : (
                isRegistering ? "Register" : "Login"
              )}
            </button>

            {error && <div className="error-message">{error}</div>}
            {successMessage && <div className="success-message">{successMessage}</div>}
          </form>

          <p style={{ marginTop: "15px", textAlign: "center" }}>
            {isRegistering ? (
              <>
                Already have an account?{" "}
                <a 
                  href="#" 
                  onClick={(e) => {
                    e.preventDefault();
                    switchMode(false);
                  }}
                  style={{ color: "#4CAF50", textDecoration: "underline", cursor: "pointer" }}
                >
                  Login here
                </a>
              </>
            ) : (
              <>
                Don't have an account?{" "}
                <a 
                  href="#" 
                  onClick={(e) => {
                    e.preventDefault();
                    switchMode(true);
                  }}
                  style={{ color: "#4CAF50", textDecoration: "underline", cursor: "pointer" }}
                >
                  Register here
                </a>
              </>
            )}
          </p>

          <p className="terms">
            By {isRegistering ? "registering" : "logging in"}, you agree to our <a href="#">Terms of Service</a> and{" "}
            <a href="#">Privacy Policy</a>
          </p>
        </div>

        {/* RIGHT SECTION */}
        <div className="right">
          <img
            src="https://storage.googleapis.com/devitary-image-host.appspot.com/15848031292911696601-undraw_designer_life_w96d.svg"
            alt="Illustration"
          />
        </div>
      </div>
    </div>
  );
}

export default Login;
