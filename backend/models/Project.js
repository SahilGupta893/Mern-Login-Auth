import mongoose from "mongoose";

const projectSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      required: true,
    },
    technologies: [
      {
        type: String,
      },
    ],
    projectLink: {
      type: String,
    },
    priority: {
      type: String,
      enum: ["Low", "Medium", "High"],
      default: "Medium",
    },
    status: {
      type: String,
      enum: ["Active", "Completed"],
      default: "Active",
    },
    progress: {
      type: Number,
      default: 0, // 0 to 100
    },
    dueDate: {
      type: Date,
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },

    startTime: String, // "10:00"
    endTime: String,   // "12:00"
  },
  { timestamps: true }
);

export default mongoose.model("Project", projectSchema);
