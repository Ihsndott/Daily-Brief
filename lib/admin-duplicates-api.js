import { createToolProtection, sharedLimitResponse } from "./shared-rate-limit.js";
import { ApiError } from "./api.js";
import { articleReviewTimestamp, readAdminArticleRequest } from "./admin-newsense-api.js";
import { comparePublished, comparisonText, DEFAULT_DUPLICATE_THRESHOLDS, DUPLICATE_CATEGORY_LIMIT } from "./duplicate-similarity.js";
import { assessDuplicateShortlist } from "./duplicate-semantic.js";

const changed = "The article has changed. Reload it before checking for duplicates.";
const json = (body, status = 200, headers = {}) => Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });

export function createAdminDuplicates({ authenticateToken, readArticle, readPublished, generate, analysisStore, sharedLimits, now = Date.now,
  thresholds = DEFAULT_DUPLICATE_THRESHOLDS }) {
  const protect = createToolProtection(sharedLimits, "admin-duplicates", 4, 20, "duplicate_check_in_progress", now);
  return async function checkDuplicates(request) {
    try {
      const bearer = /^Bearer ([^\s]+)$/.exec(request.headers.get("authorization") || "");
      if (!bearer) throw new ApiError(401, "Please sign in to use NewsSense.");
      const admin = await authenticateToken(bearer[1]);
      if (admin?.role !== "Admin") throw new ApiError(403, "Admin access required.");
      const { articleId, expectedUpdatedAt } = await readAdminArticleRequest(request);
      const id = String(admin._id);
      const release = await protect(id, articleId);
      try {
        const article = await readArticle(articleId);
        if (!article) throw new ApiError(404, "Article not found.");
        if (article.status !== "pending_review") throw new ApiError(409, "Only articles pending review can be checked for duplicates.");
        const version = articleReviewTimestamp(article.updatedAt);
        if (!version || (expectedUpdatedAt && version !== expectedUpdatedAt)) throw new ApiError(409, changed);
        const source = comparisonText(article);
        if (!source) throw new ApiError(422, "The submission needs a usable headline and body for duplicate comparison.");
        const baseline = await analysisStore?.snapshot(articleId, "duplicateDetection");
        const { rows, limitedCategories, revision: comparisonRevision } = await readPublished(articleId);
        const { checked, skipped, matched, shortlist } = comparePublished(source, rows, articleId, thresholds);
        const { matches, semantic } = await assessDuplicateShortlist(source, shortlist, generate);
        const current = await readArticle(articleId, { versionOnly: true });
        if (!current || current.status !== "pending_review" || articleReviewTimestamp(current.updatedAt) !== version) {
          throw new ApiError(409, changed);
        }
        const completedAt = new Date(now()).toISOString();
        const result = {
          classification: matches[0]?.classification ?? "none", matches, semantic, thresholds,
          scope: { checked, skipped, matched, perCategoryLimit: DUPLICATE_CATEGORY_LIMIT, limitedCategories },
        };
        let persistence;
        if (analysisStore) {
          if (semantic.status === "unavailable") persistence = { saved: false, saveReason: "semantic_unavailable" };
          else {
            const latest = await readPublished(articleId, { metadataOnly: true }).catch(() => null);
            if (!latest) persistence = { saved: false, saveReason: "storage_unavailable" };
            else if (latest.revision !== comparisonRevision) persistence = { saved: false, outdated: true, saveReason: "outdated" };
            else persistence = await analysisStore.save({ articleId, slot: "duplicateDetection", article, adminId: id,
              completedAt, result, comparisonRevision, baseline, readArticle });
          }
        }
        return json({ articleId, updatedAt: version, completedAt, ...result, comparisonRevision, ...persistence });
      } finally {
        await release();
      }
    } catch (error) {
      const limited = sharedLimitResponse(error);
      if (limited) return limited;
      if (error instanceof ApiError) return json({ code: error.status === 409 ? "article_changed" : undefined, message: error.message }, error.status);
      return json({ message: "Duplicate detection is temporarily unavailable. You can continue reviewing manually." }, 503);
    }
  };
}
