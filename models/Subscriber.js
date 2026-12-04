import mongoose from "mongoose";
import { ARTICLE_CATEGORIES } from "../lib/article-fields.js";
import { NEWSLETTER_FREQUENCIES, SUBSCRIBER_STATUSES, normalizeNewsletterEmail } from "../lib/newsletter-fields.js";

const subscriberSchema = new mongoose.Schema({
  email: {
    type: String, required: true, unique: true, trim: true, lowercase: true,
    validate: { validator: value => normalizeNewsletterEmail(value) === value, message: "Invalid email address" },
  },
  status: { type: String, enum: SUBSCRIBER_STATUSES, required: true, default: "pending" },
  categories: [{ type: String, enum: ARTICLE_CATEGORIES }],
  frequency: { type: String, enum: NEWSLETTER_FREQUENCIES, default: "Daily", required: true },
  subscribedAt: { type: Date, required: true },
  confirmedAt: Date,
  unsubscribedAt: Date,
  confirmationTokenHash: { type: String, unique: true, sparse: true },
  confirmationTokenExpiresAt: Date,
  confirmationSentAt: Date,
  usedConfirmationHash: { type: String, sparse: true, index: true },
  unsubscribeTokenHash: { type: String, unique: true, sparse: true },
  unsubscribeNonce: String,
  lastDeliveryAttemptAt: Date,
}, { timestamps: true, strict: "throw" });

subscriberSchema.index({ status: 1, subscribedAt: -1, _id: -1 });

export default mongoose.models.Subscriber || mongoose.model("Subscriber", subscriberSchema);
