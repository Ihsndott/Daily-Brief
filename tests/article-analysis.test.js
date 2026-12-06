import { test } from "node:test";
import assert from "node:assert/strict";
import ArticleAnalysis from "../models/ArticleAnalysis.js";
import { analysisDocumentSize, ANALYSIS_DOCUMENT_BYTES, ANALYSIS_SLOT_BYTES, validAnalysisSlot } from "../lib/analysis-record.js";
import { articleFingerprint, createArticleAnalysisStore } from "../lib/article-analysis-store.js";
import { createAdminNewsSense } from "../lib/admin-newsense-api.js";
import { createAdminDuplicates } from "../lib/admin-duplicates-api.js";
import { createSavedAnalysisApi } from "../lib/admin-saved-analysis-api.js";
import { analysisModelFixture } from "./fixtures/analysis-store.js";
import { reviewBody, reviewSummary, reviewTitle, sampleAssessment } from "./fixtures/editorial-assessment.js";

const articleId = "a".repeat(24);
const adminId = "b".repeat(24);
const version = new Date("2026-04-20T12:00:00.000Z");
const revision = "1".repeat(64);
const article = { title: reviewTitle, summary: reviewSummary, content: `<p>${reviewBody}</p>`, updatedAt: version, status: "pending_review" };
const emptyDuplicate = { classification: "none", matches: [], semantic: { status: "no_candidates", checked: 0 },
  thresholds: { high: 85, moderate: 60 }, scope: { checked: 0, skipped: 0, matched: 0, perCategoryLimit: 12, limitedCategories: [] } };
const editorial = { ...sampleAssessment, overallScore: 78 };
const token = "test-admin";
const authenticateToken = async auth => ({ _id: adminId, role: auth === token ? "Admin" : "Journalist" });
const ctx = (id = articleId) => ({ params: Promise.resolve({ articleId: id }) });
const get = (auth = token) => new Request("http://localhost/saved", { headers: auth ? { Authorization: `Bearer ${auth}` } : {} });
const post = () => new Request("http://localhost/analyze", { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
  body: JSON.stringify({ articleId, expectedUpdatedAt: version.toISOString() }) });

function fixture() {
  const model = analysisModelFixture();
  const analysisStore = createArticleAnalysisStore(model);
  const state = { article: { ...article }, revision, rows: [] };
  const readArticle = async () => state.article;
  const readPublished = async () => ({ rows: state.rows, limitedCategories: [], revision: state.revision });
  const deps = { analysisStore, authenticateToken, readArticle, readPublished };
  return {
    model, state, analysisStore, readArticle, deps,
    analyze: createAdminNewsSense({ ...deps, generate: async () => sampleAssessment }),
    duplicates: createAdminDuplicates({ ...deps, generate: async () => { throw new Error("provider failure"); } }),
    retrieve: createSavedAnalysisApi(deps),
  };
}

test("analysis endpoints persist independent fields and retrieval detects subject and comparison changes", async () => {
  const { analyze, duplicates, analysisStore, retrieve, state, deps } = fixture();
  const empty = await (await retrieve(get(), ctx())).json();
  assert.equal(empty.editorialAssessment, null);
  assert.equal(empty.duplicateDetection, null);
  const responses = await Promise.all([analyze(post()), duplicates(post())]);
  assert.deepEqual(await Promise.all(responses.map(async response => (await response.json()).saved)), [true, true]);
  const stored = await analysisStore.get(articleId);
  assert.equal(stored.editorialAssessment.admin, adminId);
  assert.equal(stored.duplicateDetection.comparisonRevision, revision);
  assert.equal(stored.editorialAssessment.fingerprint, articleFingerprint(article));
  const reopened = createSavedAnalysisApi(deps);
  const saved = await (await reopened(get(), ctx())).json();
  assert.equal(saved.editorialAssessment.saved, true);
  assert.deepEqual(saved.editorialAssessment.analysis, editorial);
  assert.equal(saved.editorialAssessment.outdated, false);
  assert.equal(saved.duplicateDetection.outdated, false);
  assert.doesNotMatch(JSON.stringify(saved), /fingerprint|schemaVersion|bbbbbbbb/);
  state.revision = "2".repeat(64);
  const publishedChanged = await (await reopened(get(), ctx())).json();
  assert.equal(publishedChanged.editorialAssessment.outdated, false);
  assert.equal(publishedChanged.duplicateDetection.outdated, true);
  state.article.content += " and one more sentence.";
  assert.equal((await (await reopened(get(), ctx())).json()).editorialAssessment.outdated, true);
  state.article = { ...article, updatedAt: new Date(version.getTime() + 1), status: "approved" };
  assert.equal((await (await reopened(get(), ctx())).json()).editorialAssessment.outdated, true);
  state.article = { ...state.article, status: "pending_review", updatedAt: new Date(version.getTime() + 2) };
  assert.equal((await (await reopened(get(), ctx())).json()).editorialAssessment.outdated, true);
  assert.equal((await retrieve(get(""), ctx())).status, 401);
  assert.equal((await retrieve(get("writer"), ctx())).status, 403);
  assert.equal((await retrieve(get(), ctx("bad"))).status, 400);
  state.article = null;
  assert.equal((await retrieve(get(), ctx())).status, 404);
});

test("reanalysis replaces a slot without losing its sibling and stale contenders cannot overwrite it", async () => {
  const { analyze, duplicates, analysisStore, readArticle, deps } = fixture();
  assert.equal((await (await analyze(post())).json()).saved, true);
  assert.equal((await (await duplicates(post())).json()).saved, true);
  const previous = await analysisStore.get(articleId);
  const baseline = await analysisStore.snapshot(articleId, "editorialAssessment");
  const updated = { ...editorial, recommendation: { ...editorial.recommendation, explanation: "Verify the figures before proceeding." } };
  const input = { articleId, slot: "editorialAssessment", article, adminId, completedAt: version.toISOString(),
    result: updated, baseline, readArticle };
  const [first, second] = await Promise.all([analysisStore.save(input), analysisStore.save({ ...input, result: editorial })]);
  assert.equal([first, second].filter(response => response.saved).length, 1);
  assert.equal([first, second].find(response => !response.saved).saveReason, "superseded");
  const successful = createAdminNewsSense({ ...deps, generate: async () => ({ ...sampleAssessment, recommendation: updated.recommendation }) });
  assert.equal((await (await successful(post())).json()).saved, true);
  const next = await analysisStore.get(articleId);
  assert.deepEqual(next.duplicateDetection, previous.duplicateDetection);
  assert.deepEqual(next.editorialAssessment.result, updated);
  assert.notEqual(next.editorialAssessment.revision, previous.editorialAssessment.revision);
});

test("generation and database failures leave old results intact", async () => {
  const { analyze, duplicates, deps, model, state, analysisStore } = fixture();
  await analyze(post());
  await duplicates(post());
  const previous = await analysisStore.get(articleId);
  const unavailable = createAdminNewsSense({ ...deps, generate: async () => { throw new Error("failure"); } });
  assert.equal((await unavailable(post())).status, 503);
  const invalid = createAdminNewsSense({ ...deps, generate: async () => ({
    ...sampleAssessment, headline: { ...sampleAssessment.headline, alternatives: ["Council reports 50,000 new trips"] },
  }) });
  assert.equal((await invalid(post())).status, 502);
  assert.deepEqual(await analysisStore.get(articleId), previous);
  state.rows = [{ _id: "c".repeat(24), status: "published", title: reviewTitle, slug: "another-headline", category: "World",
    content: "<p>The city met on Monday to discuss long-term transportation needs.</p>", publishedAt: version }];
  const fallback = await (await duplicates(post())).json();
  assert.equal(fallback.saveReason, "semantic_unavailable");
  assert.equal(fallback.saved, false);
  model.updateOne = async () => { throw new Error("write unavailable"); };
  const unsaved = await (await analyze(post())).json();
  assert.equal(unsaved.saved, false);
  assert.equal(unsaved.saveReason, "storage_unavailable");
  assert.deepEqual(unsaved.analysis, editorial);
  assert.deepEqual(await analysisStore.get(articleId), previous);
});

test("a subject changed during storage cannot replace the old result, and deletion removes the raced record", async () => {
  const { analyze, duplicates, analysisStore, state, model, readArticle } = fixture();
  await analyze(post());
  await duplicates(post());
  const previous = await analysisStore.get(articleId);
  const update = model.updateOne;
  const save = async next => {
    const baseline = await analysisStore.snapshot(articleId, "editorialAssessment");
    let first = true;
    model.updateOne = async (...args) => {
      const result = await update(...args);
      if (first) { first = false; state.article = next; }
      return result;
    };
    return analysisStore.save({ articleId, slot: "editorialAssessment", article, adminId, completedAt: version.toISOString(),
      result: editorial, baseline, readArticle });
  };
  assert.deepEqual(await save({ ...article, updatedAt: new Date(version.getTime() + 1) }),
    { saved: false, outdated: true, saveReason: "outdated" });
  const rolledBack = await analysisStore.get(articleId);
  assert.deepEqual(rolledBack.editorialAssessment, previous.editorialAssessment);
  assert.deepEqual(rolledBack.duplicateDetection, previous.duplicateDetection);
  state.article = { ...article };
  assert.deepEqual(await save(null), { saved: false, outdated: true, saveReason: "outdated" });
  assert.equal(await analysisStore.get(articleId), null);
});

test("Mongoose enforces the unique index, bounded slots and strict results", async () => {
  const base = { articleVersion: version, fingerprint: "a".repeat(64), completedAt: version, admin: adminId,
    schemaVersion: 1, revision: "cb642578-4b42-4893-937a-cc15074234c7" };
  const document = new ArticleAnalysis({ articleId, editorialAssessment: { ...base, result: editorial },
    duplicateDetection: { ...base, result: emptyDuplicate, comparisonRevision: revision } });
  await document.validate();
  assert.ok(ArticleAnalysis.schema.indexes().some(([keys, options]) => keys.articleId === 1 && options.unique));
  assert.ok(analysisDocumentSize(document.toObject()) < ANALYSIS_DOCUMENT_BYTES);
  const oversized = structuredClone(editorial);
  const issue = { topic: "Grammar", excerpt: "識".repeat(160), explanation: "語".repeat(200), improvement: "書".repeat(200) };
  oversized.grammar = Array.from({ length: 3 }, () => issue);
  oversized.bias = Array.from({ length: 3 }, () => ({ ...issue, topic: "Potential bias" }));
  const huge = { ...base, result: oversized };
  assert.ok(analysisDocumentSize(huge) > ANALYSIS_SLOT_BYTES);
  assert.equal(validAnalysisSlot("editorialAssessment", huge), false);
  document.editorialAssessment = huge;
  await assert.rejects(document.validate(), /oversized analysis/);
  assert.equal(validAnalysisSlot("duplicateDetection", { ...base, comparisonRevision: revision, result: { ...emptyDuplicate, raw: "discard" } }), false);
});
