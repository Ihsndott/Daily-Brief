import mongoose from "mongoose";
import { CAMPAIGN_STATUSES, NEWSLETTER_AUDIENCE_LIMIT } from "../lib/newsletter-fields.js";

const deliverySchema = new mongoose.Schema({
  subscriber: { type: mongoose.Schema.Types.ObjectId, ref: "Subscriber", required: true },
  consentAt: { type: Date, required: true },
  status: { type: String, enum: ["queued", "sending", "accepted", "failed", "uncertain", "skipped"], required: true },
  attemptedAt: Date,
  finishedAt: Date,
}, { _id: false });
const campaignSchema = new mongoose.Schema({
  subject: { type: String, trim: true, required: true, maxlength: 150 },
  content: { type: String, required: true, maxlength: 12000 },
  selectedArticles: [{ type: mongoose.Schema.Types.ObjectId, ref: "Article" }],
  status: { type: String, enum: CAMPAIGN_STATUSES, default: "draft", required: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
  recipientCount: { type: Number, min: 0, max: NEWSLETTER_AUDIENCE_LIMIT, default: 0 },
  successCount: { type: Number, min: 0, default: 0 },
  failureCount: { type: Number, min: 0, default: 0 },
  sentAt: Date,
  leaseId: String,
  leaseUntil: Date,
  deliveries: [deliverySchema],
}, { timestamps: true, strict: "throw" });

campaignSchema.index({ createdAt: -1, _id: -1 });
campaignSchema.index({ status: 1 });

export default mongoose.models.NewsletterCampaign || mongoose.model("NewsletterCampaign", campaignSchema);
