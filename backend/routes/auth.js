/* global process */
import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import User from "../models/User.js";
import dotenv from "dotenv";
import authMiddleware from "../middlewares/authMiddleware.js";
import { requireAdmin } from "../middlewares/roleMiddleware.js";

dotenv.config();

const router = express.Router();

const generateOtp = () => Math.floor(100000 + Math.random() * 900000).toString();
const phoneRegex = /^[0-9]{10}$/;

// Test endpoint
router.get("/test", (req, res) => {
  res.json({ message: "Auth routes are working!", timestamp: new Date().toISOString() });
});

// REGISTER
router.post("/register", async (req, res) => {
  try {
    const {
      firstName,
      lastName,
      email,
      phone,
      country,
      state,
      city,
      dob,
      password,
    } = req.body;

    if (!email || !password)
      return res.status(400).json({ message: "Email and password are required" });

    // Email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ message: "Invalid email format" });
    }

    // Password validation
    const passwordRegex =
      /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,20}$/;
    if (!passwordRegex.test(password)) {
      return res.status(400).json({
        message:
          "Password must be 8-20 chars, include uppercase, lowercase, number & special character",
      });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser)
      return res.status(400).json({ message: "User already exists" });

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = new User({
      firstName,
      lastName,
      email,
      phone,
      country,
      state,
      city,
      dob,
      password: hashedPassword,
      role:
        process.env.ADMIN_EMAIL &&
        email.toLowerCase() === process.env.ADMIN_EMAIL.toLowerCase()
          ? "admin"
          : "user",
    });

    await user.save();

    res.status(201).json({ message: "User registered", user: { id: user._id, email: user.email } });
  } catch (error) {
    console.error("Register error:", error);
    res.status(500).json({ message: "Server error", error: error.message });
  }
});

// LOGIN
router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password)
      return res.status(400).json({ message: "Email and password required" });

    // Email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ message: "Invalid email format" });
    }

    // Check if mongoose is connected
    if (mongoose.connection.readyState !== 1) {
      console.error("Database not connected");
      return res.status(500).json({ message: "Database connection error" });
    }

    const user = await User.findOne({ email });
    if (!user)
      return res.status(400).json({ message: "Invalid credentials" });

    if (user.status === "Inactive") {
      return res.status(403).json({
        message: "Your account has been deactivated. Contact admin.",
      });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch)
      return res.status(400).json({ message: "Invalid credentials" });

    if (!process.env.JWT_SECRET) {
      console.error("JWT_SECRET is not defined in environment variables");
      return res.status(500).json({ message: "Server configuration error" });
    }

    const adminEmail = process.env.ADMIN_EMAIL?.toLowerCase();
    if (adminEmail && email.toLowerCase() === adminEmail && user.role !== "admin") {
      user.role = "admin";
    }

    user.lastLogin = new Date();
    user.isOnline = true;
    await user.save();

    const token = jwt.sign({ id: user._id, role: user.role || "user" }, process.env.JWT_SECRET, {
      expiresIn: "1d",
    });

    console.log("Login successful for:", email);
    res.json({
      token,
      user: {
        id: user._id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        lastLogin: user.lastLogin,
        role: user.role || "user",
      },
    });
  } catch (error) {
    console.error("Login error:", error);
    res.status(500).json({ message: "Server error", error: error.message });
  }
});

// OTP LOGIN FLOW
router.post("/request-otp", async (req, res) => {
  try {
    const { phone } = req.body;

    if (!phone || !phoneRegex.test(phone)) {
      return res.status(400).json({ message: "Enter a valid 10-digit phone number" });
    }

    const user = await User.findOne({ phone });
    if (!user) {
      return res.status(404).json({ message: "No account found for this phone number" });
    }

    if (user.status === "Inactive") {
      return res.status(403).json({ message: "Your account has been deactivated. Contact admin." });
    }

    const otp = generateOtp();
    user.otp = otp;
    user.otpExpires = new Date(Date.now() + 5 * 60 * 1000);
    await user.save();

    console.log(`OTP for ${phone}: ${otp}`);

    res.json({
      message: "OTP sent successfully. Use the code received on your phone.",
      otp,
    });
  } catch (error) {
    console.error("Request OTP error:", error);
    res.status(500).json({ message: "Server error", error: error.message });
  }
});

router.post("/login-otp", async (req, res) => {
  try {
    const { phone, otp } = req.body;

    if (!phone || !phoneRegex.test(phone)) {
      return res.status(400).json({ message: "Enter a valid 10-digit phone number" });
    }

    if (!otp) {
      return res.status(400).json({ message: "OTP code is required" });
    }

    const user = await User.findOne({ phone });
    if (!user) {
      return res.status(404).json({ message: "No account found for this phone number" });
    }

    if (user.status === "Inactive") {
      return res.status(403).json({ message: "Your account has been deactivated. Contact admin." });
    }

    if (!user.otp || !user.otpExpires || new Date() > user.otpExpires) {
      return res.status(400).json({ message: "OTP has expired. Request a new code." });
    }

    if (user.otp !== otp) {
      return res.status(400).json({ message: "Invalid OTP" });
    }

    user.otp = undefined;
    user.otpExpires = undefined;
    user.lastLogin = new Date();
    user.isOnline = true;
    await user.save();

    if (!process.env.JWT_SECRET) {
      console.error("JWT_SECRET is not defined in environment variables");
      return res.status(500).json({ message: "Server configuration error" });
    }

    const token = jwt.sign({ id: user._id, role: user.role || "user" }, process.env.JWT_SECRET, {
      expiresIn: "1d",
    });

    console.log("OTP login successful for phone:", phone);
    res.json({
      token,
      user: {
        id: user._id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        lastLogin: user.lastLogin,
        role: user.role || "user",
      },
    });
  } catch (error) {
    console.error("OTP login error:", error);
    res.status(500).json({ message: "Server error", error: error.message });
  }
});

// GET ALL USERS (without passwords) - for admin/dashboard grid
router.get("/users", authMiddleware, requireAdmin, async (_req, res) => {
  try {
    const users = await User.find().select("-password").lean();
    res.json({ users });
  } catch (error) {
    console.error("Get users error:", error);
    res.status(500).json({ message: "Server error" });
  }
});


// routes/auth.js (or users.js)
router.put("/users/:id", authMiddleware, requireAdmin, async (req, res) => {
  try {
    const {
      firstName,
      lastName,
      email,
      phone,
      country,
      state,
      city,
      dob,
      status,
    } = req.body;

    const updatedUser = await User.findByIdAndUpdate(
      req.params.id,
      {
        firstName,
        lastName,
        email,
        phone,
        country,
        state,
        city,
        dob,
        status,
      },
      { new: true, runValidators: true }
    ).select("-password");

    if (!updatedUser) {
      return res.status(404).json({ message: "User not found" });
    }

    res.json({ success: true, user: updatedUser });
  } catch {
    res.status(500).json({ message: "Failed to update user" });
  }
});



router.delete("/users/:id", authMiddleware, requireAdmin, async (req, res) => {
  try {
    const deletedUser = await User.findByIdAndDelete(req.params.id);

    if (!deletedUser) {
      return res.status(404).json({ message: "User not found" });
    }

    res.json({
      success: true,
      message: "User deleted successfully",
    });
  } catch (error) {
    console.error("DELETE USER ERROR:", error);
    res.status(500).json({ message: "Failed to delete user" });
  }
});

router.post("/logout", authMiddleware, async (req, res) => {
  try {
    await User.findByIdAndUpdate(req.user.id, { isOnline: false });
    res.json({ success: true, message: "Logged out" });
  } catch (err) {
    console.error("Logout error:", err);
    res.status(500).json({ message: "Logout failed" });
  }
});

// GET LOGGED-IN USER PROFILE
router.get("/me", authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select("-password");

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    res.json({ user });
  } catch (err) {
    console.error("GET PROFILE ERROR:", err);
    res.status(500).json({ message: "Server error" });
  }
});

// CREATE USER (Admin / Dashboard)
router.post("/users", authMiddleware, requireAdmin, async (req, res) => {
  try {
    const {
      firstName,
      lastName,
      email,
      phone,
      country,
      state,
      city,
      dob,
      password,
    } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: "Email and password required" });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ message: "User already exists" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = new User({
      firstName,
      lastName,
      email,
      phone,
      country,
      state,
      city,
      dob,
      password: hashedPassword,
      role: "user",
    });

    await user.save();

    res.status(201).json({
      success: true,
      user: {
        _id: user._id,
        firstName,
        lastName,
        email,
        phone,
        country,
        state,
        city,
        dob,
      },
    });
  } catch (err) {
    console.error("ADD USER ERROR:", err);
    res.status(500).json({ message: "Failed to add user" });
  }
});



export default router;
