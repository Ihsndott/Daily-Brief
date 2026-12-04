import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import connectDB from "../lib/mongodb.js";
import User from "../models/User.js";

// Manual maintenance command only. Never invoked by build or tests.
try {
  await connectDB();
  if (await User.findOne({ role: "Admin" })) {
    console.log("An admin account already exists.");
  } else {
    const { ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
    if (!ADMIN_NAME || !ADMIN_EMAIL || !ADMIN_PASSWORD || ADMIN_PASSWORD.length < 12) throw new Error("Invalid bootstrap configuration");
    await User.create({ name: ADMIN_NAME, email: ADMIN_EMAIL.trim().toLowerCase(), password: await bcrypt.hash(ADMIN_PASSWORD, 12), role: "Admin", isApproved: true, isActive: true });
    console.log("Admin account created successfully.");
  }
} catch { console.error("Admin creation failed. Check database and bootstrap configuration."); process.exitCode = 1; }
finally { await mongoose.disconnect(); }
