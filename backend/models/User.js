import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
  firstName: {
    type: String,
  },
  lastName: {
    type: String,
  },
  email: {
    type: String,
    required: true,
    unique: true,
  },
  phone: {
    type: String,
  },
  country: {
    type: String,
    default: "India",
  },
  state: {
    type: String,
  },
  city: {
    type: String,
  },
  dob: {
    type: Date,
  },
  password: {
    type: String,
    required: true,
  },
  role: {
    type: String,
    enum: ["user", "admin"],
    default: "user",
  },
  status: {
    type: String,
    enum: ["Active", "Inactive"],
    default: "Active",
  },
  isOnline: {
    type: Boolean,
    default: false,
  },
  lastLogin: {
    type: Date,
  },
  otp: {
    type: String,
  },
  otpExpires: {
    type: Date,
  },
});

export default mongoose.model("User", userSchema);
