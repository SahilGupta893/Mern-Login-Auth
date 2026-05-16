import React, { useState, useEffect } from "react";
import "./Login.css";
import Login from "./Login.jsx";
import Register from "./Register.jsx";
import Welcome from "./Welcome.jsx";
import { ToastContainer } from 'react-toastify';
import "react-toastify/dist/ReactToastify.css";
import { Bounce } from "react-toastify";


function App() {
  const [token, setToken] = useState(() => localStorage.getItem("token") || "");
  const [mode, setMode] = useState(() => (localStorage.getItem("token") ? "welcome" : "login"));
  const [userEmail, setUserEmail] = useState(() => localStorage.getItem("userEmail") || "");
  const [userName, setUserName] = useState(() => localStorage.getItem("userName") || "");
  const [userRole, setUserRole] = useState(() => localStorage.getItem("userRole") || "user");
  const [sessionStart, setSessionStart] = useState(() => localStorage.getItem("sessionStart") || "");
  const [theme, setTheme] = useState(() => localStorage.getItem("theme") || "light");
  const [initializing, setInitializing] = useState(true);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("theme-dark");
    } else {
      root.classList.remove("theme-dark");
    }
    localStorage.setItem("theme", theme);
  }, [theme]);

  useEffect(() => {
    const verifyToken = async () => {
      const savedToken = localStorage.getItem("token");
      if (!savedToken) {
        localStorage.removeItem("sessionStart");
        setSessionStart("");
        setInitializing(false);
        return;
      }

      try {
        const res = await fetch("http://localhost:8000/api/auth/me", {
          headers: { Authorization: `Bearer ${savedToken}` },
        });

        if (!res.ok) {
          throw new Error("Invalid token");
        }

        const data = await res.json();
        setUserEmail(data.user?.email || "");
        setUserName(
          data.user?.firstName || data.user?.lastName
            ? `${data.user?.firstName || ""} ${data.user?.lastName || ""}`.trim()
            : ""
        );
        setUserRole(data.user?.role || "user");
        localStorage.setItem("userRole", data.user?.role || "user");
        if (data.user?.lastLogin) {
          setSessionStart(data.user.lastLogin);
          localStorage.setItem("sessionStart", data.user.lastLogin);
        }
        setMode("welcome");
      } catch {
        localStorage.removeItem("token");
        localStorage.removeItem("userEmail");
        localStorage.removeItem("userName");
        localStorage.removeItem("userRole");
        localStorage.removeItem("userId");
        setToken("");
        setUserRole("user");
        setMode("login");
      } finally {
        setInitializing(false);
      }
    };

    verifyToken();
  }, []);

  if (initializing) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-600">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-lg">
          Checking authentication...
        </div>
      </div>
    );
  }

  const toggleTheme = () => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  };

  const handleLoginSuccess = ({ email, token: loginToken, firstName, lastName, id, lastLogin, role }) => {
    const displayName = firstName || lastName ? `${firstName || ""} ${lastName || ""}`.trim() : "";
    setUserEmail(email);
    setUserName(displayName);
    setUserRole(role || "user");
    setSessionStart(lastLogin || new Date().toISOString());
    setToken(loginToken);
    setMode("welcome");
    localStorage.setItem("token", loginToken);
    localStorage.setItem("userEmail", email);
    localStorage.setItem("userName", displayName);
    localStorage.setItem("userRole", role || "user");
    localStorage.setItem("sessionStart", lastLogin || new Date().toISOString());
    if (id) localStorage.setItem("userId", id);
  };

  const handleLogout = async () => {
    try {
      if (token) {
        await fetch("http://localhost:8000/api/auth/logout", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
      }
    } catch (err) {
      console.error("Logout request failed", err);
    } finally {
      localStorage.removeItem("token");
      localStorage.removeItem("userEmail");
      localStorage.removeItem("userName");
      localStorage.removeItem("userRole");
      localStorage.removeItem("sessionStart");
      localStorage.removeItem("userId");
      setUserEmail("");
      setUserName("");
      setUserRole("user");
      setSessionStart("");
      setToken("");
      setMode("login");
    }
  };

  if (mode === "welcome" && token) {
    return (
      <>
        <ToastContainer
          position="top-right"
          autoClose={5000}
          hideProgressBar={false}
          newestOnTop={false}
          closeOnClick={false}
          rtl={false}
          pauseOnFocusLoss
          draggable
          pauseOnHover
          theme="light"
          transition={Bounce}
        />
        <Welcome
          userEmail={userEmail}
          userName={userName}
          userRole={userRole}
          sessionStart={sessionStart}
          token={token}
          onLogout={handleLogout}
          theme={theme}
          toggleTheme={toggleTheme}
        />
      </>
    );
  }

  return (
  <>
     <ToastContainer />

    {mode === "welcome" && token ? (
      <Welcome
        userEmail={userEmail}
        userName={userName}
        userRole={userRole}
        sessionStart={sessionStart}
        token={token}
        onLogout={handleLogout}
        theme={theme}
        toggleTheme={toggleTheme}
      />
    ) : (
      <div className="page min-h-screen w-full overflow-hidden relative">
        <button
          type="button"
          onClick={toggleTheme}
          className="theme-toggle absolute right-6 top-6 z-20 rounded-full border border-white/30 bg-white/80 px-4 py-2 text-xs font-semibold text-slate-900 shadow-lg shadow-slate-900/10 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-slate-900/15 dark:border-slate-700 dark:bg-slate-900/80 dark:text-slate-100"
        >
          {theme === "dark" ? "Day Mode" : "Night Mode"}
        </button>

        <div className="card animate-slide-up flex w-full max-w-6xl overflow-hidden rounded-2xl bg-white shadow-2xl transition-shadow duration-300 hover:shadow-[0_25px_70px_rgba(0,0,0,0.15)]">
          <div className="left flex-1 p-8 md:p-10 lg:p-12">
            {mode === "login" ? (
              <Login
                onSwitchToRegister={() => setMode("register")}
                onLoginSuccess={handleLoginSuccess}
              />
            ) : (
              <Register onSwitchToLogin={() => setMode("login")} />
            )}
          </div>
          <div className="right flex flex-1 items-center justify-center overflow-hidden p-8 md:p-10">
            <img
              src="https://imgs.search.brave.com/Sf7FPwmBdTKO260ImpQ0VvbZ8bjMAIVMEQFFMnaSses/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly9ibG9n/aW1hZ2UudmFudGFn/ZWNpcmNsZS5jb20v/Y29udGVudC9pbWFn/ZXMvMjAyMS8wMS9F/bXBsb3llZS1NYW5h/Z2VtZW50LU1lYW5p/bmctSW1wb3J0YW5j/ZS1UaXBzLVRvb2xz/LS0tTW9yZS5wbmc"
              alt="Illustration"
              loading="lazy"
              className="max-h-[420px] w-[85%] max-w-[420px] object-contain transition-transform duration-500 hover:scale-105"
            />
          </div>
        </div>
      </div>
    )}
  </>
);

}

export default App;
