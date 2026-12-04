import { ARTICLE_CATEGORIES, validImage } from "./article-fields.js";
import { validObjectId, validSlug } from "./article-validation.js";
import { sanitizeArticleContent } from "./article-content.js";

const publicFields = "title slug summary category featuredImage imageAttribution author status publishedAt updatedAt";
const publicationOrder = { publishedAt: -1, _id: -1 };

export const publishedFilter = (filter = {}) => ({ ...filter, status: "published" });
export const articlePath = slug => `/news/${encodeURIComponent(slug)}`;

export function createPublicArticles({ Article, User, connectDB }) {
  async function publicRecords(rows, detail = false) {
    const ids = [...new Set(rows.map(row => String(row.author)).filter(validObjectId))];
    const authors = ids.length && User ? await User.find({ _id: { $in: ids } }).select("_id name").lean() : [];
    const names = new Map(authors.map(author => [String(author._id), author.name]));
    return rows.map(row => ({
      id: String(row._id), slug: row.slug, title: row.title, summary: row.summary, category: row.category,
      featuredImage: validImage(row.featuredImage) ? row.featuredImage : "",
      imageAttribution: row.imageAttribution || "",
      authorName: names.get(String(row.author)) || "Daily Brief",
      status: "published", publishedAt: row.publishedAt ?? null, updatedAt: row.updatedAt ?? null,
      ...(detail && { content: sanitizeArticleContent(row.content) }),
    }));
  }

  async function list({ category, page = 1, limit = 6, excludeSlug, filter, includeTotal = false } = {}) {
    if (category !== undefined && !ARTICLE_CATEGORIES.includes(category)) throw new RangeError("Invalid news category");
    if (!Number.isInteger(page) || page < 1 || page > 10000 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw new RangeError("Invalid news pagination");
    }
    if (excludeSlug !== undefined && !validSlug(excludeSlug)) throw new RangeError("Invalid news slug");
    const query = publishedFilter({ ...filter, ...(category && { category }), ...(excludeSlug && { slug: { $ne: excludeSlug } }) });
    await connectDB();
    const [rows, total] = await Promise.all([
      Article.find(query).select(publicFields).sort(publicationOrder).skip((page - 1) * limit).limit(limit + Number(!includeTotal)).lean(),
      includeTotal ? Article.countDocuments(query) : undefined,
    ]);
    return { articles: await publicRecords(rows.slice(0, limit)), hasMore: includeTotal ? page * limit < total : rows.length > limit, total };
  }

  async function detail(filter) {
    await connectDB();
    const row = await Article.findOne(publishedFilter(filter)).select(`${publicFields} content`).lean();
    return row ? publicDetail(row) : null;
  }

  async function publicDetail(row) { return (await publicRecords([row], true))[0]; }

  async function byIds(ids) {
    if (!ids.length) return [];
    if (ids.length > 12 || !ids.every(validObjectId)) throw new RangeError("Invalid article selection");
    await connectDB();
    const rows = await Article.find(publishedFilter({ _id: { $in: ids } })).select(publicFields).lean();
    const entries = new Map((await publicRecords(rows)).map(article => [article.id, article]));
    return ids.map(id => entries.get(id)).filter(Boolean);
  }

  async function categoryLeads() {
    await connectDB();
    const rows = await Promise.all(ARTICLE_CATEGORIES.map(category =>
      Article.find(publishedFilter({ category })).select(publicFields).sort(publicationOrder).limit(1).lean(),
    ));
    return publicRecords(rows.flat());
  }

  async function sitemapBatch(after, limit) {
    await connectDB();
    const query = publishedFilter(after ? { _id: { $gt: after } } : {});
    return Article.find(query).select("slug updatedAt publishedAt").sort({ _id: 1 }).limit(limit).lean();
  }

  return { list, categoryLeads, publicDetail, byIds, byId: id => detail({ _id: id }), bySlug: slug => validSlug(slug) && slug.length <= 220 ? detail({ slug }) : null, sitemapBatch };
}
