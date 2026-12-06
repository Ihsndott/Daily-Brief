import { ApiError } from "./api.js";
import { validObjectId } from "./article-validation.js";
import { articleReviewTimestamp } from "./admin-newsense-api.js";
import { validAnalysisSlot } from "./analysis-record.js";
import { isCurrentAnalysis } from "./article-analysis-store.js";

const json = (body, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export function createSavedAnalysisApi({ authenticateToken, readArticle, readPublished, analysisStore }) {
  return async (request, context) => {
    try {
      const bearer = /^Bearer ([^\s]+)$/.exec(request.headers.get("authorization") || "");
      if (!bearer) throw new ApiError(401, "Please sign in to use NewsSense.");
      const user = await authenticateToken(bearer[1]);
      if (user?.role !== "Admin") throw new ApiError(403, "Admin access required.");
      const { articleId: rawId } = await context.params;
      if (!validObjectId(rawId)) throw new ApiError(400, "Invalid article ID.");
      const articleId = rawId.toLowerCase();
      const article = await readArticle(articleId);
      if (!article) throw new ApiError(404, "Article not found.");
      const stored = await analysisStore.get(articleId);
      const editorial = validAnalysisSlot("editorialAssessment", stored?.editorialAssessment) ? stored.editorialAssessment : null;
      const duplicate = validAnalysisSlot("duplicateDetection", stored?.duplicateDetection) ? stored.duplicateDetection : null;
      const compare = duplicate || new URL(request.url).searchParams.get("compare") === "1";
      const comparisonRevision = compare ? (await readPublished(articleId, { metadataOnly: true })).revision : null;
      const view = entry => ({
        articleId, updatedAt: entry.articleVersion.toISOString(), completedAt: entry.completedAt.toISOString(),
        saved: true, outdated: !isCurrentAnalysis(article, entry),
      });
      const duplicateView = duplicate && view(duplicate);
      return json({
        articleId, updatedAt: articleReviewTimestamp(article.updatedAt), status: article.status, comparisonRevision,
        editorialAssessment: editorial && { ...view(editorial), analysis: editorial.result },
        duplicateDetection: duplicate && { ...duplicateView, ...duplicate.result, comparisonRevision: duplicate.comparisonRevision,
          outdated: duplicateView.outdated || duplicate.comparisonRevision !== comparisonRevision },
      });
    } catch (error) {
      if (error instanceof ApiError) return json({ message: error.message }, error.status);
      return json({ message: "Saved NewsSense results are temporarily unavailable." }, 503);
    }
  };
}
