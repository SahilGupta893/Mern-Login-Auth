import { useCallback, useEffect, useMemo, useState } from "react";

// ─── Helpers ────────────────────────────────────────────────────────────────

const fmt = new Intl.DateTimeFormat("en-IN", { year: "numeric", month: "short", day: "numeric" });
const formatDate = (v) => { if (!v) return "—"; const d = new Date(v); return isNaN(d) ? "—" : fmt.format(d); };

const parseMinutes = (t) => {
  if (!t || typeof t !== "string") return null;
  const [h, m] = t.split(":").map(Number);
  if ([h, m].some(isNaN)) return null;
  return h * 60 + m;
};

const calcHours = (a) => {
  if (typeof a.hoursWorked === "number" && a.hoursWorked >= 0) return a.hoursWorked;
  const s = parseMinutes(a.startTime), e = parseMinutes(a.endTime);
  if (s === null || e === null) return 0;
  return Number(((e >= s ? e - s : e + 1440 - s) / 60).toFixed(2));
};

const projectTitle = (a, byId) => {
  if (!a.projectId) return "Untitled Project";
  if (typeof a.projectId === "object") return a.projectId.title || "Untitled Project";
  return byId[a.projectId]?.title || "Untitled Project";
};

const projectId = (ref) => {
  if (!ref) return null;
  return typeof ref === "string" ? ref : ref._id;
};

const userName = (u) => {
  if (!u) return "Unknown";
  if (u.firstName) return `${u.firstName} ${u.lastName || ""}`.trim();
  return u.email || "Unknown";
};

const exportCSV = (rows, byId, isAdmin) => {
  const headers = ["Date", ...(isAdmin ? ["User"] : []), "Project", "Start", "End", "Hours", "Progress", "Overtime", "Notes"];
  const data = rows.map(a => {
    const h = calcHours(a), ot = Math.max(0, h - 8);
    return [
      formatDate(a.date),
      ...(isAdmin ? [userName(a.userId)] : []),
      projectTitle(a, byId),
      a.startTime || "", a.endTime || "",
      h.toFixed(2),
      typeof a.progress === "number" ? `${a.progress}%` : "0%",
      ot.toFixed(2),
      a.notes || "",
    ];
  });
  const csv = [headers, ...data].map(r => r.map(f => `"${String(f).replace(/"/g, '""')}"`).join(",")).join("\n");
  const a = Object.assign(document.createElement("a"), {
    href: URL.createObjectURL(new Blob([csv], { type: "text/csv" })),
    download: `timesheet_${new Date().toISOString().slice(0, 10)}.csv`,
    style: "display:none",
  });
  document.body.append(a); a.click(); a.remove();
};

// ─── Mini Bar Chart ──────────────────────────────────────────────────────────

function BarChart({ data, title, color = "#6366f1" }) {
  const max = Math.max(...data.map(d => d.hours), 0.1);
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <p className="mb-4 text-sm font-semibold text-slate-700">{title}</p>
      <div className="space-y-2.5">
        {data.map((item, i) => (
          <div key={i} className="flex items-center gap-3">
            <span className="w-20 shrink-0 truncate text-xs text-slate-500">{item.label}</span>
            <div className="relative flex-1 h-5 rounded-full bg-slate-100 overflow-hidden">
              <div
                className="absolute left-0 top-0 h-full rounded-full transition-all duration-500"
                style={{ width: `${(item.hours / max) * 100}%`, background: color }}
              />
              <span className="absolute inset-0 flex items-center justify-center text-xs font-semibold text-slate-700">
                {item.hours.toFixed(1)}h
              </span>
            </div>
          </div>
        ))}
        {data.length === 0 && <p className="text-xs text-slate-400 text-center py-2">No data</p>}
      </div>
    </div>
  );
}

// ─── Log Form Modal ──────────────────────────────────────────────────────────

function LogModal({ token, projects, editData, onClose, onSaved }) {
  const isEdit = !!editData;
  const [form, setForm] = useState({
    projectId: editData?.projectId ? projectId(editData.projectId) : "",
    date: editData?.date ? new Date(editData.date).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10),
    startTime: editData?.startTime || "",
    endTime: editData?.endTime || "",
    hoursWorked: editData?.hoursWorked ?? "",
    progress: editData?.progress ?? "",
    notes: editData?.notes || "",
  });
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");

  // Auto-compute hours when start/end change
  useEffect(() => {
    if (form.startTime && form.endTime) {
      const s = parseMinutes(form.startTime), e = parseMinutes(form.endTime);
      if (s !== null && e !== null) {
        const h = Number(((e >= s ? e - s : e + 1440 - s) / 60).toFixed(2));
        setForm(f => ({ ...f, hoursWorked: h }));
      }
    }
  }, [form.startTime, form.endTime]);

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const submit = async () => {
    if (!form.projectId) { setErr("Please select a project"); return; }
    if (!form.startTime || !form.endTime) { setErr("Start and end time are required"); return; }
    const h = Number(form.hoursWorked);
    if (!h || h <= 0) { setErr("Hours worked must be greater than 0"); return; }

    setSaving(true); setErr("");
    try {
      const url = isEdit
        ? `http://localhost:8000/api/assignment/${editData._id}`
        : "http://localhost:8000/api/assignment/assign";
      const method = isEdit ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ ...form, hoursWorked: h, progress: Number(form.progress) || 0 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to save");
      onSaved();
    } catch (e) {
      setErr(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <h3 className="text-base font-semibold text-slate-900">{isEdit ? "Edit Time Entry" : "Log Time"}</h3>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600">✕</button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          {err && <p className="rounded-lg bg-red-50 px-4 py-2.5 text-sm text-red-700 border border-red-200">{err}</p>}

          {/* Project */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-600">Project *</label>
            <select
              value={form.projectId}
              onChange={e => set("projectId", e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
            >
              <option value="">Select a project…</option>
              {projects.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
            </select>
          </div>

          {/* Date */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-600">Date *</label>
            <input type="date" value={form.date} onChange={e => set("date", e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm focus:border-indigo-500 focus:outline-none" />
          </div>

          {/* Start / End */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600">Start Time *</label>
              <input type="time" value={form.startTime} onChange={e => set("startTime", e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm focus:border-indigo-500 focus:outline-none" />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600">End Time *</label>
              <input type="time" value={form.endTime} onChange={e => set("endTime", e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm focus:border-indigo-500 focus:outline-none" />
            </div>
          </div>

          {/* Hours (computed) */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-600">
              Hours Worked <span className="font-normal text-slate-400">(auto-computed)</span>
            </label>
            <input type="number" min="0" step="0.25" value={form.hoursWorked}
              onChange={e => set("hoursWorked", e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm focus:border-indigo-500 focus:outline-none" />
          </div>

          {/* Progress */}
          <div>
            <label className="mb-1.5 flex items-center justify-between text-xs font-semibold text-slate-600">
              <span>Progress on Project</span>
              <span className="font-bold text-indigo-600">{form.progress || 0}%</span>
            </label>
            <input type="range" min="0" max="100" step="5"
              value={form.progress || 0} onChange={e => set("progress", e.target.value)}
              className="w-full accent-indigo-600" />
          </div>

          {/* Notes */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-600">Notes</label>
            <textarea rows={2} value={form.notes} onChange={e => set("notes", e.target.value)}
              placeholder="What did you work on?"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm resize-none focus:border-indigo-500 focus:outline-none" />
          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-3 border-t border-slate-100 px-6 py-4">
          <button type="button" onClick={onClose}
            className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50">
            Cancel
          </button>
          <button type="button" onClick={submit} disabled={saving}
            className="rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 transition">
            {saving ? "Saving…" : isEdit ? "Save Changes" : "Log Time"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Main Component ──────────────────────────────────────────────────────────

export default function TimeSheet({ token, isAdmin }) {
  const [assignments, setAssignments] = useState([]);
  const [projectsById, setProjectsById] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Filters
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [projectFilter, setProjectFilter] = useState("");
  const [sortBy, setSortBy] = useState("date-desc");

  // Pagination
  const [page, setPage] = useState(1);
  const PER_PAGE = 10;

  // UI toggles
  const [showCharts, setShowCharts] = useState(true);
  const [showLogModal, setShowLogModal] = useState(false);
  const [editEntry, setEditEntry] = useState(null);

  // Timer
  const [timerProject, setTimerProject] = useState("");
  const [timerStart, setTimerStart] = useState(null);
  const [timerElapsed, setTimerElapsed] = useState(0);

  // ── Fetch ──────────────────────────────────────────────────────────────────

  const fetchAll = useCallback(async () => {
    if (!token) { setError("Missing token"); setLoading(false); return; }
    setLoading(true); setError("");
    try {
      const endpoint = isAdmin
        ? "http://localhost:8000/api/assignment/all"
        : "http://localhost:8000/api/assignment/my";

      const res = await fetch(endpoint, { headers: { Authorization: `Bearer ${token}` } });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to load");

      const list = data.assignments || [];
      setAssignments(list);

      // Fetch projects map only if any projectId is a bare string (not populated)
      const needsLookup = list.some(a => a.projectId && typeof a.projectId === "string");
      if (needsLookup) {
        const pr = await fetch("http://localhost:8000/api/projects", { headers: { Authorization: `Bearer ${token}` } });
        const pd = await pr.json();
        if (pr.ok) {
          setProjectsById((pd.projects || []).reduce((m, p) => ({ ...m, [p._id]: p }), {}));
        }
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [token, isAdmin]);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  // ── Timer ──────────────────────────────────────────────────────────────────

  useEffect(() => {
    if (!timerStart) return;
    const id = setInterval(() => setTimerElapsed(Math.floor((Date.now() - timerStart) / 1000)), 1000);
    return () => clearInterval(id);
  }, [timerStart]);

  const fmtTimer = (s) =>
    `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

  const stopTimer = async () => {
    if (!timerStart || !timerProject) return;
    const end = new Date();
    const h = Number(((end - timerStart) / 3_600_000).toFixed(2));
    const toTime = (d) => d.toTimeString().slice(0, 5);

    try {
      const res = await fetch("http://localhost:8000/api/assignment/assign", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          projectId: timerProject,
          date: new Date().toISOString().slice(0, 10),
          startTime: toTime(new Date(timerStart)),
          endTime: toTime(end),
          hoursWorked: h,
          progress: 0,
          notes: `Timer session — ${h.toFixed(2)}h`,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Save failed");
      fetchAll();
    } catch (e) {
      setError(e.message);
    } finally {
      setTimerStart(null);
      setTimerElapsed(0);
      setTimerProject("");
    }
  };

  // ── Delete ─────────────────────────────────────────────────────────────────

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this entry?")) return;
    try {
      const res = await fetch(`http://localhost:8000/api/assignment/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);
      setAssignments(prev => prev.filter(a => a._id !== id));
    } catch (e) {
      setError(e.message);
    }
  };

  // ── Derived data ───────────────────────────────────────────────────────────

  const uniqueProjects = useMemo(() => {
    const map = new Map();
    assignments.forEach(a => {
      const id = projectId(a.projectId);
      const title = projectTitle(a, projectsById);
      if (id && !map.has(id)) map.set(id, title);
    });
    return [...map.entries()].map(([id, title]) => ({ id, title }));
  }, [assignments, projectsById]);

  const filtered = useMemo(() => {
    const sl = search.toLowerCase();
    return assignments.filter(a => {
      if (sl) {
        const t = projectTitle(a, projectsById).toLowerCase();
        const u = isAdmin ? userName(a.userId).toLowerCase() : "";
        const n = (a.notes || "").toLowerCase();
        if (!t.includes(sl) && !u.includes(sl) && !n.includes(sl)) return false;
      }
      if (dateFrom && new Date(a.date) < new Date(dateFrom)) return false;
      if (dateTo) { const d = new Date(dateTo); d.setHours(23, 59, 59); if (new Date(a.date) > d) return false; }
      if (projectFilter && projectId(a.projectId) !== projectFilter) return false;
      return true;
    }).sort((a, b) => {
      const [field, order] = sortBy.split("-");
      let av, bv;
      if (field === "date") { av = new Date(a.date); bv = new Date(b.date); }
      else if (field === "hours") { av = calcHours(a); bv = calcHours(b); }
      else if (field === "project") { av = projectTitle(a, projectsById); bv = projectTitle(b, projectsById); }
      else if (field === "user") { av = userName(a.userId); bv = userName(b.userId); }
      else { av = bv = 0; }
      if (av < bv) return order === "asc" ? -1 : 1;
      if (av > bv) return order === "asc" ? 1 : -1;
      return 0;
    });
  }, [assignments, search, dateFrom, dateTo, projectFilter, sortBy, projectsById, isAdmin]);

  const paginated = useMemo(() => filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE), [filtered, page]);
  const totalPages = Math.ceil(filtered.length / PER_PAGE);
  const totalHours = useMemo(() => filtered.reduce((s, a) => s + calcHours(a), 0), [filtered]);
  const overtime = useMemo(() => filtered.reduce((s, a) => s + Math.max(0, calcHours(a) - 8), 0), [filtered]);

  // Chart data
  const chartByProject = useMemo(() => {
    const m = new Map();
    filtered.forEach(a => {
      const t = projectTitle(a, projectsById);
      m.set(t, (m.get(t) || 0) + calcHours(a));
    });
    return [...m.entries()].map(([label, hours]) => ({ label, hours })).sort((a, b) => b.hours - a.hours).slice(0, 6);
  }, [filtered, projectsById]);

  const chartByDay = useMemo(() => {
    const days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(); d.setDate(d.getDate() - (6 - i));
      return d.toISOString().slice(0, 10);
    });
    const m = Object.fromEntries(days.map(d => [d, 0]));
    filtered.forEach(a => {
      const ds = new Date(a.date).toISOString().slice(0, 10);
      if (ds in m) m[ds] += calcHours(a);
    });
    return days.map(d => ({
      label: new Date(d).toLocaleDateString("en-IN", { weekday: "short" }),
      hours: Number(m[d].toFixed(2)),
    }));
  }, [filtered]);

  // ─── Render ────────────────────────────────────────────────────────────────

  if (loading) return (
    <div className="flex items-center justify-center gap-3 p-16 text-slate-500">
      <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-200 border-t-indigo-500" />
      Loading timesheet…
    </div>
  );

  return (
    <div className="space-y-6">

      {/* ── Error ── */}
      {error && (
        <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span>{error}</span>
          <button onClick={() => setError("")} className="ml-4 text-red-500 hover:text-red-700">✕</button>
        </div>
      )}

      {/* ── Stat cards ── */}
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { label: "Total Logged Hours", value: `${totalHours.toFixed(2)}h`, color: "text-indigo-700", bg: "bg-indigo-50" },
          { label: "Overtime Hours", value: `${overtime.toFixed(2)}h`, color: "text-red-600", bg: "bg-red-50" },
          { label: "Entries (filtered)", value: filtered.length, color: "text-slate-900", bg: "bg-slate-50" },
        ].map(({ label, value, color, bg }) => (
          <div key={label} className={`rounded-2xl border border-slate-200 ${bg} p-5 shadow-sm`}>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
            <p className={`mt-2 text-3xl font-bold ${color}`}>{value}</p>
          </div>
        ))}
      </div>

      {/* ── Timer ── */}
      {!isAdmin && (
        <div className="rounded-2xl border border-indigo-100 bg-indigo-50/60 p-5 shadow-sm">
          <p className="mb-3 text-sm font-semibold text-indigo-800">⏱ Live Time Tracker</p>
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={timerProject}
              onChange={e => setTimerProject(e.target.value)}
              disabled={!!timerStart}
              className="rounded-lg border border-indigo-200 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none disabled:opacity-60"
            >
              <option value="">Select project…</option>
              {uniqueProjects.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
            </select>

            <span className="min-w-[6rem] rounded-lg bg-white px-3 py-2 text-center font-mono text-sm font-bold text-indigo-700 border border-indigo-200">
              {fmtTimer(timerElapsed)}
            </span>

            {!timerStart ? (
              <button
                onClick={() => { if (!timerProject) { setError("Select a project first"); return; } setTimerStart(Date.now()); setTimerElapsed(0); }}
                className="rounded-lg bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700 transition"
              >▶ Start</button>
            ) : (
              <button onClick={stopTimer}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 transition animate-pulse">
                ⏹ Stop & Save
              </button>
            )}
          </div>
        </div>
      )}

      {/* ── Filters & Actions ── */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          {/* Search */}
          <div className="relative flex-1 min-w-52">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">🔍</span>
            <input
              type="text"
              placeholder="Search project, user, notes…"
              value={search}
              onChange={e => { setSearch(e.target.value); setPage(1); }}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          {/* Date range */}
          <input type="date" value={dateFrom} onChange={e => { setDateFrom(e.target.value); setPage(1); }}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none" />
          <span className="text-xs text-slate-400">→</span>
          <input type="date" value={dateTo} onChange={e => { setDateTo(e.target.value); setPage(1); }}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none" />

          {/* Project filter */}
          {uniqueProjects.length > 0 && (
            <select value={projectFilter} onChange={e => { setProjectFilter(e.target.value); setPage(1); }}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none">
              <option value="">All Projects</option>
              {uniqueProjects.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
            </select>
          )}

          {/* Sort */}
          <select value={sortBy} onChange={e => setSortBy(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none">
            <option value="date-desc">Date (Newest)</option>
            <option value="date-asc">Date (Oldest)</option>
            <option value="hours-desc">Hours ↓</option>
            <option value="hours-asc">Hours ↑</option>
            <option value="project-asc">Project A–Z</option>
            {isAdmin && <option value="user-asc">User A–Z</option>}
          </select>

          {/* Clear */}
          {(search || dateFrom || dateTo || projectFilter) && (
            <button onClick={() => { setSearch(""); setDateFrom(""); setDateTo(""); setProjectFilter(""); setPage(1); }}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-500 hover:bg-slate-50">
              Clear ✕
            </button>
          )}
        </div>

        {/* Action buttons */}
        <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4">
          {!isAdmin && (
            <button onClick={() => { setEditEntry(null); setShowLogModal(true); }}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 transition shadow-sm">
              + Log Time
            </button>
          )}
          <button onClick={() => setShowCharts(s => !s)}
            className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 transition">
            {showCharts ? "Hide Charts" : "Show Charts"}
          </button>
          <button onClick={() => exportCSV(filtered, projectsById, isAdmin)}
            className="rounded-xl border border-green-200 bg-green-50 px-4 py-2 text-sm font-medium text-green-700 hover:bg-green-100 transition">
            ↓ Export CSV
          </button>
          <button onClick={fetchAll}
            className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 transition">
            ↺ Refresh
          </button>
        </div>
      </div>

      {/* ── Charts ── */}
      {showCharts && filtered.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          <BarChart data={chartByDay} title="Hours — Last 7 Days" color="#6366f1" />
          <BarChart data={chartByProject} title="Hours by Project" color="#10b981" />
        </div>
      )}

      {/* ── Table ── */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-6 py-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Timesheet Log</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {isAdmin ? "All user time records." : "Your personal time records."}
            </p>
          </div>
          <span className="rounded-full bg-indigo-100 px-3 py-1 text-xs font-semibold text-indigo-700">
            {filtered.length} {filtered.length === 1 ? "entry" : "entries"}
          </span>
        </div>

        {filtered.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-14 text-center">
            <span className="text-4xl">🕐</span>
            <p className="text-sm font-medium text-slate-600">
              {assignments.length === 0 ? "No time entries yet." : "No entries match your filters."}
            </p>
            {!isAdmin && assignments.length === 0 && (
              <button onClick={() => setShowLogModal(true)}
                className="mt-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700">
                Log Your First Entry →
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/80 text-xs font-semibold text-slate-500 uppercase tracking-wide">
                    <th className="px-5 py-3">Date</th>
                    {isAdmin && <th className="px-5 py-3">User</th>}
                    <th className="px-5 py-3">Project</th>
                    <th className="px-5 py-3">Time Slot</th>
                    <th className="px-5 py-3">Hours</th>
                    <th className="px-5 py-3">Progress</th>
                    <th className="px-5 py-3">Overtime</th>
                    <th className="px-5 py-3">Notes</th>
                    <th className="px-5 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {paginated.map(a => {
                    const h = calcHours(a);
                    const ot = Math.max(0, h - 8);
                    const prog = typeof a.progress === "number" ? a.progress : 0;
                    return (
                      <tr key={a._id} className="border-t border-slate-100 hover:bg-slate-50/60 transition-colors">
                        <td className="px-5 py-3.5 text-slate-600 whitespace-nowrap">{formatDate(a.date)}</td>
                        {isAdmin && (
                          <td className="px-5 py-3.5 font-medium text-slate-900">{userName(a.userId)}</td>
                        )}
                        <td className="px-5 py-3.5 font-medium text-slate-900 max-w-[160px] truncate">
                          {projectTitle(a, projectsById)}
                        </td>
                        <td className="px-5 py-3.5 text-slate-500 whitespace-nowrap text-xs">
                          {a.startTime && a.endTime ? `${a.startTime} – ${a.endTime}` : "—"}
                        </td>
                        <td className="px-5 py-3.5">
                          <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${h > 8 ? "bg-red-100 text-red-700" : "bg-blue-50 text-blue-700"}`}>
                            {h.toFixed(2)}h
                          </span>
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-2">
                            <div className="w-16 bg-slate-200 rounded-full h-1.5">
                              <div className="bg-indigo-500 h-1.5 rounded-full" style={{ width: `${prog}%` }} />
                            </div>
                            <span className="text-xs text-slate-600">{prog}%</span>
                          </div>
                        </td>
                        <td className="px-5 py-3.5">
                          {ot > 0
                            ? <span className="text-xs font-semibold text-red-600">+{ot.toFixed(2)}h</span>
                            : <span className="text-xs text-slate-400">—</span>}
                        </td>
                        <td className="px-5 py-3.5 text-slate-500 text-xs max-w-[140px] truncate" title={a.notes}>
                          {a.notes || "—"}
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex gap-1.5">
                            {!isAdmin && (
                              <button onClick={() => { setEditEntry(a); setShowLogModal(true); }}
                                className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 transition">
                                Edit
                              </button>
                            )}
                            {(isAdmin) && (
                              <button onClick={() => handleDelete(a._id)}
                                className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100 transition">
                                Delete
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-slate-100 px-6 py-4">
                <p className="text-xs text-slate-500">
                  Showing {(page - 1) * PER_PAGE + 1}–{Math.min(page * PER_PAGE, filtered.length)} of {filtered.length}
                </p>
                <div className="flex items-center gap-2">
                  <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs disabled:opacity-40 hover:bg-slate-50">← Prev</button>
                  <span className="text-xs text-slate-600">Page {page} / {totalPages}</span>
                  <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs disabled:opacity-40 hover:bg-slate-50">Next →</button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* ── Log / Edit Modal ── */}
      {showLogModal && (
        <LogModal
          token={token}
          projects={uniqueProjects}
          editData={editEntry}
          onClose={() => { setShowLogModal(false); setEditEntry(null); }}
          onSaved={() => { setShowLogModal(false); setEditEntry(null); fetchAll(); }}
        />
      )}
    </div>
  );
}