import { createHash } from "node:crypto";
import { ARTICLE_CATEGORIES } from "./article-fields.js";
import { duplicateThresholds, DUPLICATE_CATEGORY_LIMIT } from "./duplicate-similarity.js";
import { publishedFilter } from "./public-articles.js";

export const comparisonThresholds = () => duplicateThresholds(process.env.NEWSENSE_DUPLICATE_HIGH, process.env.NEWSENSE_DUPLICATE_MODERATE);

export function createPublishedComparison(Article, thresholds = comparisonThresholds()) {
  return async function publishedComparison(articleId, { metadataOnly = false } = {}) {
    const groups = await Promise.all(ARTICLE_CATEGORIES.map(category =>
      Article.find(publishedFilter({ category, _id: { $ne: articleId } }))
        .select(`updatedAt publishedAt${metadataOnly ? "" : " slug title category status content"}`)
        .sort({ publishedAt: -1, _id: -1 }).limit(DUPLICATE_CATEGORY_LIMIT + 1).lean()));
    const limitedCategories = ARTICLE_CATEGORIES.filter((_, index) => groups[index].length > DUPLICATE_CATEGORY_LIMIT);
    const windows = groups.map(group => group.slice(0, DUPLICATE_CATEGORY_LIMIT));
    const revision = createHash("sha256").update(JSON.stringify([
      DUPLICATE_CATEGORY_LIMIT, thresholds.high, thresholds.moderate, limitedCategories,
      windows.map(group => group.map(row => [String(row._id), row.updatedAt ?? null, row.publishedAt ?? null])),
    ])).digest("hex");
    return { rows: metadataOnly ? undefined : windows.flat(), limitedCategories, revision };
  };
}
