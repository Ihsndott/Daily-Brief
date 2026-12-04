import mongoose from "mongoose";
import { ARTICLE_CATEGORIES, ARTICLE_STATUSES, ARTICLE_LIMITS, validSlug, validImage } from "../lib/article-validation.js";

const text = (field, required = false) => ({ type: String, trim: true, required, minlength: ARTICLE_LIMITS[field].min, maxlength: ARTICLE_LIMITS[field].max });
const articleSchema = new mongoose.Schema({
  title: text("title", true),
  slug: { ...text("slug", true), unique: true, validate: { validator: validSlug, message: "Invalid article slug" } },
  summary: text("summary", true),
  content: text("content", true),
  category: { type: String, required: true, enum: ARTICLE_CATEGORIES },
  featuredImage: { ...text("featuredImage"), default: "", validate: { validator: validImage, message: "Invalid image URL/path" } },
  imageAttribution: { ...text("imageAttribution"), default: "" },
  author: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
  status: { type: String, enum: ARTICLE_STATUSES, required: true, default: "draft" },
  adminFeedback: { type: String, trim: true, maxlength: 2000, default: "" },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  reviewedAt: { type: Date, default: null },
  submittedAt: { type: Date, default: null },
  publishedAt: { type: Date, default: null },
}, { timestamps: true, strict: "throw" });

articleSchema.index({ status: 1, createdAt: -1, _id: -1 });
articleSchema.index({ createdAt: -1, _id: -1 });
articleSchema.index({ author: 1, createdAt: -1, _id: -1 });
articleSchema.index({ author: 1, status: 1, createdAt: -1, _id: -1 });
articleSchema.index({ category: 1, status: 1, createdAt: -1, _id: -1 });
articleSchema.index({ status: 1, publishedAt: -1, _id: -1 });
articleSchema.index({ category: 1, status: 1, publishedAt: -1, _id: -1 });
articleSchema.index({ status: 1, _id: 1 });

const cachedArticle = mongoose.models.Article;
const hasReviewFields = cachedArticle?.schema.path("reviewedBy")?.instance === "ObjectId"
  && cachedArticle.schema.path("reviewedAt")?.instance === "Date";

// A Next.js reload can keep Mongoose's registry alive after the schema changed.
// Keep the collection and replace a compiled model that predates editorial review.
export default hasReviewFields ? cachedArticle : mongoose.model(
  "Article", articleSchema, cachedArticle?.collection.name, { overwriteModels: Boolean(cachedArticle) },
);
