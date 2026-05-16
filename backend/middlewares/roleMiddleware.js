export const requireAdmin = (req, res, next) => {
  if (!req.user || req.user.role !== "admin") {
    return res.status(403).json({ message: "Admin access required" });
  }
  next();
};

// 🔹 Middleware to check if user is admin OR assigned to the project
export const requireProjectAccess = async (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  // Admins have access to all projects
  if (req.user.role === "admin") {
    return next();
  }

  // Check if user is assigned to this project
  if (!req.params.id) {
    return res.status(400).json({ message: "Project ID required" });
  }

  try {
    const Project = (await import("../models/Project.js")).default;
    const project = await Project.findById(req.params.id);

    if (!project) {
      return res.status(404).json({ message: "Project not found" });
    }

    // Check if current user is assigned to this project
    const isAssigned = project.assignedTo?.toString() === req.user.id;

    if (!isAssigned) {
      return res.status(403).json({
        message: "You don't have permission to update this project",
      });
    }

    next();
  } catch (err) {
    res.status(500).json({ message: "Failed to verify access" });
  }
};
