import { useCallback, useEffect, useState } from "react";
import { toast } from "react-toastify";

const API = "http://localhost:8000/api/projects";

function parseStoredValue(value) {
  if (!value) return null;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

function getStoredUserId() {
  const raw =
    parseStoredValue(localStorage.getItem("user")) ||
    parseStoredValue(localStorage.getItem("userInfo")) ||
    parseStoredValue(localStorage.getItem("userData"));
  if (raw && typeof raw === "object") {
    return raw._id || raw.id || raw.userId || raw.uid || raw.user_id || null;
  }
  return localStorage.getItem("userId");
}

function formatTime(date) {
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${hours}:${minutes}`;
}

function addHoursToTime(date, hours) {
  const newDate = new Date(date);
  newDate.setHours(newDate.getHours() + hours);
  return formatTime(newDate);
}

export default function Projects({ token, userRole, onAssignmentSuccess }) {
  const isAdmin = userRole === "admin";
  const [projects, setProjects] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [editProject, setEditProject] = useState(null);
  const [progressUpdate, setProgressUpdate] = useState({ id: null, progress: 0 });
  const [projectAssignments, setProjectAssignments] = useState({});
  const [myAssignments, setMyAssignments] = useState([]);
  const [selectedProject, setSelectedProject] = useState(null);
  const [showDetails, setShowDetails] = useState(false);

  const userId = getStoredUserId();

  const storedToken = parseStoredValue(
    localStorage.getItem("token") ||
      localStorage.getItem("accessToken") ||
      localStorage.getItem("authToken") ||
      localStorage.getItem("jwt")
  );

  const authToken =
    token ||
    (typeof storedToken === "string"
      ? storedToken
      : storedToken?.token ||
        storedToken?.accessToken ||
        storedToken?.authToken ||
        storedToken?.jwt ||
        null);

  const [formData, setFormData] = useState({
    title: "",
    description: "",
    technologies: "",
    projectLink: "",
    priority: "Medium",
    status: "Active",
    startDate: "",
    startTime: "",
    endTime: "",
    progress: 0,
  });

  const [assignmentModal, setAssignmentModal] = useState({
    projectId: null,
    date: "",
    startTime: "",
    endTime: "",
    hoursWorked: "",
    progress: "",
    notes: "",
  });

  const [showAssignmentModal, setShowAssignmentModal] = useState(false);

  const fetchProjects = async () => {
    const res = await fetch(API);
    const data = await res.json();
    const projects = data.projects || [];
    setProjects(projects);

    if (selectedProject?._id) {
      const refreshed = projects.find((p) => p._id === selectedProject._id);
      if (refreshed) setSelectedProject(refreshed);
    }
  };

  const fetchMyAssignments = useCallback(async () => {
    if (!authToken) return;
    try {
      const res = await fetch("http://localhost:8000/api/assignment/my", {
        headers: {
          Authorization: `Bearer ${authToken}`,
        },
      });
      const data = await res.json();
      setMyAssignments(data.assignments || []);
    } catch (err) {
      console.error("fetchMyAssignments error", err);
    }
  }, [authToken]);

  const fetchProjectAssignments = useCallback(async () => {
    if (!authToken) return;

    try {
      const res = await fetch("http://localhost:8000/api/assignment/all", {
        headers: {
          Authorization: `Bearer ${authToken}`,
        },
      });
      const data = await res.json();
      const grouped = (data.assignments || []).reduce((acc, assignment) => {
        const pid = assignment.projectId?._id;
        if (!pid) return acc;
        acc[pid] = acc[pid] || [];
        acc[pid].push(assignment);
        return acc;
      }, {});
      setProjectAssignments(grouped);
    } catch (err) {
      console.error("fetchProjectAssignments error", err);
    }
  }, [authToken]);

  useEffect(() => {
    fetchProjects();
    if (authToken) {
      if (isAdmin) {
        fetchProjectAssignments();
      } else {
        fetchMyAssignments();
      }
    }
  }, [isAdmin, authToken, fetchMyAssignments, fetchProjectAssignments]);

  const resetAssignmentModal = () => {
    setAssignmentModal({
      projectId: null,
      date: new Date().toISOString().slice(0, 10),
      startTime: formatTime(new Date()),
      endTime: addHoursToTime(new Date(), 2),
      hoursWorked: "",
      progress: "",
      notes: "",
    });
  };

  const openAssignmentModal = (projectId) => {
    setAssignmentModal({
      projectId,
      date: new Date().toISOString().slice(0, 10),
      startTime: formatTime(new Date()),
      endTime: addHoursToTime(new Date(), 2),
      hoursWorked: "",
      progress: "",
      notes: "",
    });
    setShowAssignmentModal(true);
  };

  const closeAssignmentModal = () => {
    setShowAssignmentModal(false);
    resetAssignmentModal();
  };

  const handleSubmit = async () => {
    if (!formData.title || !formData.description) {
      alert("Title & Description required");
      return;
    }

    try {
      const payload = {
        ...formData,
        progress: Number(formData.progress) || 0,
        technologies: formData.technologies
          ? formData.technologies.split(",").map((t) => t.trim())
          : [],
      };

      const method = editProject ? "PUT" : "POST";
      const url = editProject ? `${API}/${editProject._id}` : API;

      const res = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.message || "Failed");
      }

      toast.success(editProject ? "Project Updated 🚀" : "Project Created 🚀");
      setShowModal(false);
      setEditProject(null);
      setFormData({
        title: "",
        description: "",
        technologies: "",
        projectLink: "",
        priority: "Medium",
        status: "Active",
        startDate: "",
        startTime: "",
        endTime: "",
        progress: 0,
      });
      fetchProjects();
    } catch (err) {
      toast.error(err.message || "Operation failed");
    }
  };

  const deleteProject = async (id) => {
    try {
      const res = await fetch(`${API}/${id}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${authToken}`,
        },
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || "Delete failed");
      }
      toast.success(data.message || "Project deleted");
      if (selectedProject?._id === id) {
        setSelectedProject(null);
        setShowDetails(false);
      }
      fetchProjects();
      if (isAdmin) fetchProjectAssignments();
    } catch (err) {
      toast.error(err.message || "Delete failed");
    }
  };

  const startProgressUpdate = (project) => {
    setProgressUpdate({ id: project._id, progress: Number(project.progress) || 0 });
  };

  const saveProjectProgress = async (project) => {
    const progress = Number(progressUpdate.progress) || 0;

    try {
      const res = await fetch(`${API}/${project._id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          progress,
          status: progress >= 100 ? "Completed" : project.status,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Unable to update progress");

      toast.success("Project progress updated");
      if (selectedProject?._id === project._id) {
        setSelectedProject(data.project || project);
      }
      setProgressUpdate({ id: null, progress: 0 });
      fetchProjects();
      if (onAssignmentSuccess) {
        onAssignmentSuccess();
      }
    } catch (err) {
      toast.error(err.message || "Progress update failed");
      console.error("saveProjectProgress error", err);
    }
  };

  const assignProject = async () => {
    try {
      if (!authToken) {
        toast.error("User not logged in ❌");
        return;
      }

      if (!assignmentModal.projectId) {
        toast.error("Project not selected");
        return;
      }

      const body = {
        projectId: assignmentModal.projectId,
        date: assignmentModal.date,
        startTime: assignmentModal.startTime || "10:00",
        endTime: assignmentModal.endTime || "12:00",
        hoursWorked: assignmentModal.hoursWorked || 0,
        progress: assignmentModal.progress || 0,
        notes: assignmentModal.notes || "",
      };

      if (userId) body.userId = userId;

      console.log("assignProject request", { body });

      const res = await fetch("http://localhost:8000/api/assignment/assign", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(body),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Assignment failed");

      toast.success("Project assigned ✅");
      setShowAssignmentModal(false);
      resetAssignmentModal();
      fetchProjects();
      fetchMyAssignments();
      
      if (onAssignmentSuccess) {
        onAssignmentSuccess();
      }
    } catch (err) {
      toast.error(err.message || "Assignment failed ❌");
      console.error("assignProject error", err);
    }
  };

  console.log(token);

  return (
    <div>
      <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold">Projects</h2>
          <p className="mt-2 text-sm text-slate-600">
            {isAdmin
              ? "Manage projects and watch user assignments."
              : "Choose a project and assign it to yourself."}
          </p>
        </div>
        {isAdmin && (
          <button
            onClick={() => {
              setShowModal(true);
              setEditProject(null);
            }}
            className="btn-modern"
          >
            + Add Project
          </button>
        )}
      </div>

      {/* Project Cards */}
      <div className="project-grid grid gap-8 md:grid-cols-2 lg:grid-cols-3">
        {projects.map((p) => (
          <div
            key={p._id}
            className="project-card group relative overflow-hidden rounded-3xl bg-white p-6 shadow-md border border-slate-200 transition-all duration-300 hover:-translate-y-2 dark:bg-slate-800"
            style={{ minHeight: 420 }}
          >
            {/* Gradient top border */}
            <div className="absolute top-0 left-0 h-1 w-full bg-linear-to-r from-indigo-500 to-purple-500" />

            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">{p.title}</h3>

              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  p.priority === "High"
                    ? "bg-red-100 text-red-700"
                    : p.priority === "Medium"
                      ? "bg-yellow-100 text-yellow-700"
                      : "bg-green-100 text-green-700"
                }`}
              >
                {p.priority}
              </span>
            </div>

            <p className="mt-3 text-sm text-slate-600 line-clamp-3">
              {p.description}
            </p>

            {/* Technologies */}
            <div className="mt-4 flex flex-wrap gap-2">
              {p.technologies?.map((tech, i) => (
                <span key={i} className="tech-pill">
                  {tech}
                </span>
              ))}
            </div>

            {/* Progress Bar */}
            <div className="mt-4">
              <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-slate-500">
                <span>Progress</span>
                <span>{p.progress}%</span>
              </div>

              <div className="mt-1 h-2 w-full rounded-full bg-slate-200">
                <div
                  className="h-2 rounded-full bg-indigo-600 transition-all"
                  style={{ width: `${p.progress}%` }}
                />
              </div>
            </div>

            {isAdmin && projectAssignments[p._id] && projectAssignments[p._id].length > 0 && (
              <div className="mt-4 rounded-2xl bg-slate-50 px-4 py-3 text-sm text-slate-700">
                <p className="font-semibold text-slate-900">Assigned Users</p>
                <p>{projectAssignments[p._id].length} user(s) assigned</p>
                <div className="mt-2 space-y-1 text-xs text-slate-600">
                  {projectAssignments[p._id].slice(0, 3).map((assignment) => (
                    <div key={assignment._id}>
                      {assignment.userId?.firstName || assignment.userId?.email} — {assignment.date ? new Date(assignment.date).toLocaleDateString() : "—"}
                    </div>
                  ))}
                  {projectAssignments[p._id].length > 3 && (
                    <div>+{projectAssignments[p._id].length - 3} more</div>
                  )}
                </div>
              </div>
            )}

            {/* Footer */}
            <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <span
                className={`text-xs font-semibold ${
                  p.status === "Completed"
                    ? "text-emerald-600"
                    : "text-indigo-600"
                }`}
              >
                {p.status}
              </span>

              <div className="flex flex-wrap items-center justify-end gap-3 text-sm">
                <button
                  onClick={() => {
                    setSelectedProject(p);
                    setShowDetails(true);
                  }}
                  className="btn-modern outline text-sm"
                >
                  View Details
                </button>

                {isAdmin && (
                  <>
                    <button
                      onClick={() => {
                        setEditProject(p);
                        setFormData({
                          ...p,
                          technologies: Array.isArray(p.technologies)
                            ? p.technologies.join(", ")
                            : p.technologies || "",
                          progress: Number(p.progress) || 0,
                        });
                        setShowModal(true);
                      }}
                      className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-3 py-2 text-sm font-medium text-indigo-700 transition hover:bg-indigo-100"
                    >
                      Edit
                    </button>

                    <button
                      onClick={() => deleteProject(p._id)}
                      className="inline-flex items-center rounded-full border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700 transition hover:bg-red-100"
                    >
                      Delete
                    </button>
                  </>
                )}

                {!isAdmin && (
                  <button
                    onClick={() => openAssignmentModal(p._id)}
                    disabled={!authToken || myAssignments.some((assignment) => assignment.projectId?._id === p._id)}
                    className={`btn-modern secondary text-sm min-w-[108px] ${!authToken || myAssignments.some((assignment) => assignment.projectId?._id === p._id) ? "cursor-not-allowed opacity-50" : ""}`}
                  >
                    {myAssignments.some((assignment) => assignment.projectId?._id === p._id)
                      ? "Assigned"
                      : "Assign"}
                  </button>
                )}

                {isAdmin && (
                  <button
                    onClick={() => startProgressUpdate(p)}
                    className="inline-flex items-center rounded-full border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-700 transition hover:border-slate-400 hover:text-indigo-700"
                  >
                    Update Progress
                  </button>
                )}
              </div>
            </div>

            {progressUpdate.id === p._id && (
              <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center justify-between gap-3 text-sm text-slate-700">
                  <span>Progress</span>
                  <span className="font-semibold">{progressUpdate.progress}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={progressUpdate.progress}
                  onChange={(e) =>
                    setProgressUpdate((prev) => ({
                      ...prev,
                      progress: Number(e.target.value),
                    }))
                  }
                  className="mt-3 w-full"
                />
                <div className="mt-3 flex justify-end gap-2">
                  <button
                    onClick={() => setProgressUpdate({ id: null, progress: 0 })}
                    className="rounded-lg border px-3 py-2 text-sm"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => saveProjectProgress(p)}
                    className="rounded-lg bg-indigo-600 px-3 py-2 text-sm text-white"
                  >
                    Save
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="modal-panel w-full max-w-md p-6 shadow-xl">
            <h3 className="mb-4 text-lg font-semibold">
              {editProject ? "Edit Project" : "Add Project"}
            </h3>

            <input
              placeholder="Project Title"
              value={formData.title}
              onChange={(e) =>
                setFormData({ ...formData, title: e.target.value })
              }
              className="mb-3 w-full rounded-xl border px-4 py-2"
            />

            <textarea
              placeholder="Project Description"
              value={formData.description}
              onChange={(e) =>
                setFormData({ ...formData, description: e.target.value })
              }
              className="mb-3 w-full rounded-xl border px-4 py-2"
            />

            <input
              placeholder="Technologies (React, Node, MongoDB)"
              value={formData.technologies}
              onChange={(e) =>
                setFormData({ ...formData, technologies: e.target.value })
              }
              className="mb-3 w-full rounded-xl border px-4 py-2"
            />

            <input
              placeholder="Project Link"
              value={formData.projectLink}
              onChange={(e) =>
                setFormData({ ...formData, projectLink: e.target.value })
              }
              className="mb-3 w-full rounded-xl border px-4 py-2"
            />

            <input
              type="date"
              value={formData.startDate}
              onChange={(e) =>
                setFormData({ ...formData, startDate: e.target.value })
              }
              className="mb-3 w-full rounded-xl border px-4 py-2"
            />

            <input
              type="time"
              value={formData.startTime}
              onChange={(e) =>
                setFormData({ ...formData, startTime: e.target.value })
              }
            />

            <input
              type="time"
              value={formData.endTime}
              onChange={(e) =>
                setFormData({ ...formData, endTime: e.target.value })
              }
            />

            <input
              type="range"
              min="0"
              max="100"
              value={formData.progress}
              onChange={(e) =>
                setFormData({ ...formData, progress: e.target.value })
              }
            />

            <p>{formData.progress}% Completed</p>

            <select
              value={formData.priority}
              onChange={(e) =>
                setFormData({ ...formData, priority: e.target.value })
              }
              className="mb-3 w-full rounded-xl border px-4 py-2"
            >
              <option>Low</option>
              <option>Medium</option>
              <option>High</option>
            </select>

            <select
              value={formData.status}
              onChange={(e) =>
                setFormData({ ...formData, status: e.target.value })
              }
              className="mb-4 w-full rounded-xl border px-4 py-2"
            >
              <option>Active</option>
              <option>Completed</option>
            </select>

            <div className="flex justify-end gap-3">
              <button
                onClick={() => setShowModal(false)}
                className="btn-modern secondary rounded-lg px-4 py-2"
              >
                Cancel
              </button>

              <button
                onClick={handleSubmit}
                className="btn-modern rounded-lg px-4 py-2"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {showAssignmentModal && (
        <div className="fixed inset-0 flex items-center justify-center bg-black/40 backdrop-blur-sm px-4 py-8">
          <div className="modal-panel w-full max-w-md p-6 shadow-xl">
            <h3 className="mb-4 text-lg font-semibold">Assign Project</h3>
            <label className="mb-2 block text-sm font-medium text-slate-600">Date</label>
            <input
              type="date"
              value={assignmentModal.date}
              onChange={(e) =>
                setAssignmentModal({ ...assignmentModal, date: e.target.value })
              }
              className="mb-3 w-full rounded-xl border px-4 py-2"
            />
            <label className="mb-2 block text-sm font-medium text-slate-600">Start Time</label>
            <input
              type="time"
              value={assignmentModal.startTime}
              onChange={(e) =>
                setAssignmentModal({ ...assignmentModal, startTime: e.target.value })
              }
              className="mb-3 w-full rounded-xl border px-4 py-2"
            />
            <label className="mb-2 block text-sm font-medium text-slate-600">End Time</label>
            <input
              type="time"
              value={assignmentModal.endTime}
              onChange={(e) =>
                setAssignmentModal({ ...assignmentModal, endTime: e.target.value })
              }
              className="mb-3 w-full rounded-xl border px-4 py-2"
            />
            <label className="mb-2 block text-sm font-medium text-slate-600">Hours Worked (optional)</label>
            <input
              type="number"
              min="0"
              step="0.25"
              value={assignmentModal.hoursWorked}
              onChange={(e) =>
                setAssignmentModal({ ...assignmentModal, hoursWorked: e.target.value })
              }
              className="mb-3 w-full rounded-xl border px-4 py-2"
            />
            <label className="mb-2 block text-sm font-medium text-slate-600">Progress (%)</label>
            <input
              type="number"
              min="0"
              max="100"
              step="1"
              value={assignmentModal.progress}
              onChange={(e) =>
                setAssignmentModal({ ...assignmentModal, progress: e.target.value })
              }
              className="mb-3 w-full rounded-xl border px-4 py-2"
              placeholder="0-100"
            />
            <label className="mb-2 block text-sm font-medium text-slate-600">Notes</label>
            <textarea
              value={assignmentModal.notes}
              onChange={(e) =>
                setAssignmentModal({ ...assignmentModal, notes: e.target.value })
              }
              className="mb-4 w-full rounded-xl border px-4 py-2"
              placeholder="Add a note (optional)"
            />
            <div className="flex justify-end gap-3">
              <button
                onClick={closeAssignmentModal}
                className="btn-modern secondary rounded-lg px-4 py-2"
              >
                Cancel
              </button>
              <button
                onClick={() => assignProject(assignmentModal)}
                className="btn-modern rounded-lg px-4 py-2"
              >
                Assign
              </button>
            </div>
          </div>
        </div>
      )}

      {showDetails && selectedProject && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 backdrop-blur-sm px-4 py-8"
          onClick={() => setShowDetails(false)}
        >
          <div
            className="w-full max-w-2xl rounded-[28px] border border-slate-200 bg-white p-8 shadow-2xl dark:bg-slate-900 dark:border-slate-700"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
                  {selectedProject.title}
                </h3>
                <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                  {selectedProject.priority} priority · {selectedProject.status}
                </p>
              </div>
              <button
                onClick={() => setShowDetails(false)}
                className="text-slate-500 transition hover:text-slate-900 dark:hover:text-white"
              >
                Close
              </button>
            </div>

            <div className="mt-6 grid gap-6 md:grid-cols-2">
              <div className="rounded-3xl bg-slate-50 p-6 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                <h4 className="mb-3 text-sm font-semibold uppercase tracking-wide text-indigo-600">
                  Description
                </h4>
                <p className="text-sm leading-6">{selectedProject.description}</p>
              </div>

              <div className="space-y-4">
                <div className="rounded-3xl bg-slate-50 p-6 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  <h4 className="mb-3 text-sm font-semibold uppercase tracking-wide text-indigo-600">
                    Schedule
                  </h4>
                  <p className="text-sm">Start: {selectedProject.startDate || "TBD"} {selectedProject.startTime || ""}</p>
                  <p className="text-sm mt-2">End: {selectedProject.endDate || "TBD"} {selectedProject.endTime || ""}</p>
                </div>

                <div className="rounded-3xl bg-slate-50 p-6 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  <h4 className="mb-3 text-sm font-semibold uppercase tracking-wide text-indigo-600">
                    Technologies
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {selectedProject.technologies?.map((tech, idx) => (
                      <span key={idx} className="rounded-full bg-indigo-100 px-3 py-1 text-xs font-medium text-indigo-700">
                        {tech}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-6 rounded-3xl bg-slate-50 p-6 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">Progress</span>
                <span className="text-sm text-slate-500 dark:text-slate-400">{selectedProject.progress}%</span>
              </div>
              <div className="mt-3 h-2 w-full rounded-full bg-slate-200 dark:bg-slate-700">
                <div className="h-2 rounded-full bg-indigo-600" style={{ width: `${selectedProject.progress}%` }} />
              </div>
            </div>

            {isAdmin && projectAssignments[selectedProject._id] && (
              <div className="mt-6 rounded-3xl bg-slate-50 p-6 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                <h4 className="mb-3 text-sm font-semibold uppercase tracking-wide text-indigo-600">
                  Assignment Summary
                </h4>
                <p>{projectAssignments[selectedProject._id]?.length || 0} user(s) assigned</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
