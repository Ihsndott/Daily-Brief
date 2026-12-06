import { articleText, sanitizeArticleContent } from "./article-content.js";
import { validSlug } from "./article-validation.js";
import { ARTICLE_CATEGORIES, ARTICLE_LIMITS } from "./article-fields.js";

export const DUPLICATE_CATEGORY_LIMIT = 12;
export const DUPLICATE_MATCH_LIMIT = 3;
export const DEFAULT_DUPLICATE_THRESHOLDS = { high: 85, moderate: 60 };
const stopWords = new Set("a an and are as at be been but by can could did do for from had has have he her him his how i if in into is it its may more no not of on or our said she so than that the their them then there these they this those to up was we were what when where which who will with would you your".split(" "));
const words = value => value.normalize("NFC").toLowerCase().match(/[\p{L}\p{N}\p{M}]+/gu) || [];
const exactText = value => value.normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim();
const shingles = (values, width) => new Set(Array.from({ length: Math.max(0, values.length - width + 1) },
  (_, index) => values.slice(index, index + width).join(" ")));
const intersection = (left, right) => {
  const [small, large] = left.size < right.size ? [left, right] : [right, left];
  let count = 0;
  for (const term of small) if (large.has(term)) count++;
  return count;
};
const dice = (left, right) => left.size && right.size ? 2 * intersection(left, right) / (left.size + right.size) : 0;

export function duplicateThresholds(high, moderate) {
  const thresholds = { high: Number(high ?? DEFAULT_DUPLICATE_THRESHOLDS.high), moderate: Number(moderate ?? DEFAULT_DUPLICATE_THRESHOLDS.moderate) };
  return Number.isInteger(thresholds.high) && Number.isInteger(thresholds.moderate) &&
    thresholds.moderate > 0 && thresholds.high > thresholds.moderate && thresholds.high < 100 ? thresholds : DEFAULT_DUPLICATE_THRESHOLDS;
}

export function comparisonText(record) {
  if (typeof record?.content !== "string" || record.content.length > ARTICLE_LIMITS.content.max ||
      typeof record.title !== "string" || record.title.length > ARTICLE_LIMITS.title.max) return null;
  const body = articleText(sanitizeArticleContent(record.content), { preserveBlocks: true });
  return words(body).length >= 3 && words(record.title).length ? { title: record.title, body } : null;
}

function features({ title, body }) {
  const bodyWords = words(body);
  const titleWords = words(title);
  return {
    exact: exactText(body),
    headlineWords: new Set(titleWords),
    headlineTrigrams: shingles(Array.from(titleWords.join(" ")), 3),
    bodyShingles: shingles(bodyWords, 3),
    topicWords: new Set([...titleWords, ...bodyWords].filter(word => word.length >= 3 && !stopWords.has(word))),
  };
}

export function comparePublished(source, rows, submittedId, thresholds) {
  const reference = features(source);
  const matches = [];
  let checked = 0;
  let skipped = 0;
  for (const row of rows) {
    if (row.status !== "published" || String(row._id).toLowerCase() === submittedId) continue;
    const candidate = comparisonText(row);
    if (!candidate || !validSlug(row.slug) || row.slug.length > ARTICLE_LIMITS.slug.max ||
        !ARTICLE_CATEGORIES.includes(row.category) || !row.publishedAt || !Number.isFinite(Date.parse(row.publishedAt))) {
      skipped++;
      continue;
    }
    checked++;
    const target = features(candidate);
    const exact = target.exact === reference.exact;
    const commonShingles = intersection(reference.bodyShingles, target.bodyShingles);
    const jaccard = commonShingles / (reference.bodyShingles.size + target.bodyShingles.size - commonShingles);
    const headline = 0.6 * dice(reference.headlineWords, target.headlineWords) +
      0.4 * dice(reference.headlineTrigrams, target.headlineTrigrams);
    const topicCount = intersection(reference.topicWords, target.topicWords);
    const topic = dice(reference.topicWords, target.topicWords);
    if (!exact && jaccard < 0.15 && headline < 0.65 && (topicCount < 3 || topic < 0.22)) continue;
    const contentScore = exact ? 100 : Math.min(99, Math.round(jaccard * 100));
    const classification = exact ? "exact" : contentScore >= thresholds.high ? "high" :
      contentScore >= thresholds.moderate ? "moderate" : "low";
    matches.push({
      preview: {
        slug: row.slug, title: candidate.title, category: row.category, publishedAt: new Date(row.publishedAt).toISOString(),
        headlineScore: Math.round(headline * 100), contentScore, classification,
        similarities: exact ? "The normalized article bodies match exactly." :
          jaccard >= 0.15 ? "The articles share sequences of consecutive words." :
          headline >= 0.65 ? "The headlines share wording or structure." : "The articles share several distinctive terms.",
        differences: exact ? "Differences in case, whitespace or formatting are ignored." :
          "The normalized bodies differ. Review both articles to determine whether their reporting adds distinct information.",
      },
      candidate,
      rank: Math.max(jaccard, 0.7 * headline, 0.8 * topic),
    });
  }
  const severity = { exact: 3, high: 2, moderate: 1, low: 0 };
  matches.sort((left, right) => severity[right.preview.classification] - severity[left.preview.classification] ||
    right.rank - left.rank || right.preview.publishedAt.localeCompare(left.preview.publishedAt) ||
    left.preview.slug.localeCompare(right.preview.slug));
  return { checked, skipped, matched: matches.length, shortlist: matches.slice(0, DUPLICATE_MATCH_LIMIT) };
}
