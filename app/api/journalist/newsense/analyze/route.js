import { sharedLimits } from "@/lib/rate-limit-server";
import { generateGemini } from "@/lib/gemini";
import { createJournalistNewsSense } from "@/lib/journalist-newsense-api";
import { api } from "@/lib/server";
import Article from "@/models/Article";

export const runtime = "nodejs";
export const maxDuration = 30;
export const POST = createJournalistNewsSense({
  authenticateToken: api.authenticateToken,
  findOwnedArticle: (id, author) => Article.findOne({ _id: id, author }).select("status").lean(),
  sharedLimits, generate: generateGemini,
});
