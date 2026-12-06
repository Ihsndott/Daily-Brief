import { createHash, randomUUID } from "node:crypto";
import { ANALYSIS_VERSION, validAnalysisSlot } from "./analysis-record.js";

export const articleFingerprint = article => createHash("sha256").update(JSON.stringify([
  article.title, article.summary, article.content,
])).digest("hex");

export function isCurrentAnalysis(article, entry) {
  return article?.status === "pending_review" && new Date(article.updatedAt).getTime() === entry.articleVersion.getTime() &&
    articleFingerprint(article) === entry.fingerprint;
}

export function createArticleAnalysisStore(ArticleAnalysis) {
  const get = articleId => ArticleAnalysis.findOne({ articleId }).lean();
  const remove = articleId => ArticleAnalysis.deleteOne({ articleId });

  async function snapshot(articleId, slot) {
    try { return { previous: (await get(articleId))?.[slot] }; }
    catch { return null; }
  }

  async function save({ articleId, slot, article, adminId, completedAt, result, comparisonRevision, baseline, readArticle }) {
    if (!baseline) return { saved: false, saveReason: "storage_unavailable" };
    const entry = {
      articleVersion: new Date(article.updatedAt), fingerprint: articleFingerprint(article), admin: adminId,
      completedAt: new Date(completedAt), revision: randomUUID(), schemaVersion: ANALYSIS_VERSION, result,
      ...(slot === "duplicateDetection" && { comparisonRevision }),
    };
    if (!validAnalysisSlot(slot, entry)) return { saved: false, saveReason: "storage_limit" };
    const key = `${slot}.revision`;
    const filter = { articleId, [key]: baseline.previous?.revision ?? { $exists: false } };
    const change = { $set: { [slot]: entry } };
    const options = { runValidators: true };
    try {
      const latest = await readArticle(articleId);
      if (!isCurrentAnalysis(latest, entry)) return { saved: false, outdated: true, saveReason: "outdated" };
      await ArticleAnalysis.init();
      let written;
      try {
        written = await ArticleAnalysis.updateOne(filter, change, { ...options, upsert: !baseline.previous });
      } catch (error) {
        if (error?.code !== 11000) throw error;
        // Another request may have inserted the other slot while this request was running.
        written = await ArticleAnalysis.updateOne(filter, change, options);
      }
      if (!written.matchedCount && !written.upsertedCount) return { saved: false, saveReason: "superseded" };
      const current = await readArticle(articleId);
      if (!current) {
        await remove(articleId);
        return { saved: false, outdated: true, saveReason: "outdated" };
      }
      if (!isCurrentAnalysis(current, entry)) {
        const rollback = baseline.previous ? { $set: { [slot]: baseline.previous } } : { $unset: { [slot]: 1 } };
        await ArticleAnalysis.updateOne({ articleId, [key]: entry.revision }, rollback, options);
        return { saved: false, outdated: true, saveReason: "outdated" };
      }
      return { saved: true };
    } catch {
      return { saved: false, saveReason: "storage_unavailable" };
    }
  }

  return { get, remove, snapshot, save };
}
