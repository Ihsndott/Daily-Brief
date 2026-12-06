import { sharedLimits } from "@/lib/rate-limit-server";
import { createAdminNewsSense } from "@/lib/admin-newsense-api";
import { generateGemini } from "@/lib/gemini";
import { api } from "@/lib/server";
import { analysisStore, readAnalysisArticle } from "@/lib/article-analysis-server";

export const runtime = "nodejs";
export const maxDuration = 30;
export const POST = createAdminNewsSense({
  authenticateToken: api.authenticateToken,
  readArticle: readAnalysisArticle,
  analysisStore,
  sharedLimits, generate: generateGemini,
});
