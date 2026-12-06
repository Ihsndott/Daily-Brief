import { createToolProtection, sharedLimitResponse } from "./shared-rate-limit.js";
import { ApiError } from "./api.js";
import { articleText, sanitizeArticleContent } from "./article-content.js";
import { validObjectId } from "./article-validation.js";
import { editorialInstructions, editorialSchema, validateEditorialAssessment } from "./editorial-assessment-schema.js";
import { ARTICLE_DATA_BOUNDARY, GeminiError } from "./gemini-generation.js";

const pending = "pending_review";
const maxBytes = 1024;
const changed = "The article has changed. Reload the article before analyzing it again.";
const unavailable = "NewsSense is temporarily unavailable. You can continue reviewing the article manually.";
const json = (body, status = 200, headers = {}) => Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });

export async function readAdminArticleRequest(request) {
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    throw new ApiError(415, "Send a JSON request body.");
  }
  const oversized = () => new ApiError(413, "Send only the article ID and optional article version.");
  if (Number(request.headers.get("content-length")) > maxBytes) throw oversized();
  const reader = request.body?.getReader();
  if (!reader) throw new ApiError(400, "Provide an article ID.");
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let data = "";
  let bytes = 0;
  let timer;
  try {
    const deadline = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new ApiError(408, "The request body took too long to arrive.")), 3000);
    });
    for (;;) {
      const item = await Promise.race([reader.read(), deadline]);
      if (item.done) break;
      bytes += item.value.byteLength;
      if (bytes > maxBytes) throw oversized();
      data += decoder.decode(item.value, { stream: true });
    }
    const input = JSON.parse(data + decoder.decode());
    if (!input || typeof input !== "object" || Array.isArray(input) ||
        Object.keys(input).some(key => key !== "articleId" && key !== "expectedUpdatedAt")) {
      throw new ApiError(400, "Send only the article ID and optional article version.");
    }
    if (!validObjectId(input.articleId)) throw new ApiError(400, "Invalid article ID.");
    if (Object.hasOwn(input, "expectedUpdatedAt") &&
        (typeof input.expectedUpdatedAt !== "string" || articleReviewTimestamp(input.expectedUpdatedAt) !== input.expectedUpdatedAt)) {
      throw new ApiError(400, "Provide the article's current updatedAt as expectedUpdatedAt.");
    }
    return { articleId: input.articleId.toLowerCase(), expectedUpdatedAt: input.expectedUpdatedAt };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(400, "Invalid JSON request body.");
  } finally {
    clearTimeout(timer);
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export const articleReviewTimestamp = value => {
  const date = new Date(value ?? NaN);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
};

export function createAdminNewsSense({ authenticateToken, readArticle, generate, analysisStore, sharedLimits, now = Date.now }) {
  const protect = createToolProtection(sharedLimits, "admin-editorial", 4, 20, "analysis_in_progress", now);
  return async function analyze(request) {
    try {
      const bearer = /^Bearer ([^\s]+)$/.exec(request.headers.get("authorization") || "");
      if (!bearer) throw new ApiError(401, "Please sign in to use NewsSense.");
      const admin = await authenticateToken(bearer[1]);
      if (admin?.role !== "Admin") throw new ApiError(403, "Admin access required.");
      const { articleId, expectedUpdatedAt } = await readAdminArticleRequest(request);
      const article = await readArticle(articleId);
      if (!article) throw new ApiError(404, "Article not found.");
      if (article.status !== pending) throw new ApiError(409, "Only articles pending review can be analyzed.");
      const version = articleReviewTimestamp(article.updatedAt);
      if (!version || (expectedUpdatedAt && expectedUpdatedAt !== version)) throw new ApiError(409, changed);
      const source = {
        title: article.title,
        summary: article.summary,
        body: articleText(sanitizeArticleContent(article.content || ""), { preserveBlocks: true }),
      };
      if (!source.title?.trim() || !source.summary?.trim() || source.body.replace(/\s+/g, " ").length < 50) {
        throw new ApiError(422, "This article needs a headline, summary, and at least 50 characters of body text.");
      }
      const prompt = JSON.stringify(source);
      if (source.body.length > 12_000 || prompt.length > 16_000) {
        throw new ApiError(413, "This article is too long to analyze in full. Please review it manually.");
      }

      const id = String(admin._id);
      const release = await protect(id, articleId);
      try {
        const baseline = await analysisStore?.snapshot(articleId, "editorialAssessment");
        const validate = value => validateEditorialAssessment(value, source);
        const result = await generate({ prompt, systemInstruction: `${editorialInstructions}\n${ARTICLE_DATA_BOUNDARY}`, schema: editorialSchema,
          validate, maxOutputTokens: 2048 });
        if (!validate(result)) throw new GeminiError("invalid_response");
        const current = await readArticle(articleId, { versionOnly: true });
        if (!current || current.status !== pending || articleReviewTimestamp(current.updatedAt) !== version) throw new ApiError(409, changed);
        const scores = Object.values(result.scores);
        const completedAt = new Date(now()).toISOString();
        const analysis = {
          ...result, overallScore: Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length),
        };
        const persistence = await analysisStore?.save({ articleId, slot: "editorialAssessment", article, adminId: id,
          completedAt, result: analysis, baseline, readArticle });
        return json({ articleId, updatedAt: version, completedAt, analysis, ...persistence });
      } finally {
        await release();
      }
    } catch (error) {
      const limited = sharedLimitResponse(error);
      if (limited) return limited;
      if (error instanceof ApiError) {
        const code = error.status === 409 ? "article_changed" : undefined;
        return json({ code, message: error.message }, error.status);
      }
      if (error instanceof GeminiError) {
        const message = {
          timeout: "NewsSense took too long. Try again or continue reviewing manually.",
          rate_limited: "NewsSense is busy. Try again shortly.",
          invalid_response: "NewsSense returned an assessment that could not be validated. Try again or continue reviewing manually.",
        }[error.code] || unavailable;
        return json({ message }, error.status);
      }
      return json({ message: unavailable }, 503);
    }
  };
}
