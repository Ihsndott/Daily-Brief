import mongoose from "mongoose";
import connectDB from "../lib/mongodb.js";
import Article from "../models/Article.js";
import ArticleAnalysis from "../models/ArticleAnalysis.js";

const apply = process.argv.includes("--apply");
let after;
let examined = 0;
let orphans = 0;
let deleted = 0;
try {
  await connectDB();
  for (;;) {
    const batch = await ArticleAnalysis.find(after ? { _id: { $gt: after } } : {})
      .select("articleId").sort({ _id: 1 }).limit(100).lean();
    if (!batch.length) break;
    const ids = batch.map(row => row.articleId);
    const existing = new Set((await Article.find({ _id: { $in: ids } }).select("_id").lean()).map(row => String(row._id)));
    const missing = batch.filter(row => !existing.has(String(row.articleId)));
    examined += batch.length;
    orphans += missing.length;
    if (apply && missing.length) {
      const result = await ArticleAnalysis.deleteMany({ _id: { $in: missing.map(row => row._id) } });
      deleted += result.deletedCount;
    }
    after = batch.at(-1)._id;
  }
  console.log(JSON.stringify({ examined, orphans, deleted, dryRun: !apply }));
} catch {
  console.error("Article analysis reconciliation could not finish.");
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
