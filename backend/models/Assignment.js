import mongoose from "mongoose";


const assignmentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Project",
      required: true,
    },
    date: {
      type: Date,
      required: true,
    },
    startTime: String,
    endTime: String,
    hoursWorked: {
      type: Number,
      default: 0,
    },
    progress: {
      type: Number,
      default: 0,
    },
    notes: String,
  },
  { timestamps: true }
);

export default mongoose.model("Assignment", assignmentSchema);