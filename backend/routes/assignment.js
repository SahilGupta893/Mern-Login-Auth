import express from "express";
import Assignment from "../models/Assignment.js";
import Project from "../models/Project.js";
import authMiddleware from "../middlewares/authMiddleware.js";
import { requireAdmin } from "../middlewares/roleMiddleware.js";

const router = express.Router();

const parseTimeToMinutes = (time) => {
  if (!time || typeof time !== "string") return null;
  const parts = time.split(":").map(Number);
  if (parts.length !== 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) return null;
  return parts[0] * 60 + parts[1];
};

const computeHoursWorked = (startTime, endTime) => {
  const start = parseTimeToMinutes(startTime);
  const end = parseTimeToMinutes(endTime);
  if (start === null || end === null) return 0;
  const minutes = end >= start ? end - start : end + 24 * 60 - start;
  return Number((minutes / 60).toFixed(2));
};

// ASSIGN PROJECT
// router.post("/assign", async (req, res) => {
//   try {
//     const { userId, projectId, startTime, endTime } = req.body;

//     // ❌ prevent overlapping
//     const conflict = await Assignment.findOne({
//       userId,
//       $or: [
//         {
//           startTime: { $lt: endTime },
//           endTime: { $gt: startTime },
//         },
//       ],
//     });

//     if (conflict) {
//       return res.status(400).json({
//         message: "You already have a project in this time slot",
//       });
//     }

//     const newAssign = new Assignment({
//       userId,
//       projectId,
//       startTime,
//       endTime,
//     });

//     await newAssign.save();

//     res.json({ message: "Project assigned successfully" });
//   } catch (err) {
//     res.status(500).json({ message: "Assignment failed" });
//   }
// });

router.post("/assign", authMiddleware, async (req, res) => {
  try {
    if (req.user.role === "admin") {
      return res.status(403).json({ message: "Admins cannot assign themselves to projects" });
    }

    const userId = req.user.id;
    const { projectId, date, startTime, endTime, hoursWorked, progress, notes } = req.body;

    if (!projectId) {
      return res.status(400).json({ message: "Project ID is required" });
    }

    const assignmentDate = date ? new Date(date) : new Date();
    if (isNaN(assignmentDate.getTime())) {
      return res.status(400).json({ message: "Invalid date format" });
    }

    const computedHours = startTime && endTime
      ? computeHoursWorked(startTime, endTime)
      : 0;

    const finalHours = Number(hoursWorked) > 0 ? Number(hoursWorked) : computedHours;
    if (finalHours <= 0) {
      return res.status(400).json({ message: "A valid time range or hoursWorked is required" });
    }

    let conflict = null;
    if (startTime && endTime) {
      conflict = await Assignment.findOne({
        userId,
        $or: [
          {
            startTime: { $lt: endTime },
            endTime: { $gt: startTime },
          },
        ],
      });
    }

    if (conflict) {
      return res.status(400).json({
        message: "You already have a project in this time slot",
      });
    }

    const project = await Project.findById(projectId);
    if (!project) {
      return res.status(404).json({ message: "Project not found" });
    }

    const newAssign = new Assignment({
      userId,
      projectId,
      date: assignmentDate,
      startTime,
      endTime,
      hoursWorked: finalHours,
      progress: typeof progress !== "undefined" && !Number.isNaN(Number(progress)) ? Number(progress) : 0,
      notes,
    });

    await newAssign.save();

// ✅ Assign project to logged-in user
project.assignedTo = userId;

// ✅ Optional: update project progress too
if (typeof progress !== "undefined") {
  project.progress = Number(progress) || 0;
}

await project.save();

const populatedAssignment = await Assignment.findById(newAssign._id)
      .populate("projectId", "title description status startTime endTime")
      .populate("userId", "firstName lastName email")
      .lean();

    res.json({ message: "Project assigned successfully", assignment: populatedAssignment });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Assignment failed" });
  }
});

// GET ASSIGNMENTS FOR LOGGED-IN USER
router.get("/my", authMiddleware, async (req, res) => {
  try {
    const assignments = await Assignment.find({ userId: req.user.id })
      .populate("projectId", "title description status startTime endTime")
      .sort({ date: -1, createdAt: -1 })
      .lean();

    res.json({ assignments });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to load assignments" });
  }
});

// GET ALL ASSIGNMENTS FOR ADMINS
router.get("/all", authMiddleware, requireAdmin, async (req, res) => {
  try {
    const assignments = await Assignment.find()
      .populate("projectId", "title description status startTime endTime")
      .populate("userId", "firstName lastName email")
      .sort({ date: -1, createdAt: -1 })
      .lean();

    res.json({ assignments });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to load assignments" });
  }
});

// GET ASSIGNMENTS BY PROJECT
router.get("/project/:projectId", authMiddleware, requireAdmin, async (req, res) => {
  try {
    const assignments = await Assignment.find({ projectId: req.params.projectId })
      .populate("projectId", "title description status startTime endTime")
      .populate("userId", "firstName lastName email")
      .sort({ date: -1, createdAt: -1 })
      .lean();

    res.json({ assignments });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to load project assignments" });
  }
});

// GET ASSIGNMENTS BY USER
router.get("/user/:userId", authMiddleware, requireAdmin, async (req, res) => {
  try {
    const assignments = await Assignment.find({ userId: req.params.userId })
      .populate("projectId", "title description status startTime endTime")
      .populate("userId", "firstName lastName email")
      .sort({ date: -1, createdAt: -1 })
      .lean();

    res.json({ assignments });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to load user assignments" });
  }
});

// GET ASSIGNMENT SUMMARY FOR ADMINS
router.get("/summary", authMiddleware, requireAdmin, async (req, res) => {
  try {
    const assignments = await Assignment.find()
      .populate("projectId", "title status")
      .populate("userId", "firstName lastName email")
      .lean();

    const projectSummary = {};
    const userSummary = {};

    assignments.forEach((assignment) => {
      if (assignment.projectId) {
        const pid = assignment.projectId._id.toString();
        projectSummary[pid] = projectSummary[pid] || {
          project: assignment.projectId,
          assignments: [],
        };
        projectSummary[pid].assignments.push(assignment);
      }

      if (assignment.userId) {
        const uid = assignment.userId._id.toString();
        userSummary[uid] = userSummary[uid] || {
          user: assignment.userId,
          assignments: [],
        };
        userSummary[uid].assignments.push(assignment);
      }
    });

    res.json({
      totalAssignments: assignments.length,
      assignments,
      byProject: Object.values(projectSummary),
      byUser: Object.values(userSummary),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to load assignment summary" });
  }
});

router.put("/:id", authMiddleware, async (req, res) => {
  try {
    const assignment = await Assignment.findById(req.params.id);
    if (!assignment) {
      return res.status(404).json({ message: "Assignment not found" });
    }

    const isAdminUser = req.user.role === "admin";
    if (!isAdminUser && assignment.userId.toString() !== req.user.id) {
      return res.status(403).json({ message: "Not authorized to update this assignment" });
    }

    const {
      projectId,
      userId,
      date,
      startTime,
      endTime,
      hoursWorked,
      progress,
      notes,
    } = req.body;

    const assignmentDate = date ? new Date(date) : assignment.date;
    if (date && Number.isNaN(assignmentDate.getTime())) {
      return res.status(400).json({ message: "Invalid date format" });
    }

    const newStart = startTime ?? assignment.startTime;
    const newEnd = endTime ?? assignment.endTime;
    const computedHours = newStart && newEnd
      ? computeHoursWorked(newStart, newEnd)
      : assignment.hoursWorked;
    const finalHours = Number(hoursWorked) > 0 ? Number(hoursWorked) : computedHours;

    if (finalHours <= 0) {
      return res.status(400).json({ message: "A valid time range or hoursWorked is required" });
    }

    if (newStart && newEnd) {
      const conflict = await Assignment.findOne({
        userId: isAdminUser ? userId || assignment.userId : req.user.id,
        _id: { $ne: req.params.id },
        $or: [
          {
            startTime: { $lt: newEnd },
            endTime: { $gt: newStart },
          },
        ],
      });

      if (conflict) {
        return res.status(400).json({
          message: "Time slot already occupied by another assignment",
        });
      }
    }

    assignment.date = assignmentDate;
    assignment.startTime = newStart;
    assignment.endTime = newEnd;
    assignment.hoursWorked = finalHours;
    if (typeof progress !== "undefined") {
      assignment.progress = Number(progress) || 0;
    }
    assignment.notes = notes ?? assignment.notes;

    if (isAdminUser) {
      if (projectId) assignment.projectId = projectId;
      if (userId) assignment.userId = userId;
    }

    await assignment.save();

    if (typeof progress !== "undefined" && assignment.projectId) {
      const project = await Project.findById(assignment.projectId);
      if (project) {
        project.progress = Number(progress) || 0;
        await project.save();
      }
    }

    const updatedAssignment = await Assignment.findById(assignment._id)
      .populate("projectId", "title description status startTime endTime")
      .populate("userId", "firstName lastName email")
      .lean();

    res.json({ assignment: updatedAssignment });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to update assignment" });
  }
});

router.delete("/:id", authMiddleware, async (req, res) => {
  try {
    const assignment = await Assignment.findById(req.params.id);
    if (!assignment) {
      return res.status(404).json({ message: "Assignment not found" });
    }

    if (req.user.role !== "admin" && assignment.userId.toString() !== req.user.id) {
      return res.status(403).json({ message: "Not authorized to delete this assignment" });
    }

    await assignment.deleteOne();
    res.json({ message: "Assignment deleted successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to delete assignment" });
  }
});

export default router;