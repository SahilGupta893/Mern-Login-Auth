import express from "express";
import Project from "../models/Project.js";
import Assignment from "../models/Assignment.js";
import authMiddleware from "../middlewares/authMiddleware.js";
import { requireAdmin, requireProjectAccess } from "../middlewares/roleMiddleware.js";

const router = express.Router();

// 🔹 GET ALL PROJECTS
router.get("/", async (req, res) => {
  try {
    const projects = await Project.find().sort({ createdAt: -1 });
    res.json({ projects });
  } catch {
    res.status(500).json({ message: "Failed to fetch projects" });
  }
});

// 🔹 GET USER'S ASSIGNED PROJECTS (Must come BEFORE /:id)
router.get("/user/my-projects", authMiddleware, async (req, res) => {
  try {
    const userId = req.user.id;

    console.log("Logged User:", req.user);
console.log("User ID:", req.user.id);

    const projects = await Project.find({ assignedTo: userId })
      .populate("assignedTo", "firstName lastName email")
      .sort({ dueDate: 1 });

      console.log("Projects Found:", projects);

    const now = new Date();
    const projectsWithOverdue = projects.map((project) => ({
      ...project.toObject(),
      isOverdue:
        project.status === "Active" &&
        project.dueDate &&
        new Date(project.dueDate) < now,
    }));

    res.json({ projects: projectsWithOverdue });
  } catch {
    res.status(500).json({ message: "Failed to fetch user projects" });
  }
});

// 🔹 GET DASHBOARD STATS (Must come BEFORE /:id)
router.get("/user/dashboard-stats", authMiddleware, async (req, res) => {
  try {
    const userId = req.user.id;
    const isAdmin = req.user.role === "admin";

    let query = isAdmin ? {} : { assignedTo: userId };

    const allProjects = await Project.find(query);
    const now = new Date();

    const stats = {
      totalProjects: allProjects.length,
      activeProjects: allProjects.filter((p) => p.status === "Active").length,
      completedProjects: allProjects.filter((p) => p.status === "Completed")
        .length,
      overdue: allProjects.filter(
        (p) =>
          p.status === "Active" &&
          p.dueDate &&
          new Date(p.dueDate) < now
      ).length,
      highPriority: allProjects.filter((p) => p.priority === "High").length,
      averageProgress:
        allProjects.length > 0
          ? Math.round(
              allProjects.reduce((sum, p) => sum + (p.progress || 0), 0) /
                allProjects.length,
            )
          : 0,
    };

    res.json({ stats });
  } catch {
    res.status(500).json({ message: "Failed to fetch dashboard stats" });
  }
});

// 🔹 GET SINGLE PROJECT
router.get("/:id", async (req, res) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) {
      return res.status(404).json({ message: "Project not found" });
    }
    res.json({ project });
  } catch {
    res.status(500).json({ message: "Failed to fetch project" });
  }
});

// 🔹 CREATE PROJECT
router.post("/", authMiddleware, requireAdmin, async (req, res) => {
  try {
    const {
      title,
      description,
      status,
      progress,
      dueDate,
      startTime,
      endTime,
    } = req.body;

    // ✅ Basic validation
    if (!title || !description) {
      return res.status(400).json({ message: "Title & Description required" });
    }

    // ✅ Time validation
    if (startTime && endTime && startTime >= endTime) {
      return res.status(400).json({
        message: "End time must be greater than start time",
      });
    }

    // ✅ Conflict check (IMPORTANT 🔥)
    if (startTime && endTime) {
      const conflict = await Project.findOne({
        $or: [
          {
            startTime: { $lt: endTime },
            endTime: { $gt: startTime },
          },
        ],
      });

      if (conflict) {
        return res.status(400).json({
          message: "Time slot already occupied by another project",
        });
      }
    }

    const project = new Project({
      title,
      description,
      status,
      progress: progress || 0,
      dueDate: dueDate || null,
      startTime,
      endTime,
    });

    await project.save();

    res.status(201).json({ project });
  } catch {
    res.status(500).json({ message: "Failed to create project" });
  }
});

// 🔹 UPDATE PROJECT
router.put("/:id", authMiddleware, requireAdmin, async (req, res) => {
  try {
    const { startTime, endTime } = req.body;

    // ✅ Time validation
    if (startTime && endTime && startTime >= endTime) {
      return res.status(400).json({
        message: "End time must be greater than start time",
      });
    }

    // ✅ Conflict check (exclude current project)
    if (startTime && endTime) {
      const conflict = await Project.findOne({
        _id: { $ne: req.params.id },
        $or: [
          {
            startTime: { $lt: endTime },
            endTime: { $gt: startTime },
          },
        ],
      });

      if (conflict) {
        return res.status(400).json({
          message: "Time slot already occupied",
        });
      }
    }

    const updated = await Project.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true }
    );

    res.json({ project: updated });
  } catch {
    res.status(500).json({ message: "Failed to update project" });
  }
});

// 🔹 DELETE PROJECT
router.delete("/:id", authMiddleware, requireAdmin, async (req, res) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) {
      return res.status(404).json({ message: "Project not found" });
    }

    await Promise.all([
      Project.findByIdAndDelete(req.params.id),
      Assignment.deleteMany({ projectId: req.params.id }),
    ]);

    res.json({ message: "Project and its assignments deleted" });
  } catch {
    res.status(500).json({ message: "Failed to delete project" });
  }
});

// 🔹 UPDATE PROJECT PROGRESS (Assigned users + Admin)
router.put("/:id/progress", authMiddleware, requireProjectAccess, async (req, res) => {
  try {
    const { progress } = req.body;

    // ✅ Validate progress value
    if (progress === undefined || progress === null) {
      return res.status(400).json({ message: "Progress value required" });
    }

    const progressNum = Number(progress);

    if (isNaN(progressNum) || progressNum < 0 || progressNum > 100) {
      return res.status(400).json({
        message: "Progress must be a number between 0 and 100",
      });
    }

    // ✅ Update only the progress field
    const updated = await Project.findByIdAndUpdate(
      req.params.id,
      { progress: progressNum },
      { new: true }
    );

    res.json({
      message: "Project progress updated successfully",
      project: updated,
    });
  } catch {
    res.status(500).json({ message: "Failed to update project progress" });
  }
});

export default router;