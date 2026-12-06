import "server-only";
import RateLimit from "@/models/RateLimit";
import connectDB from "@/lib/mongodb";
import { createSharedRateLimit } from "@/lib/shared-rate-limit";

export const sharedLimits = createSharedRateLimit({
  collection: RateLimit.collection,
  ready: async () => { await connectDB(); await RateLimit.init(); },
  secret: () => process.env.JWT_SECRET,
});
