import { ApiError } from "./api.js";
import { ARTICLE_CATEGORIES, ARTICLE_STATUSES, ARTICLE_LIMITS, validImage } from "./article-fields.js";
import { articleText, sanitizeArticleContent } from "./article-content.js";

export { ARTICLE_CATEGORIES, ARTICLE_STATUSES, EDITABLE_STATUSES, ARTICLE_LIMITS, validImage } from "./article-fields.js";
const editorialFields = new Set([...Object.keys(ARTICLE_LIMITS), "category"]);
const protectedFields = new Set(["status", "author", "adminFeedback", "reviewedBy", "reviewedAt", "createdAt", "updatedAt", "submittedAt", "publishedAt", "_id", "id", "__v"]);
export const validObjectId = value => typeof value === "string" && /^[a-f\d]{24}$/i.test(value);
export const validSlug = value => typeof value === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
export function validateArticleBody(body, { partial = false } = {}) {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new ApiError(400, "Provide a JSON object");
  const values = {};
  for (const [key, raw] of Object.entries(body)) {
    if (key === "status" && !ARTICLE_STATUSES.includes(raw)) throw new ApiError(400, "Invalid article status");
    if (protectedFields.has(key)) throw new ApiError(403, `Field '${key}' cannot be set through this endpoint`);
    if (!editorialFields.has(key)) throw new ApiError(400, `Unknown article field: ${key}`);
    if (typeof raw !== "string") throw new ApiError(400, `${key} must be a string`);
    let value = raw.trim();
    if (key === "category") {
      if (!ARTICLE_CATEGORIES.includes(value)) throw new ApiError(400, "Invalid article category");
    } else {
      const { min, max } = ARTICLE_LIMITS[key];
      if (value.length < min || value.length > max) throw new ApiError(400, `${key} must contain ${min}–${max} characters`);
    }
    if (key === "content") {
      value = sanitizeArticleContent(value);
      const { min, max } = ARTICLE_LIMITS.content;
      if (articleText(value).length < min || value.length > max) {
        throw new ApiError(400, `Content must contain at least ${min} visible characters and fit within ${max} characters of HTML`);
      }
    }
    if (key === "slug" && !validSlug(value)) throw new ApiError(400, "slug must contain lowercase letters, digits and single hyphens");
    if (key === "featuredImage" && !validImage(value)) throw new ApiError(400, "featuredImage must be an HTTP(S) URL or root-relative path");
    values[key] = value;
  }
  if (!partial) {
    for (const key of ["title", "summary", "content", "category"]) if (!(key in values)) throw new ApiError(400, `${key} is required`);
  }
  if (partial && !Object.keys(values).length) throw new ApiError(400, "Provide at least one editable article field");
  return values;
}

export function parseArticleQuery(url) {
  const params = new URL(url).searchParams;
  const allowed = new Set(["page", "limit", "category", "status", "author", "q", "sort", "searchField"]);
  for (const key of params.keys()) {
    if (!allowed.has(key) || params.getAll(key).length !== 1) throw new ApiError(400, `Invalid or repeated query parameter: ${key}`);
  }
  const integer = (key, fallback, max) => {
    if (!params.has(key)) return fallback;
    const raw = params.get(key);
    if (!/^[1-9]\d*$/.test(raw)) throw new ApiError(400, `${key} must be a positive integer`);
    const value = Number(raw);
    if (!Number.isSafeInteger(value) || value > max) throw new ApiError(400, `${key} must not exceed ${max}`);
    return value;
  };
  const page = integer("page", 1, 10000), limit = integer("limit", 20, 100);
  const filter = {};
  for (const key of ["category", "status", "author"]) {
    if (!params.has(key)) continue;
    const value = params.get(key);
    if (key === "category" && !ARTICLE_CATEGORIES.includes(value)) throw new ApiError(400, "Invalid article category");
    if (key === "status" && !ARTICLE_STATUSES.includes(value)) throw new ApiError(400, "Invalid article status");
    if (key === "author" && !validObjectId(value)) throw new ApiError(400, "Invalid author ID");
    filter[key] = key === "author" ? value.toLowerCase() : value;
  }
  const sort = params.get("sort");
  const searchField = params.get("searchField");
  if (sort !== null && !["submitted", "updated"].includes(sort)) throw new ApiError(400, "Invalid article sort");
  if (searchField !== null && (searchField !== "title" || !params.has("q"))) throw new ApiError(400, "Invalid article search field");
  if (params.has("q")) {
    const value = params.get("q").trim();
    if (!value || value.length > 100) throw new ApiError(400, "q must contain 1–100 characters");
    // Treat search as literal text, never as a client-supplied regex/operator.
    const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const match = { $regex: escaped, $options: "i" };
    if (searchField === "title") filter.title = match;
    else filter.$or = ["title", "summary"].map(key => ({ [key]: match }));
  }
  return { page, limit, filter, sort };
}
