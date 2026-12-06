import mongoose from "mongoose";
import { ARTICLE_CATEGORIES } from "./article-fields.js";
import { validObjectId, validSlug } from "./article-validation.js";
import { validateEditorialAssessment } from "./editorial-assessment-schema.js";
import { validSemanticMatch } from "./duplicate-semantic.js";

export const ANALYSIS_SLOT_BYTES = 9500;
export const ANALYSIS_DOCUMENT_BYTES = 19_200;
export const ANALYSIS_VERSION = 1;
export const ANALYSIS_SLOTS = ["editorialAssessment", "duplicateDetection"];
const size = mongoose.mongo.BSON.calculateObjectSize;
const hash = value => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
const uuid = value => typeof value === "string" && /^[a-f0-9-]{36}$/.test(value);
const date = value => value instanceof Date && Number.isFinite(value.getTime());
const id = value => validObjectId(String(value ?? ""));
const count = (value, max) => Number.isInteger(value) && value >= 0 && value <= max;
const text = (value, limit) => typeof value === "string" && value.trim().length > 0 && value.length <= limit && !/[\u0000-\u001f\u007f]/u.test(value);
const exact = (value, keys, optional = []) => value && typeof value === "object" && !Array.isArray(value) &&
  keys.every(key => Object.hasOwn(value, key)) && Object.keys(value).every(key => keys.includes(key) || optional.includes(key));
const iso = value => typeof value === "string" && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
const matchTypes = ["exact", "high", "moderate", "low"];

function validEditorial(value) {
  if (!value || typeof value !== "object") return false;
  const { overallScore, ...assessment } = value;
  if (!validateEditorialAssessment(assessment)) return false;
  const scores = Object.values(assessment.scores);
  return overallScore === Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length);
}

function validDuplicate(value) {
  if (!exact(value, ["classification", "matches", "semantic", "thresholds", "scope"])) return false;
  const { classification, matches, semantic, thresholds, scope } = value;
  if (!exact(thresholds, ["high", "moderate"]) || !count(thresholds.high, 99) || !count(thresholds.moderate, 99) ||
      thresholds.moderate < 1 || thresholds.moderate >= thresholds.high ||
      !exact(scope, ["checked", "skipped", "matched", "perCategoryLimit", "limitedCategories"]) ||
      !count(scope.perCategoryLimit, 12) || scope.perCategoryLimit < 1 || !count(scope.checked, 72) ||
      !count(scope.skipped, 72) || scope.checked + scope.skipped > 72 || !count(scope.matched, scope.checked) ||
      !Array.isArray(scope.limitedCategories) || scope.limitedCategories.length > 6 ||
      new Set(scope.limitedCategories).size !== scope.limitedCategories.length ||
      !scope.limitedCategories.every(category => ARTICLE_CATEGORIES.includes(category)) ||
      !Array.isArray(matches) || matches.length !== Math.min(scope.matched, 3) ||
      classification !== (matches[0]?.classification ?? "none")) return false;
  if (!matches.every(match => exact(match, ["slug", "title", "category", "publishedAt", "headlineScore", "contentScore", "classification",
    "similarities", "differences"], ["semantic"]) && validSlug(match.slug) && match.slug.length <= 220 && text(match.title, 200) &&
    ARTICLE_CATEGORIES.includes(match.category) && iso(match.publishedAt) && count(match.headlineScore, 100) &&
    count(match.contentScore, 100) && matchTypes.includes(match.classification) &&
    match.classification === (match.contentScore === 100 ? "exact" : match.contentScore >= thresholds.high ? "high" :
      match.contentScore >= thresholds.moderate ? "moderate" : "low") &&
    text(match.similarities, 350) && text(match.differences, 350) &&
    (!Object.hasOwn(match, "semantic") || validSemanticMatch(match.semantic)))) return false;
  return exact(semantic, ["status", "checked"]) &&
    ["completed", "no_candidates", "size_limit", "skipped_exact"].includes(semantic.status) &&
    count(semantic.checked, matches.length) && semantic.checked === matches.filter(match => match.semantic).length &&
    (semantic.status === "completed") === (semantic.checked > 0) &&
    (semantic.status === "no_candidates") === (matches.length === 0) &&
    (semantic.status === "skipped_exact") === (classification === "exact");
}

export function validAnalysisSlot(slot, entry) {
  const duplicate = slot === "duplicateDetection";
  if (!ANALYSIS_SLOTS.includes(slot) || !exact(entry,
    ["articleVersion", "fingerprint", "completedAt", "admin", "schemaVersion", "revision", "result",
      ...(duplicate ? ["comparisonRevision"] : [])]) ||
    !date(entry.articleVersion) || !date(entry.completedAt) || !id(entry.admin) ||
    !hash(entry.fingerprint) || !uuid(entry.revision) || entry.schemaVersion !== ANALYSIS_VERSION ||
    (duplicate && !hash(entry.comparisonRevision))) return false;
  return (duplicate ? validDuplicate(entry.result) : validEditorial(entry.result)) && size(entry) <= ANALYSIS_SLOT_BYTES;
}

export const analysisDocumentSize = value => size(value);
