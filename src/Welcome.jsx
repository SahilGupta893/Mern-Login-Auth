import { useCallback, useEffect, useMemo, useState } from "react";
import UserProfile from "./UserProfile.jsx";
import Projects from "./Projects.jsx";
import TimeSheet from "./TimeSheet.jsx";
import { ToastContainer, toast } from "react-toastify";

export default function Welcome({
  token,
  onLogout,
  userName,
  userEmail,
  sessionStart,
  theme,
  toggleTheme,
  userRole,
}) {
  const isAdmin = userRole === "admin";
  const [users, setUsers] = useState([]);
  const [adminAssignments, setAdminAssignments] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [editUser, setEditUser] = useState(null);
  const [activePage, setActivePage] = useState("dashboard");
  const [showAddUser, setShowAddUser] = useState(false);
  const [newUser, setNewUser] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    country: "",
    state: "",
    city: "",
    dob: "",
    password: "",
  });
  const [states, setStates] = useState([]);
  const [cities, setCities] = useState([]);
  const [currentPage, setCurrentPage] = useState(1);
  const usersPerPage = 10;
  const [searchTerm, setSearchTerm] = useState("");
  const [deleteUserData, setDeleteUserData] = useState(null);
  const [confirmName, setConfirmName] = useState("");
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState("");
  const [stateFilter, setStateFilter] = useState("");
  const [sessionElapsed, setSessionElapsed] = useState("00:00:00");
  const onlineCount = users.filter((u) => u.isOnline).length;
  const offlineCount = users.length - onlineCount;

  useEffect(() => {
    if (!["dashboard", "projects", "profile", "timesheet"].includes(activePage)) {
      setActivePage("dashboard");
    }
  }, [activePage]);

  useEffect(() => {
    if (!sessionStart) return;

    const start = new Date(sessionStart);
    if (Number.isNaN(start.getTime())) return;

    const computeElapsed = () => {
      const now = new Date();
      const diff = Math.max(0, now.getTime() - start.getTime());
      const hours = String(Math.floor(diff / 3600000)).padStart(2, "0");
      const minutes = String(Math.floor((diff % 3600000) / 60000)).padStart(2, "0");
      const seconds = String(Math.floor((diff % 60000) / 1000)).padStart(2, "0");
      setSessionElapsed(`${hours}:${minutes}:${seconds}`);
    };

    computeElapsed();
    const interval = setInterval(computeElapsed, 1000);
    return () => clearInterval(interval);
  }, [sessionStart]);

  useEffect(() => {
    if (!showAddUser) return;

    fetch("https://countriesnow.space/api/v0.1/countries/states", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ country: "India" }),
    })
      .then((res) => res.json())
      .then((data) => {
        setStates(data.data.states.map((s) => s.name));
      });
  }, [showAddUser]);

  const handleStateChange = async (stateName) => {
    setNewUser({ ...newUser, state: stateName, city: "" });
    setCities([]);

    const res = await fetch(
      "https://countriesnow.space/api/v0.1/countries/state/cities",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          country: "India",
          state: stateName,
        }),
      },
    );

    const data = await res.json();
    setCities(data.data || []);
  };

  const createUser = async () => {
    try {
      const res = await fetch("http://localhost:8000/api/auth/users", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(newUser),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.message || "Failed to create user");
      }

      setShowAddUser(false);
      setNewUser({
        firstName: "",
        lastName: "",
        email: "",
        phone: "",
        country: "India",
        state: "",
        city: "",
        dob: "",
        password: "",
      });

      fetchUsers();
    } catch (err) {
      setError(err.message);
    }
  };

  const fetchUsers = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const res = await fetch("http://localhost:8000/api/auth/users", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to load users");
      setUsers(data.users || []);
    } catch (err) {
      setError(err.message || "Failed to load users");
    } finally {
      setLoading(false);
    }
  }, [token]);

  const fetchAdminAssignments = useCallback(async () => {
    try {
      const res = await fetch("http://localhost:8000/api/assignment/all", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const data = await res.json();
      if (!res.ok)
        throw new Error(data.message || "Failed to load assignments");
      setAdminAssignments(data.assignments || []);
    } catch (err) {
      setError(err.message || "Failed to load assignments");
    }
  }, [token]);

  // Stats and projects are now derived from userAssignments (the only reliable source)
  // fetchDashboardStats and fetchUserProjects are kept as no-ops so existing callers don't break
  const fetchDashboardStats = useCallback(async () => {}, []);
  const fetchUserProjects = useCallback(async () => {}, []);

  // ── Assignment slots (source of truth for the user's projects) ──
  const [userAssignments, setUserAssignments] = useState([]);
  const [assignmentsLoading, setAssignmentsLoading] = useState(false);

  const fetchUserAssignments = useCallback(async () => {
    try {
      setAssignmentsLoading(true);
      const res = await fetch("http://localhost:8000/api/assignment/my", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to load assignments");
      setUserAssignments(data.assignments || []);
    } catch (err) {
      console.error("Failed to fetch user assignments:", err);
      setUserAssignments([]);
    } finally {
      setAssignmentsLoading(false);
    }
  }, [token]);

  // ── Derive unique projects from assignments ──
  // Each assignment has a populated projectId object from the backend
  const userProjects = useMemo(() => {
    const seen = new Set();
    const projects = [];
    for (const a of userAssignments) {
      const p = a.projectId;
      if (!p || seen.has(p._id)) continue;
      seen.add(p._id);
      projects.push(p);
    }
    return projects;
  }, [userAssignments]);

  // ── Compute stats live from userProjects ──
  const stats = useMemo(() => {
    const now = new Date();
    return {
      totalProjects:     userProjects.length,
      activeProjects:    userProjects.filter(p => p.status === "Active").length,
      completedProjects: userProjects.filter(p => p.status === "Completed").length,
      overdue:           userProjects.filter(p =>
        p.status === "Active" && p.dueDate && new Date(p.dueDate) < now
      ).length,
      highPriority:      userProjects.filter(p => p.priority === "High").length,
      averageProgress:   userProjects.length > 0
        ? Math.round(userProjects.reduce((s, p) => s + (p.progress || 0), 0) / userProjects.length)
        : 0,
    };
  }, [userProjects]);

  const projectsLoading = assignmentsLoading;

  useEffect(() => {
    if (!token) return;
    if (isAdmin) {
      fetchUsers();
      fetchAdminAssignments();
    } else {
      fetchUserAssignments();
    }
  }, [token, isAdmin, fetchUsers, fetchAdminAssignments, fetchUserAssignments]);

  useEffect(() => {
    const refreshData = () => {
      if (isAdmin) {
        fetchUsers();
        fetchAdminAssignments();
      } else {
        fetchUserAssignments();
      }
    };
    window.addEventListener("focus", refreshData);
    const interval = setInterval(refreshData, 20000);
    return () => {
      window.removeEventListener("focus", refreshData);
      clearInterval(interval);
    };
  }, [fetchUsers, fetchAdminAssignments, fetchUserAssignments, isAdmin]);

  const updateUser = async () => {
    try {
      const res = await fetch(
        `http://localhost:8000/api/auth/users/${editUser._id}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            ...editUser,
            country: "India",
          }),
        },
      );

      const data = await res.json();
      if (!res.ok) throw new Error(data.message);

      setEditUser(null);
      fetchUsers();

      toast.success("User updated successfully");
    } catch (err) {
      toast.error(err.message || "Failed to update user");
    }
  };

  const handleEditStateChange = useCallback(async (stateName) => {
    setEditUser((prev) => ({
      ...prev,
      state: stateName,
      city: "",
    }));

    const res = await fetch(
      "https://countriesnow.space/api/v0.1/countries/state/cities",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          country: "India",
          state: stateName,
        }),
      },
    );

    const data = await res.json();
    setCities(data.data || []);
  }, []);

  useEffect(() => {
    fetch("https://countriesnow.space/api/v0.1/countries/states", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ country: "India" }),
    })
      .then((res) => res.json())
      .then((data) => {
        setStates(data.data.states.map((s) => s.name));
      });
  }, []);

  useEffect(() => {
    if (editUser?.state) {
      fetch("https://countriesnow.space/api/v0.1/countries/state/cities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          country: "India",
          state: editUser.state,
        }),
      })
        .then((res) => res.json())
        .then((data) => {
          setCities(data.data || []);
        });
    }
  }, [editUser?.state]);

  const filteredUsers = users.filter((u) => {
    const query = searchTerm.toLowerCase();

    const fullName = `${u.firstName || ""} ${u.lastName || ""}`.toLowerCase();
    const email = u.email?.toLowerCase() || "";
    const phone = u.phone?.toLowerCase() || "";
    const city = u.city?.toLowerCase() || "";
    const state = u.state?.toLowerCase() || "";
    const country = u.country?.toLowerCase() || "";
    const status = u.status?.toLowerCase() || "active";

    const matchesSearch =
      fullName.includes(query) ||
      email.includes(query) ||
      phone.includes(query) ||
      city.includes(query) ||
      state.includes(query) ||
      country.includes(query);

    const matchesStatus =
      statusFilter === "" || status === statusFilter.toLowerCase();

    const matchesState =
      stateFilter === "" || state === stateFilter.toLowerCase();

    return matchesSearch && matchesStatus && matchesState;
  });

  const totalPages = Math.ceil(filteredUsers.length / usersPerPage);

  const indexOfLastUser = currentPage * usersPerPage;
  const indexOfFirstUser = indexOfLastUser - usersPerPage;

  const currentUsers = filteredUsers.slice(indexOfFirstUser, indexOfLastUser);

  const formatDateTime = (value) => {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleString();
  };

  return (
    <div className="relative overflow-hidden min-h-screen app-shell text-slate-800">
      {/* ── Decorative blobs ── */}
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -right-24 top-16 h-72 w-72 rounded-full bg-indigo-400/20 blur-3xl animate-blob" />
        <div className="absolute -left-24 top-56 h-72 w-72 rounded-full bg-fuchsia-400/20 blur-3xl animate-blob delay-2000" />
        <div className="absolute right-10 bottom-10 h-40 w-40 rounded-full bg-sky-400/10 blur-2xl" />
        <div className="absolute left-1/2 top-1/2 h-96 w-96 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/5 blur-3xl" />
      </div>
 
      {/* ── Sidebar ── */}
      <aside
        className={`
          fixed top-0 left-0 z-40 h-full w-64 rounded-r-4xl glass-panel border border-slate-200/70
          shadow-[0_40px_100px_rgba(15,23,42,0.14)] transform transition-transform duration-300 ease-in-out
          ${isSidebarOpen ? "translate-x-0" : "-translate-x-full"} lg:translate-x-0
        `}
      >
        <div className="border-b border-slate-100 p-6 hover:bg-indigo-50/40 transition-all duration-200">
          <h1 className="text-2xl font-extrabold bg-gradient-to-r from-indigo-600 to-purple-600 bg-clip-text text-transparent">
            TaskManager
          </h1>
          <p className="mt-1 text-xs font-medium uppercase tracking-wider text-slate-400">
            {isAdmin ? "Admin Portal" : "Workspace"}
          </p>
        </div>
 
        <nav className="flex-1 space-y-0.5 px-3 py-4">
          {[
            { key: "dashboard", label: "Dashboard" },
            { key: "profile",   label: "User Profile" },
            { key: "projects",  label: "Projects" },
            { key: "timesheet", label: "Timesheet" },
          ].map(({ key, label }) => (
            <button
              key={key}
              type="button"
              onClick={() => { setActivePage(key); setIsSidebarOpen(false); }}
              className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-all cursor-pointer
                ${activePage === key
                  ? "bg-indigo-50 font-semibold text-indigo-700"
                  : "text-slate-600 hover:bg-slate-50"
                }`}
            >
              {label}
            </button>
          ))}
        </nav>
 
        <div className="border-t border-slate-100 p-4">
          <button
            type="button"
            onClick={onLogout}
            className="btn-modern secondary flex w-full items-center gap-3 justify-center text-sm font-medium"
          >
            <span>→</span> Logout
          </button>
        </div>
      </aside>
 
      {/* ── Sidebar overlay (mobile) ── */}
      {isSidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}
 
      {/* ── Main content ── */}
      <main className="flex-1 p-4 lg:ml-64 lg:p-8">
        <div className="mx-auto max-w-6xl">
 
          {/* Mobile top bar */}
          <div className="mb-6 flex items-center justify-between lg:hidden">
            <button
              onClick={() => setIsSidebarOpen(true)}
              className="rounded-lg border border-slate-200 p-2"
            >
              <div className="space-y-1">
                <span className="block h-0.5 w-6 bg-slate-800" />
                <span className="block h-0.5 w-6 bg-slate-800" />
                <span className="block h-0.5 w-6 bg-slate-800" />
              </div>
            </button>
            <h2 className="text-lg font-semibold text-slate-900 capitalize">
              {activePage}
            </h2>
          </div>
 
          {/* ── Error banner ── */}
          {error && (
            <div className="mb-6 animate-slide-down rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
              {error}
            </div>
          )}
 
          {/* ══════════════════════════════════════════════════════
              DASHBOARD PAGE
          ══════════════════════════════════════════════════════ */}
          {activePage === "dashboard" && (
            <>
              {/* Welcome header */}
              <header className="relative mb-10 rounded-3xl glass-panel p-8 transition-all duration-300 shadow-[0_30px_70px_rgba(15,23,42,0.12)]">
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="theme-toggle absolute right-6 top-6 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 shadow-lg"
                >
                  {theme === "dark" ? "Day Mode" : "Night Mode"}
                </button>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="text-3xl font-bold heading-glow">
                      {userName ? `Welcome back, ${userName}` : "Welcome"}
                    </h2>
                    {userEmail && (
                      <p className="mt-1 text-sm text-slate-500">{userEmail}</p>
                    )}
                    {sessionStart && (
                      <>
                        <p className="mt-1 text-sm text-slate-500">
                          Session started at {formatDateTime(sessionStart)}
                        </p>
                        <p className="mt-1 text-sm font-semibold text-indigo-600">
                          Session active for {sessionElapsed}
                        </p>
                      </>
                    )}
                  </div>
                  <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700">
                    {isAdmin ? "Admin" : "User"}
                  </span>
                </div>
                <p className="mt-4 text-slate-600">
                  {isAdmin
                    ? "Manage registered users and monitor chosen projects."
                    : "Manage your projects, view your profile and session details."}
                </p>
              </header>
 
              {/* ── ADMIN dashboard ── */}
              {isAdmin ? (
                <>
                  {/* Recent assignments table */}
                  <div className="dashboard-card mb-8 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
                    <div className="flex flex-col gap-3 border-b border-slate-100 bg-slate-50 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <h3 className="text-lg font-semibold text-slate-900">
                          Recent Project Assignments
                        </h3>
                        <p className="mt-1 text-sm text-slate-600">
                          See which users have chosen a project and when.
                        </p>
                      </div>
                      <span className="inline-flex items-center rounded-full bg-indigo-100 px-3 py-1 text-sm font-semibold text-indigo-700">
                        {adminAssignments.length} assignments
                      </span>
                    </div>
 
                    {adminAssignments.length === 0 ? (
                      <div className="p-6 text-sm text-slate-600">
                        No assignments have been created yet.
                      </div>
                    ) : (
                      <div className="overflow-x-auto p-6">
                        <table className="min-w-full text-left text-sm text-slate-700">
                          <thead>
                            <tr>
                              {["User", "Project", "Date", "Time", "Hours"].map((h) => (
                                <th key={h} className="px-4 py-3 font-semibold text-slate-500">{h}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {adminAssignments.map((a) => (
                              <tr key={a._id} className="border-t border-slate-100">
                                <td className="px-4 py-3 font-medium text-slate-900">
                                  {a.userId?.firstName || a.userId?.email || "Unknown"}
                                </td>
                                <td className="px-4 py-3">{a.projectId?.title || "Untitled project"}</td>
                                <td className="px-4 py-3 text-slate-500">
                                  {a.date ? new Date(a.date).toLocaleDateString() : "—"}
                                </td>
                                <td className="px-4 py-3 text-slate-500">
                                  {a.startTime || "—"} – {a.endTime || "—"}
                                </td>
                                <td className="px-4 py-3 text-slate-500">{a.hoursWorked || "—"}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
 
                  {/* Users table */}
                  <div className="overflow-hidden rounded-3xl surface-panel shadow-[0_30px_60px_rgba(15,23,42,0.08)]">
                    <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-6 py-4">
                      <div>
                        <h3 className="font-semibold text-slate-800">Registered Users</h3>
                        <p className="text-sm text-slate-500">
                          Online: {onlineCount} · Offline: {offlineCount}
                        </p>
                      </div>
                    </div>
 
                    {/* Filters */}
                    <div className="flex flex-wrap items-center gap-3 px-6 pt-4">
                      <input
                        type="text"
                        placeholder="Search name, email, phone..."
                        value={searchTerm}
                        onChange={(e) => { setSearchTerm(e.target.value); setCurrentPage(1); }}
                        className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                      />
                      <select
                        value={statusFilter}
                        onChange={(e) => { setStatusFilter(e.target.value); setCurrentPage(1); }}
                        className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                      >
                        <option value="">All Status</option>
                        <option value="Active">Active</option>
                        <option value="Inactive">Inactive</option>
                      </select>
                      <select
                        value={stateFilter}
                        onChange={(e) => { setStateFilter(e.target.value); setCurrentPage(1); }}
                        className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                      >
                        <option value="">All States</option>
                        {states.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => setShowAddUser(true)}
                        className="rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 px-5 py-2.5 text-sm font-semibold text-white shadow-md hover:shadow-lg hover:scale-[1.03] transition-all"
                      >
                        + Add User
                      </button>
                    </div>
 
                    {loading ? (
                      <div className="flex flex-col items-center justify-center gap-4 py-16">
                        <div className="h-10 w-10 animate-spin rounded-full border-2 border-indigo-200 border-t-indigo-600" />
                        <p className="text-sm text-slate-500">Loading users...</p>
                      </div>
                    ) : users.length === 0 ? (
                      <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
                        <p className="text-sm font-medium text-slate-600">No users yet</p>
                        <p className="max-w-xs text-xs text-slate-500">
                          Users registered through the app will appear here.
                        </p>
                      </div>
                    ) : (
                      <div className="overflow-x-auto mt-4">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="border-b border-slate-100 bg-slate-50/50">
                              {["Name", "Email", "Phone", "Location", "Status", "Online", "Actions"].map((h) => (
                                <th
                                  key={h}
                                  className={`px-6 py-4 font-semibold text-slate-600 ${h === "Actions" ? "text-right" : "text-left"}`}
                                >
                                  {h}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {currentUsers.map((u) => (
                              <tr
                                key={u._id}
                                className="border-b border-slate-100 transition-all duration-200 last:border-0 hover:bg-slate-50/50"
                              >
                                <td className="px-6 py-4 font-medium text-slate-900">
                                  {[u.firstName, u.lastName].filter(Boolean).join(" ") || "—"}
                                </td>
                                <td className="px-6 py-4 text-slate-600">{u.email || "—"}</td>
                                <td className="px-6 py-4 text-slate-600">{u.phone || "—"}</td>
                                <td className="px-6 py-4 text-slate-600">
                                  {[u.city, u.state, u.country].filter(Boolean).join(", ") || "—"}
                                </td>
                                <td className="px-6 py-4">
                                  <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${
                                    u.status === "Inactive"
                                      ? "bg-red-100 text-red-700"
                                      : "bg-emerald-100 text-emerald-800"
                                  }`}>
                                    {u.status || "Active"}
                                  </span>
                                </td>
                                <td className="px-6 py-4">
                                  <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${
                                    u.isOnline
                                      ? "bg-emerald-100 text-emerald-800"
                                      : "bg-slate-100 text-slate-600"
                                  }`}>
                                    {u.isOnline ? "Online" : "Offline"}
                                  </span>
                                </td>
                                <td className="px-6 py-4 text-right">
                                  <div className="flex justify-end gap-2">
                                    <button
                                      type="button"
                                      onClick={() => setEditUser({ ...u })}
                                      className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50/80 px-3.5 py-2 text-sm font-medium text-indigo-700 transition-all hover:scale-105 hover:bg-indigo-100"
                                    >
                                      Edit
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setDeleteUserData(u)}
                                      className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50/80 px-3.5 py-2 text-sm font-medium text-red-700 transition-all hover:scale-105 hover:bg-red-100"
                                    >
                                      Delete
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
 
                        {/* Pagination */}
                        <div className="flex justify-center items-center gap-4 py-4">
                          <button
                            disabled={currentPage === 1}
                            onClick={() => setCurrentPage(currentPage - 1)}
                            className="px-4 py-2 border rounded disabled:opacity-50"
                          >
                            Prev
                          </button>
                          <span className="text-sm font-medium">
                            Page {currentPage} of {totalPages || 1}
                          </span>
                          <button
                            disabled={currentPage === totalPages || totalPages === 0}
                            onClick={() => setCurrentPage(currentPage + 1)}
                            className="px-4 py-2 border rounded disabled:opacity-50"
                          >
                            Next
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                /* ── USER dashboard ── */
                <>
                  {/* Stats cards */}
                  <div className="grid gap-4 mb-8 sm:grid-cols-2 lg:grid-cols-4">
                    {[
                      { label: "Total Projects",     value: stats.totalProjects,     color: "text-slate-900",  bg: "bg-blue-100",   icon: "📊" },
                      { label: "Active Projects",    value: stats.activeProjects,    color: "text-green-600",  bg: "bg-green-100",  icon: "✅" },
                      { label: "Completed Projects", value: stats.completedProjects, color: "text-indigo-600", bg: "bg-indigo-100", icon: "🎉" },
                      { label: "Overdue Projects",   value: stats.overdue,           color: "text-red-600",    bg: "bg-red-100",    icon: "⏰" },
                    ].map(({ label, value, color, bg, icon }) => (
                      <div key={label} className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm hover:shadow-md transition">
                        <div className="flex items-start justify-between">
                          <div>
                            <p className="text-sm font-medium text-slate-500">{label}</p>
                            <p className={`mt-2 text-3xl font-bold ${color}`}>{value ?? 0}</p>
                          </div>
                          <div className={`rounded-full ${bg} p-3`}>
                            <span className="text-lg">{icon}</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
 
                  {/* Session + Progress */}
                  <div className="grid gap-6 lg:grid-cols-2 mb-8">
                    <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                      <h3 className="text-lg font-semibold text-slate-900">Your Session</h3>
                      <div className="mt-6 space-y-3">
                        <div className="rounded-2xl bg-slate-50 p-4">
                          <p className="text-sm text-slate-500">Session started</p>
                          <p className="mt-1 text-base font-semibold text-slate-900">
                            {sessionStart ? formatDateTime(sessionStart) : "Not available"}
                          </p>
                        </div>
                        <div className="rounded-2xl bg-slate-50 p-4">
                          <p className="text-sm text-slate-500">Active time</p>
                          <p className="mt-1 text-3xl font-semibold text-indigo-700">{sessionElapsed}</p>
                        </div>
                      </div>
                    </div>
 
                    <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                      <h3 className="text-lg font-semibold text-slate-900">Project Progress</h3>
                      <p className="mt-3 text-sm text-slate-500">Average progress across all your projects.</p>
                      <div className="mt-6">
                        <p className="text-2xl font-bold text-indigo-600 mb-2">
                          {stats.averageProgress || 0}%
                        </p>
                        <div className="w-full bg-slate-200 rounded-full h-3">
                          <div
                            className="bg-gradient-to-r from-indigo-500 to-purple-500 h-3 rounded-full transition-all"
                            style={{ width: `${stats.averageProgress || 0}%` }}
                          />
                        </div>
                        <p className="mt-3 text-xs text-slate-500">
                          High Priority:{" "}
                          <span className="font-semibold text-slate-900">
                            {stats.highPriority || 0}
                          </span>
                        </p>
                      </div>
                    </div>
                  </div>
 
                  {/* ── ACTIVE PROJECT SLOTS ── */}
                  <div className="rounded-3xl border border-slate-200 bg-white shadow-sm overflow-hidden mb-8">
                    <div className="flex flex-col gap-2 border-b border-slate-100 bg-gradient-to-r from-green-50 to-emerald-50 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <h3 className="text-lg font-semibold text-slate-900">🟢 Active Project Slots</h3>
                        <p className="text-sm text-slate-500 mt-0.5">Projects currently active and assigned to you.</p>
                      </div>
                      <span className="inline-flex items-center rounded-full bg-green-100 px-3 py-1 text-sm font-semibold text-green-700">
                        {userProjects.filter(p => p.status === "Active").length} active
                      </span>
                    </div>
                    {assignmentsLoading ? (
                      <div className="flex items-center justify-center gap-3 p-10 text-slate-500">
                        <div className="h-5 w-5 animate-spin rounded-full border-2 border-slate-200 border-t-green-500" />
                        Loading...
                      </div>
                    ) : userProjects.filter(p => p.status === "Active").length === 0 ? (
                      <div className="flex flex-col items-center gap-2 py-10 text-center">
                        <span className="text-4xl">📭</span>
                        <p className="text-sm font-medium text-slate-600">No active project slots yet.</p>
                        <button type="button" onClick={() => setActivePage("projects")} className="mt-1 rounded-xl bg-green-600 px-4 py-2 text-xs font-semibold text-white hover:bg-green-700 transition">Browse Projects →</button>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="min-w-full text-left text-sm">
                          <thead className="bg-slate-50 text-slate-500">
                            <tr>{["Project","Progress","Priority","Due Date","Time Slot",""].map(h => <th key={h} className="px-5 py-3 font-semibold">{h}</th>)}</tr>
                          </thead>
                          <tbody>
                            {userProjects.filter(p => p.status === "Active").map(project => (
                              <tr key={project._id} className="border-t border-slate-100 hover:bg-green-50/40 transition-colors">
                                <td className="px-5 py-3 font-medium text-slate-900">{project.title}</td>
                                <td className="px-5 py-3">
                                  <div className="flex items-center gap-2">
                                    <div className="w-24 bg-slate-200 rounded-full h-2"><div className="bg-green-500 h-2 rounded-full" style={{ width: `${project.progress || 0}%` }} /></div>
                                    <span className="text-xs font-semibold text-slate-600">{project.progress || 0}%</span>
                                  </div>
                                </td>
                                <td className="px-5 py-3"><span className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${project.priority === "High" ? "bg-red-100 text-red-700" : project.priority === "Medium" ? "bg-yellow-100 text-yellow-700" : "bg-green-100 text-green-700"}`}>{project.priority || "—"}</span></td>
                                <td className="px-5 py-3 text-slate-500 text-xs">{project.dueDate ? <span className="flex items-center gap-1">{project.isOverdue && <span className="text-red-500 font-bold">⚠</span>}{new Date(project.dueDate).toLocaleDateString()}</span> : "—"}</td>
                                <td className="px-5 py-3 text-slate-500 text-xs">{project.startTime && project.endTime ? `${project.startTime} – ${project.endTime}` : "—"}</td>
                                <td className="px-5 py-3"><button type="button" onClick={() => setActivePage("projects")} className="rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 transition">Manage →</button></td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* ── MY ASSIGNED SLOTS ── */}
                  <div className="rounded-3xl border border-slate-200 bg-white shadow-sm overflow-hidden mb-8">
                    <div className="flex flex-col gap-2 border-b border-slate-100 bg-gradient-to-r from-indigo-50 to-purple-50 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <h3 className="text-lg font-semibold text-slate-900">📋 My Assigned Slots</h3>
                        <p className="text-sm text-slate-500 mt-0.5">Time slots you have personally logged against projects.</p>
                      </div>
                      <div className="flex items-center gap-3">
                        {userAssignments.length > 0 && <span className="text-xs text-slate-500">Total: <span className="font-bold text-indigo-700">{userAssignments.reduce((s, a) => s + (a.hoursWorked || 0), 0).toFixed(2)}h</span></span>}
                        <span className="inline-flex items-center rounded-full bg-indigo-100 px-3 py-1 text-sm font-semibold text-indigo-700">{userAssignments.length} {userAssignments.length === 1 ? "slot" : "slots"}</span>
                      </div>
                    </div>
                    {assignmentsLoading ? (
                      <div className="flex items-center justify-center gap-3 p-10 text-slate-500">
                        <div className="h-5 w-5 animate-spin rounded-full border-2 border-slate-200 border-t-indigo-500" />
                        Loading your slots...
                      </div>
                    ) : userAssignments.length === 0 ? (
                      <div className="flex flex-col items-center gap-2 py-10 text-center">
                        <span className="text-4xl">🗓️</span>
                        <p className="text-sm font-medium text-slate-600">No assigned slots yet.</p>
                        <button type="button" onClick={() => setActivePage("timesheet")} className="mt-1 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 transition">Open Timesheet →</button>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="min-w-full text-left text-sm">
                          <thead className="bg-slate-50 text-slate-500">
                            <tr>{["Project","Date","Time Slot","Hours","Progress","Notes"].map(h => <th key={h} className="px-5 py-3 font-semibold">{h}</th>)}</tr>
                          </thead>
                          <tbody>
                            {userAssignments.map(a => (
                              <tr key={a._id} className="border-t border-slate-100 hover:bg-indigo-50/40 transition-colors">
                                <td className="px-5 py-3 font-medium text-slate-900">{a.projectId?.title || "—"}</td>
                                <td className="px-5 py-3 text-slate-500 text-xs">{a.date ? new Date(a.date).toLocaleDateString() : "—"}</td>
                                <td className="px-5 py-3 text-slate-500 text-xs">{a.startTime && a.endTime ? `${a.startTime} – ${a.endTime}` : "—"}</td>
                                <td className="px-5 py-3"><span className="inline-flex items-center rounded-full bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700">{a.hoursWorked ?? 0}h</span></td>
                                <td className="px-5 py-3">
                                  <div className="flex items-center gap-2">
                                    <div className="w-20 bg-slate-200 rounded-full h-2"><div className="bg-indigo-500 h-2 rounded-full" style={{ width: `${a.progress || 0}%` }} /></div>
                                    <span className="text-xs text-slate-600">{a.progress || 0}%</span>
                                  </div>
                                </td>
                                <td className="px-5 py-3 text-slate-500 text-xs max-w-[160px] truncate" title={a.notes}>{a.notes || "—"}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Assigned projects list */}
                  <div className="rounded-3xl border border-slate-200 bg-white shadow-sm overflow-hidden">
                    <div className="flex flex-col gap-3 border-b border-slate-100 bg-slate-50 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <h3 className="text-lg font-semibold text-slate-900">Your Assigned Projects</h3>
                        <p className="mt-1 text-sm text-slate-600">Manage your assigned projects and track progress.</p>
                      </div>
                      <span className="inline-flex items-center rounded-full bg-indigo-100 px-3 py-1 text-sm font-semibold text-indigo-700">
                        {userProjects.length} projects
                      </span>
                    </div>
 
                    {projectsLoading ? (
                      <div className="p-6 text-center text-slate-500">Loading projects...</div>
                    ) : userProjects.length === 0 ? (
                      <div className="p-6 text-sm text-slate-600 text-center">No projects assigned to you yet.</div>
                    ) : (
                      <div className="overflow-x-auto p-6">
                        <table className="min-w-full text-left text-sm text-slate-700">
                          <thead>
                            <tr>
                              {["Project", "Status", "Progress", "Priority", "Due Date", "Action"].map((h) => (
                                <th key={h} className="px-4 py-3 font-semibold text-slate-500">{h}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {userProjects.map((project) => (
                              <tr key={project._id} className="border-t border-slate-100 hover:bg-slate-50">
                                <td className="px-4 py-3 font-medium text-slate-900">{project.title}</td>
                                <td className="px-4 py-3">
                                  <span className={`inline-flex items-center rounded-full px-2 py-1 text-xs font-semibold ${
                                    project.status === "Completed"
                                      ? "bg-green-100 text-green-700"
                                      : "bg-blue-100 text-blue-700"
                                  }`}>
                                    {project.status}
                                  </span>
                                </td>
                                <td className="px-4 py-3">
                                  <div className="flex items-center gap-2">
                                    <div className="w-24 bg-slate-200 rounded-full h-2">
                                      <div
                                        className="bg-indigo-600 h-2 rounded-full"
                                        style={{ width: `${project.progress || 0}%` }}
                                      />
                                    </div>
                                    <span className="text-xs font-semibold text-slate-600">
                                      {project.progress || 0}%
                                    </span>
                                  </div>
                                </td>
                                <td className="px-4 py-3">
                                  <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded ${
                                    project.priority === "High"
                                      ? "bg-red-100 text-red-700"
                                      : project.priority === "Medium"
                                        ? "bg-yellow-100 text-yellow-700"
                                        : "bg-green-100 text-green-700"
                                  }`}>
                                    {project.priority}
                                  </span>
                                </td>
                                <td className="px-4 py-3 text-slate-500">
                                  {project.dueDate ? (
                                    <div className="flex items-center gap-1">
                                      {project.isOverdue && <span className="text-red-500 font-bold">⚠</span>}
                                      {new Date(project.dueDate).toLocaleDateString()}
                                    </div>
                                  ) : "—"}
                                </td>
                                <td className="px-4 py-3">
                                  <button
                                    type="button"
                                    onClick={() => setActivePage("projects")}
                                    className="text-indigo-600 hover:text-indigo-700 font-semibold text-xs"
                                  >
                                    View
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </>
              )}
            </>
          )}
 
          {/* ══════════════════════════════════════════════════════
              PROFILE PAGE
          ══════════════════════════════════════════════════════ */}
          {activePage === "profile" && (
            <UserProfile token={token} users={users} userRole={userRole} />
          )}
 
          {/* ══════════════════════════════════════════════════════
              PROJECTS PAGE
          ══════════════════════════════════════════════════════ */}
          {activePage === "projects" && (
            <Projects
              token={token}
              userRole={userRole}
              onAssignmentSuccess={() => {
                fetchUserAssignments();
              }}
            />
          )}
 
          {/* ══════════════════════════════════════════════════════
              TIMESHEET PAGE
          ══════════════════════════════════════════════════════ */}
          {activePage === "timesheet" && (
            <TimeSheet token={token} isAdmin={isAdmin} />
          )}
 
        </div>
      </main>
 
      {/* ════════════════════════════════════════════════════════
          MODALS  (rendered once, outside main)
      ════════════════════════════════════════════════════════ */}
 
      {/* Edit User Modal */}
      {editUser && (
        <div
          className="animate-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-user-title"
        >
          <div className="animate-modal-content w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 id="edit-user-title" className="mb-4 text-lg font-semibold text-slate-900">
              Edit User
            </h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <input value={editUser.firstName || ""} onChange={(e) => setEditUser({ ...editUser, firstName: e.target.value })} placeholder="First Name" className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm" />
              <input value={editUser.lastName || ""} onChange={(e) => setEditUser({ ...editUser, lastName: e.target.value })} placeholder="Last Name" className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm" />
              <input type="email" value={editUser.email || ""} onChange={(e) => setEditUser({ ...editUser, email: e.target.value })} placeholder="Email" className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm" />
              <input value={editUser.phone || ""} onChange={(e) => setEditUser({ ...editUser, phone: e.target.value })} placeholder="Phone" className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm" />
              <input value="India" disabled className="rounded-lg border bg-slate-100 px-3 py-2.5 text-sm" />
              <select value={editUser.state || ""} onChange={(e) => handleEditStateChange(e.target.value)} className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm">
                <option value="">Select State</option>
                {states.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <select value={editUser.city || ""} onChange={(e) => setEditUser({ ...editUser, city: e.target.value })} disabled={!editUser.state} className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm">
                <option value="">Select City</option>
                {cities.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <input type="date" value={editUser.dob ? editUser.dob.substring(0, 10) : ""} onChange={(e) => setEditUser({ ...editUser, dob: e.target.value })} className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm" />
              <input type="password" placeholder="New Password (optional)" value={editUser.password || ""} onChange={(e) => setEditUser({ ...editUser, password: e.target.value })} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm" />
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setEditUser(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={updateUser}
                className="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white shadow-md hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
              >
                Save changes
              </button>
            </div>
          </div>
        </div>
      )}
 
      {/* Delete Confirmation Modal */}
      {deleteUserData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-semibold text-slate-900">Confirm Delete</h3>
            <p className="mt-3 text-sm text-slate-600">
              To delete this user, type their full name:
            </p>
            <p className="mt-2 font-medium text-red-600">
              {deleteUserData.firstName} {deleteUserData.lastName}
            </p>
            <input
              type="text"
              placeholder="Type full name to confirm"
              value={confirmName}
              onChange={(e) => setConfirmName(e.target.value)}
              className="mt-4 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm focus:border-red-500 focus:outline-none"
            />
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => { setDeleteUserData(null); setConfirmName(""); }}
                className="rounded-lg border px-4 py-2 text-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  confirmName !==
                  `${deleteUserData.firstName || ""} ${deleteUserData.lastName || ""}`.trim()
                }
                onClick={deleteUser}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm text-white disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Delete User
              </button>
            </div>
          </div>
        </div>
      )}
 
      {/* Add User Modal */}
      {showAddUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="mb-4 text-lg font-semibold text-slate-900">Add New User</h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <input placeholder="First Name" value={newUser.firstName} onChange={(e) => setNewUser({ ...newUser, firstName: e.target.value })} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm" />
              <input placeholder="Last Name" value={newUser.lastName} onChange={(e) => setNewUser({ ...newUser, lastName: e.target.value })} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm" />
              <input type="email" placeholder="Email" value={newUser.email} onChange={(e) => setNewUser({ ...newUser, email: e.target.value })} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm" />
              <input placeholder="Phone" value={newUser.phone} onChange={(e) => setNewUser({ ...newUser, phone: e.target.value })} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm" />
              <input value="India" disabled className="rounded-lg border bg-slate-100 px-3 py-2.5 text-sm" />
              <select value={newUser.state} onChange={(e) => handleStateChange(e.target.value)} className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm">
                <option value="">Select State</option>
                {states.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <select value={newUser.city} onChange={(e) => setNewUser({ ...newUser, city: e.target.value })} disabled={!newUser.state} className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm">
                <option value="">Select City</option>
                {cities.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <input type="date" value={newUser.dob} onChange={(e) => setNewUser({ ...newUser, dob: e.target.value })} className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm" />
              <input type="password" placeholder="Password" value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm" />
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={() => setShowAddUser(false)} className="rounded-xl border px-4 py-2 text-sm">Cancel</button>
              <button type="button" onClick={createUser} className="rounded-xl bg-indigo-600 px-4 py-2 text-sm text-white">Create User</button>
            </div>
          </div>
        </div>
      )}

      <ToastContainer position="bottom-right" autoClose={3000} />
    </div>
  );
}