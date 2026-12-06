import mongoose from "mongoose";
import { ANALYSIS_DOCUMENT_BYTES, ANALYSIS_VERSION, analysisDocumentSize, validAnalysisSlot } from "../lib/analysis-record.js";

function slotSchema(name) {
  const { ObjectId, Mixed } = mongoose.Schema.Types;
  return new mongoose.Schema({
    articleVersion: { type: Date, required: true },
    fingerprint: { type: String, required: true },
    completedAt: { type: Date, required: true },
    admin: { type: ObjectId, ref: "User", required: true },
    schemaVersion: { type: Number, required: true, enum: [ANALYSIS_VERSION] },
    revision: { type: String, required: true },
    result: { type: Mixed, required: true },
    ...(name === "duplicateDetection" && { comparisonRevision: { type: String, required: true } }),
  }, { _id: false, strict: "throw" });
}

const savedSlot = name => ({
  type: slotSchema(name),
  validate: { validator: value => validAnalysisSlot(name, value.toObject()), message: "Invalid or oversized analysis result" },
});
const articleAnalysisSchema = new mongoose.Schema({
  articleId: { type: mongoose.Schema.Types.ObjectId, ref: "Article", required: true, unique: true, immutable: true },
  editorialAssessment: savedSlot("editorialAssessment"),
  duplicateDetection: savedSlot("duplicateDetection"),
}, { timestamps: true, versionKey: false, strict: "throw" });

articleAnalysisSchema.pre("validate", function () {
  if (analysisDocumentSize(this.toObject()) > ANALYSIS_DOCUMENT_BYTES) this.invalidate("articleId", "Analysis document exceeds storage limit");
});

export default mongoose.models.ArticleAnalysis || mongoose.model("ArticleAnalysis", articleAnalysisSchema);
