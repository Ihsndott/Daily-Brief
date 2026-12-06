import "server-only";
import Article from "@/models/Article";
import ArticleAnalysis from "@/models/ArticleAnalysis";
import { createArticleAnalysisStore } from "@/lib/article-analysis-store";
import { createPublishedComparison } from "@/lib/published-comparison";

export const analysisStore = createArticleAnalysisStore(ArticleAnalysis);
export const publishedComparison = createPublishedComparison(Article);
export const readAnalysisArticle = (id, { versionOnly = false } = {}) =>
  Article.findOne({ _id: id }).select(versionOnly ? "status updatedAt" : "title summary content status updatedAt").lean();
