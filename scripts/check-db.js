import mongoose from "mongoose";
import connectDB from "../lib/mongodb.js";

// Bound DNS/SRV lookup time as well as server selection time on restricted hosts.
const timeout = setTimeout(() => {
  console.error("MongoDB read-only ping timed out after 25 seconds. Connection details suppressed.");
  process.exit(1);
}, 25000);

try {
  await connectDB();
  await mongoose.connection.db.command({ ping: 1 });
  console.log("MongoDB read-only ping succeeded. No user records were read or modified.");
} catch (error) {
  console.error(`MongoDB read-only ping failed (${error.name || "Error"}). Connection details suppressed.`);
  process.exitCode = 1;
} finally { clearTimeout(timeout); await mongoose.disconnect(); }
