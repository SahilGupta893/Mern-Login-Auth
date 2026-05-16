import { useEffect, useState } from "react";

export default function UserProfile({ token, users = [], userRole = "user" }) {
  const isAdmin = userRole === "admin";
  const [user, setUser] = useState(null);
  const [assignments, setAssignments] = useState([]);
  const [projectsById, setProjectsById] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const formatAssignmentDate = (dateString) => {
    if (!dateString) return "—";
    const date = new Date(dateString);
    if (Number.isNaN(date.getTime())) return "—";
    return date.toLocaleDateString();
  };

  const formatDateTime = (dateString) => {
    if (!dateString) return "—";
    const date = new Date(dateString);
    if (Number.isNaN(date.getTime())) return "—";
    return date.toLocaleString();
  };

  const getAssignmentHours = (assignment) => {
    if (typeof assignment.hoursWorked === "number" && assignment.hoursWorked > 0) {
      return assignment.hoursWorked;
    }
    if (assignment.startTime && assignment.endTime) {
      const [startH, startM] = assignment.startTime.split(":").map(Number);
      const [endH, endM] = assignment.endTime.split(":").map(Number);
      if ([startH, startM, endH, endM].some((val) => Number.isNaN(val))) return 0;
      const start = startH * 60 + startM;
      const end = endH * 60 + endM;
      const delta = end >= start ? end - start : end + 24 * 60 - start;
      return Number((delta / 60).toFixed(2));
    }
    return 0;
  };

  const totalHours = assignments.reduce(
    (sum, assignment) => sum + getAssignmentHours(assignment),
    0,
  );

  const overtimeHours = assignments.reduce((sum, assignment) => {
    const hours = getAssignmentHours(assignment);
    return sum + Math.max(0, hours - 8);
  }, 0);

  // Safe stats calculation
  const totalUsers = users.length;
  const activeUsers = users.filter(
    (u) => u.status !== "Inactive"
  ).length;
  const inactiveUsers = users.filter(
    (u) => u.status === "Inactive"
  ).length;

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const [profileRes, assignmentRes] = await Promise.all([
          fetch("http://localhost:8000/api/auth/me", {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }),
          fetch("http://localhost:8000/api/assignment/my", {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }),
        ]);

        const profileData = await profileRes.json();
        const assignmentData = await assignmentRes.json();

        if (!profileRes.ok) throw new Error(profileData.message || "Failed to load profile");
        if (!assignmentRes.ok) throw new Error(assignmentData.message || "Failed to load assignments");

        const loadedAssignments = assignmentData.assignments || [];
        setUser(profileData.user);
        setAssignments(loadedAssignments);

        const needsProjectLookup = loadedAssignments.some((assignment) => {
          const project = assignment.projectId;
          return project && !project.title;
        });

        if (needsProjectLookup) {
          const projectsRes = await fetch("http://localhost:8000/api/projects");
          const projectsData = await projectsRes.json();
          if (projectsRes.ok) {
            const map = (projectsData.projects || []).reduce((acc, project) => {
              acc[project._id] = project;
              return acc;
            }, {});
            setProjectsById(map);
          }
        }
      } catch (err) {
        setError(err.message || "Failed to load profile");
      } finally {
        setLoading(false);
      }
    };

    fetchProfile();
  }, [token]);

  if (loading)
    return (
      <div className="py-20 text-center text-slate-500">
        Loading profile…
      </div>
    );

  if (error)
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
        {error}
      </div>
    );

  const getProjectId = (projectRef) => {
    if (!projectRef) return null;
    return typeof projectRef === "string" ? projectRef : projectRef._id;
  };

  const getProjectTitle = (assignment) => {
    const project = assignment.projectId;
    const id = getProjectId(project);
    return (
      project?.title ||
      (id && projectsById[id]?.title) ||
      "Untitled Project"
    );
  };

  const getProjectDescription = (assignment) => {
    const project = assignment.projectId;
    const id = getProjectId(project);
    return (
      project?.description ||
      (id && projectsById[id]?.description) ||
      "No description"
    );
  };

  return (
    <div className="mx-auto max-w-5xl space-y-8 relative z-10">

      {/* Header */}
      <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200">
        <h2 className="text-2xl font-bold text-slate-900">
          User Profile
        </h2>
        <p className="mt-2 text-slate-600">
          {isAdmin
            ? "Overview of system users and your profile information."
            : "Your profile, session info, and assigned projects."}
        </p>
      </div>

      {isAdmin && (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          <StatCard title="Total Users" value={totalUsers} color="indigo" />
          <StatCard title="Active Users" value={activeUsers} color="emerald" />
          <StatCard title="Inactive Users" value={inactiveUsers} color="red" />
        </div>
      )}

      {/* Profile Card */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 bg-slate-50 px-6 py-4">
          <h3 className="font-semibold text-slate-800">
            Personal Information
          </h3>
        </div>

        <div className="grid grid-cols-1 gap-6 p-6 sm:grid-cols-2">
          <ProfileItem label="First Name" value={user?.firstName || "—"} />
          <ProfileItem label="Last Name" value={user?.lastName || "—"} />
          <ProfileItem label="Email" value={user?.email || "—"} />
          <ProfileItem label="Phone" value={user?.phone || "—"} />
          <ProfileItem
            label="Location"
            value={
              [user?.city, user?.state, user?.country]
                .filter(Boolean)
                .join(", ") || "—"
            }
          />
          <ProfileItem
            label="Date of Birth"
            value={
              user?.dob
                ? new Date(user.dob).toLocaleDateString()
                : "—"
            }
          />
          <ProfileItem
            label="Last Login"
            value={formatDateTime(user?.lastLogin)}
          />
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 bg-slate-50 px-6 py-4">
          <h3 className="font-semibold text-slate-800">
            Assigned Projects
          </h3>
          <p className="mt-1 text-sm text-slate-600">
            Projects assigned to you are displayed here.
          </p>
        </div>

        <div className="grid gap-4 border-b border-slate-100 p-6 md:grid-cols-3">
          <StatCard title="Total Hours" value={`${totalHours.toFixed(2)}h`} color="indigo" />
          <StatCard title="Overtime" value={`${overtimeHours.toFixed(2)}h`} color="red" />
          <StatCard title="Work Logs" value={assignments.length} color="emerald" />
        </div>

        <div className="p-6">
          {assignments.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-6 text-sm text-slate-700">
              No projects assigned yet.
            </div>
          ) : (
            <div className="space-y-4">
              {assignments.map((assignment) => (
                <div
                  key={assignment._id}
                  className="rounded-2xl border border-slate-200 bg-slate-50 p-4"
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {getProjectTitle(assignment)}
                      </p>
                      <p className="text-sm text-slate-600">
                        {getProjectDescription(assignment)}
                      </p>
                    </div>
                    <div className="text-right text-sm text-slate-500">
                      <div>{assignment.projectId?.status || "Status unavailable"}</div>
                      <div>{formatAssignmentDate(assignment.date) || "—"}</div>
                      <div>
                        {assignment.startTime || "—"} – {assignment.endTime || "—"}
                      </div>
                      <div>
                        {getAssignmentHours(assignment)}h worked
                        {getAssignmentHours(assignment) > 8 ? (
                          <span className="ml-2 font-semibold text-red-600">
                            +{(getAssignmentHours(assignment) - 8).toFixed(2)}h overtime
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function StatCard({ title, value, color }) {
  const colors = {
    indigo: "text-indigo-600",
    emerald: "text-emerald-600",
    red: "text-red-600",
  };

  return (
    <div className="rounded-2xl surface-panel p-6 shadow-[0_18px_45px_rgba(15,23,42,0.08)]">
      <p className="text-sm text-slate-500">{title}</p>
      <p className={`mt-2 text-3xl font-bold ${colors[color]}`}>
        {value}
      </p>
    </div>
  );
}

function ProfileItem({ label, value }) {
  return (
    <div>
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
        {label}
      </p>
      <p className="mt-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-900">
        {value}
      </p>
    </div>
  );
}
