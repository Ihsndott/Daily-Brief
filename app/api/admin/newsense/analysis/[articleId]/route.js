import { analysisStore, publishedComparison, readAnalysisArticle } from "@/lib/article-analysis-server";
import { createSavedAnalysisApi } from "@/lib/admin-saved-analysis-api";
import { api } from "@/lib/server";

export const runtime = "nodejs";
export const GET = createSavedAnalysisApi({
  authenticateToken: api.authenticateToken, readArticle: readAnalysisArticle, readPublished: publishedComparison, analysisStore,
});
