import mongoose from "mongoose";

const schema = new mongoose.Schema({
  _id: { type: String, required: true },
  count: Number,
  expiresAt: { type: Date, required: true },
  owner: String,
}, { versionKey: false, strict: "throw" });

schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.models.RateLimit || mongoose.model("RateLimit", schema);
