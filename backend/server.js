/* global process */
console.log("Running in Node. process exists:", typeof process);
import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import authRoutes from "./routes/auth.js";
import projectRoutes from "./routes/project.js";
import assignmentRoutes from "./routes/assignment.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, ".env") });

const app = express();

app.use(cors());
app.use(express.json());

app.use("/api/projects", projectRoutes);

app.use("/api/assignment", assignmentRoutes);

app.get("/", (req, res) => {
  res.send("Backend running");
});

app.use("/api/auth", authRoutes);

app.use((req, res) => {
  res.status(404).json({ message: "Route not found" });
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ message: "Internal server error" });
});

const mongoUri = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/login_page";

async function startServer() {
  if (!process.env.MONGO_URI) {
    console.warn(
      "MONGO_URI is not defined in backend/.env. Falling back to mongodb://127.0.0.1:27017/login_page"
    );
  }

  try {
    await mongoose.connect(mongoUri);
    console.log("MongoDB connected");

    const PORT = process.env.PORT || 8000;
    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  } catch (err) {
    console.error("MongoDB connection failed:", err.message);
    console.error(
      "Please ensure MongoDB is running and that backend/.env contains a valid MONGO_URI."
    );
    process.exit(1);
  }
}

startServer();

