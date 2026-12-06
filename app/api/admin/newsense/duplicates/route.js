import { sharedLimits } from "@/lib/rate-limit-server";
import { createAdminDuplicates } from "@/lib/admin-duplicates-api";
import { analysisStore, publishedComparison, readAnalysisArticle } from "@/lib/article-analysis-server";
import { comparisonThresholds } from "@/lib/published-comparison";
import { generateGemini } from "@/lib/gemini";
import { api } from "@/lib/server";

export const runtime = "nodejs";
export const maxDuration = 30;

export const POST = createAdminDuplicates({
  authenticateToken: api.authenticateToken,
  readArticle: readAnalysisArticle,
  readPublished: publishedComparison,
  analysisStore,
  sharedLimits, generate: generateGemini,
  thresholds: comparisonThresholds(),
});
