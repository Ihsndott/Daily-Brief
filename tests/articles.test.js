import { test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import Article from "../models/Article.js";
import { createApi } from "../lib/api.js";
import { createArticleApi } from "../lib/article-api.js";
import { createPublicArticles } from "../lib/public-articles.js";
import { ARTICLE_STATUSES } from "../lib/article-validation.js";

const writerId = "111111111111111111111111", otherId = "222222222222222222222222", adminId = "333333333333333333333333";
const articleId = "444444444444444444444444";
const secret = "article-tests-only-jwt-secret";
const content = { title: "A news article title", summary: "A sufficiently detailed news summary.", content: "A detailed article describing a news event with sufficient context and verified information.", category: "Politics" };
const context = id => ({ params: Promise.resolve({ id }) });
const tokenFor = (userId = writerId, role = "Journalist", options = {}) => jwt.sign({ userId, role }, secret, { expiresIn: "2h", ...options });
function request(method = "GET", body, token, query = "") {
  return new Request(`http://localhost:3000/api/articles${query}`, { method, headers: { ...(token !== undefined ? { authorization: `Bearer ${token}` } : {}), "Content-Type": "application/json" }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
}
function matches(row, filter) {
  return Object.entries(filter).every(([key, value]) => {
    if (key === "$or") return value.some(option => matches(row, option));
    if (value?.$regex !== undefined) return new RegExp(value.$regex, value.$options).test(row[key]);
    if (value?.$ne === null) return row[key] != null;
    if (value?.$ne !== undefined) return row[key] !== value.$ne;
    if (value instanceof Date) return new Date(row[key]).getTime() === value.getTime();
    return String(row[key]) === String(value);
  });
}
function fixture() {
  const rows = [];
  const users = [
    { _id: writerId, role: "Journalist", isActive: true, isApproved: true },
    { _id: otherId, role: "Journalist", isActive: true, isApproved: true },
    { _id: adminId, role: "Admin", isActive: true, isApproved: true },
  ];
  const state = { connections: 0, init: 0, writes: 0, error: null, beforeWrite: null, lastFilter: null, lastUpdate: null };
  const connectDB = async () => { state.connections++; };
  const auth = createApi({ User: { findById: async id => users.find(user => user._id === id) }, connectDB, jwt, env: { JWT_SECRET: secret } });
  function query(execute) {
    let skip = 0, limit = Infinity, sort = false;
    return {
      select() { return this; }, sort(order) { sort = Object.keys(order)[0]; return this; },
      skip(value) { skip = value; return this; }, limit(value) { limit = value; return this; },
      async lean() {
        if (state.error) throw state.error;
        let result = await execute();
        if (Array.isArray(result)) { if (sort) result.sort((a, b) => new Date(b[sort] ?? 0) - new Date(a[sort] ?? 0) || b._id.localeCompare(a._id)); result = result.slice(skip, skip + limit); }
        return structuredClone(result);
      },
    };
  }
  function duplicate(slug, except) {
    if (rows.some(row => row.slug === slug && row._id !== except)) throw Object.assign(new Error("duplicate"), { code: 11000 });
  }
  const model = {
    init: async () => { state.init++; },
    create: async values => {
      if (state.error) throw state.error;
      duplicate(values.slug);
      // Real schema validation without a connection; doubles only handle storage.
      const doc = new Article(values);
      await doc.validate();
      if (rows.some(row => row._id === String(doc._id) || row.slug === doc.slug)) throw Object.assign(new Error("duplicate"), { code: 11000 });
      const now = new Date();
      const row = { ...doc.toObject(), _id: String(doc._id), author: String(doc.author), createdAt: now, updatedAt: now };
      rows.push(row); state.writes++; return row;
    },
    find: filter => query(() => rows.filter(row => matches(row, filter))),
    findOne: filter => query(() => rows.find(row => matches(row, filter)) || null),
    countDocuments: async filter => rows.filter(row => matches(row, filter)).length,
    findOneAndUpdate: (filter, update, options) => query(async () => {
      state.lastFilter = filter; state.lastUpdate = update;
      await state.beforeWrite?.();
      const row = rows.find(row => matches(row, filter));
      if (!row) return null;
      if (update.$set.slug) duplicate(update.$set.slug, row._id);
      Object.assign(row, update.$set, options?.timestamps === false ? {} : { updatedAt: new Date() }); state.writes++; return row;
    }),
    findOneAndDelete: filter => query(async () => {
      state.lastFilter = filter;
      await state.beforeWrite?.();
      const index = rows.findIndex(row => matches(row, filter));
      if (index === -1) return null;
      state.writes++; return rows.splice(index, 1)[0];
    }),
  };
  const api = createArticleApi({ Article: model, connectDB, authenticateToken: auth.authenticateToken });
  function seed(status = "draft", author = writerId, extra = {}) {
    const row = { _id: articleId, ...content, slug: "example-news", featuredImage: "", imageAttribution: "", author, status, adminFeedback: "Private editorial feedback", submittedAt: null, publishedAt: status === "published" ? new Date() : null, createdAt: new Date(), updatedAt: new Date(), ...extra };
    rows.push(row); return row;
  }
  return { api, rows, users, state, seed, model, connectDB };
}

test("public news uses publication order, scoped pagination, safe slugs and a public-only projection", async () => {
  const { seed, state, model, connectDB } = fixture();
  const latest = seed("published", writerId, { _id: otherId, slug: "newest-by-publication", publishedAt: new Date(300), createdAt: new Date(100) });
  const older = seed("published", writerId, { _id: adminId, slug: "older-by-publication", publishedAt: new Date(100), createdAt: new Date(500) });
  seed("published", writerId, { _id: "666666666666666666666666", category: "Sports", slug: "sports-public", publishedAt: new Date(200) });
  for (const status of ["draft", "pending_review", "approved", "changes_requested", "rejected"]) seed(status, writerId, { slug: status.replaceAll("_", "-") });
  const User = { find: () => ({ select: fields => {
    assert.equal(fields, "_id name");
    return { lean: async () => [{ _id: writerId, name: "Editorial Byline" }] };
  } }) };
  const publicNews = createPublicArticles({ Article: model, User, connectDB });
  assert.equal(await publicNews.bySlug("bad/slug"), null);
  assert.equal(state.connections, 0);
  for (const slug of ["draft", "pending-review", "approved", "changes-requested", "rejected", "missing"]) assert.equal(await publicNews.bySlug(slug), null);
  const page = await publicNews.list({ category: "Politics", limit: 1 });
  assert.deepEqual(page.articles.map(article => article.id), [latest._id]);
  assert.equal(page.hasMore, true);
  assert.equal((await publicNews.list({ category: "Politics", page: 2, limit: 1 })).articles[0].id, older._id);
  assert.deepEqual((await publicNews.list({ category: "Politics", excludeSlug: latest.slug })).articles.map(article => article.id), [older._id]);
  latest.content = "<h2>Published heading</h2><script>alert(1)</script>";
  const detail = await publicNews.bySlug(latest.slug);
  assert.equal(detail.authorName, "Editorial Byline");
  assert.equal(detail.content, "<h2>Published heading</h2>");
  for (const field of ["author", "adminFeedback", "reviewedBy", "createdAt", "_id", "email"]) assert.equal(detail[field], undefined);
  await assert.rejects(publicNews.list({ category: "unrelated" }), RangeError);
  await assert.rejects(publicNews.list({ page: -1 }), RangeError);
});

test("Article schema validates required fields, types, lengths, categories, status, URL and User reference", async () => {
  const valid = { ...content, slug: "example-article", author: writerId };
  await assert.doesNotReject(() => new Article(valid).validate());
  const empty = await new Article({}).validate().catch(error => error);
  for (const key of ["title", "slug", "summary", "content", "category", "author"]) assert.ok(empty.errors[key], key);
  for (const values of [{ title: "tiny" }, { title: "x".repeat(201) }, { summary: "short" }, { summary: "x".repeat(501) }, { content: "short" }, { content: "x".repeat(100001) }, { category: "Invalid" }, { status: "live" }, { author: "invalid" }, { slug: "UPPER SLUG" }, { featuredImage: "javascript:alert(1)" }, { imageAttribution: "x".repeat(501) }]) await assert.rejects(() => new Article({ ...valid, ...values }).validate(), { name: "ValidationError" });
  for (const status of ARTICLE_STATUSES) await assert.doesNotReject(() => new Article({ ...valid, status }).validate());
  assert.equal(Article.schema.path("author").options.ref, "User");
  assert.equal(Article.schema.path("author").options.immutable, true);
  assert.ok(Article.schema.path("createdAt")); assert.ok(Article.schema.path("updatedAt"));
  assert.ok(Article.schema.indexes().some(([keys, options]) => keys.slug === 1 && options.unique));
  for (const key of ["status", "author", "category"]) assert.ok(Article.schema.indexes().some(([keys]) => keys[key] === 1));
});

test("concurrent or retried creates use one article per journalist and idempotency key", async () => {
  const { api, rows } = fixture();
  const create = (token = tokenFor()) => {
    const input = request("POST", content, token);
    input.headers.set("Idempotency-Key", "11111111222243338444555555555555");
    return api.create(input);
  };
  const results = await Promise.all([create(), create()]);
  assert.deepEqual(results.map(result => result.status).sort(), [200, 201]);
  const [first, second] = await Promise.all(results.map(result => result.json()));
  assert.equal(first.article.id, second.article.id);
  assert.equal(rows.length, 1);
  const other = await create(tokenFor(otherId));
  assert.equal(other.status, 201);
  assert.notEqual((await other.json()).article.id, first.article.id);
});

test("article HTML is allowlisted on writes and legacy reads, with minimum visible content", async () => {
  const { api, rows, seed } = fixture();
  const html = '<h2 onclick="alert(1)">Reporting</h2><p><strong>A substantive paragraph for testing which is long enough for editorial validation.</strong><a href="https://example.test">Source</a><a href="java&#115;cript:alert(1)">Unsafe link</a></p><script>alert(1)</script><svg><a href="javascript:alert(1)">bad</a></svg><img src=x onerror=alert(1)>';
  const safe = '<h2>Reporting</h2><p><strong>A substantive paragraph for testing which is long enough for editorial validation.</strong><a href="https://example.test">Source</a><a>Unsafe link</a></p>';
  const created = await api.create(request("POST", { ...content, content: html }, tokenFor()));
  assert.equal(created.status, 201);
  assert.equal((await created.json()).article.content, safe);
  assert.equal(rows[0].content, safe);
  assert.equal((await api.create(request("POST", { ...content, content: `<p>${"&nbsp;".repeat(50)}</p>` }, tokenFor()))).status, 400);
  const legacy = seed("draft", writerId, { content: html });
  const response = await api.detail(request("GET", undefined, tokenFor()), context(legacy._id));
  assert.equal((await response.json()).article.content, safe);
  assert.equal((await api.update(request("PATCH", { content: html }, tokenFor()), context(legacy._id))).status, 200);
  assert.equal(legacy.content, safe);
});

test("editorial requests, resubmission, approval and publication enforce version and visibility", async () => {
  const { api, seed, state } = fixture();
  const row = seed("pending_review", writerId, { updatedAt: new Date(0), submittedAt: new Date(0) });
  const writer = tokenFor();
  const admin = tokenFor(adminId, "Admin");
  const run = (action, data = {}, token = admin) => api[action](
    request("POST", { expectedUpdatedAt: row.updatedAt.toISOString(), ...data }, token), context(articleId),
  );
  assert.equal((await run("publish")).status, 409);
  assert.equal((await run("approve", {}, writer)).status, 403);
  assert.equal((await api.approve(request("POST", {}), context(articleId))).status, 401);
  assert.equal((await run("approve", { expectedUpdatedAt: "invalid" })).status, 400);
  assert.equal((await run("approve", { reviewedBy: otherId })).status, 400);
  assert.equal((await api.update(request("PATCH", { reviewedBy: otherId }, admin), context(articleId))).status, 403);
  assert.equal((await run("requestChanges", { feedback: "!!!!!!!!!!!!" })).status, 400);
  assert.equal((await run("reject", { feedback: "too short" })).status, 400);
  assert.equal((await run("requestChanges", { feedback: "Add a named attribution to the second paragraph." })).status, 200);
  assert.equal(state.lastFilter.status, "pending_review");
  assert.equal(String(state.lastFilter.updatedAt), String(new Date(0)));
  assert.equal(row.reviewedBy, adminId);
  assert.ok(row.reviewedAt instanceof Date);
  const owner = await (await api.detail(request("GET", undefined, writer), context(articleId))).json();
  assert.equal(owner.article.adminFeedback, "Add a named attribution to the second paragraph.");
  assert.equal(owner.article.reviewedBy, undefined);
  assert.equal((await api.update(request("PATCH", { title: "Corrected article for review" }, writer), context(articleId))).status, 200);
  assert.equal((await api.submit(request("POST", undefined, writer), context(articleId))).status, 200);
  assert.equal((await api.detail(request(), context(articleId))).status, 404);
  assert.equal((await run("approve", { expectedUpdatedAt: new Date(0).toISOString() })).status, 409);
  const approved = await run("approve");
  assert.equal(approved.status, 200);
  assert.equal((await approved.json()).article.status, "approved");
  assert.equal((await run("approve")).status, 409);
  assert.equal((await api.detail(request(), context(articleId))).status, 404);
  assert.equal((await run("publish", { feedback: "Ignored" })).status, 400);
  assert.equal((await run("publish")).status, 200);
  assert.equal((await run("publish")).status, 409);
  const published = await (await api.detail(request(), context(articleId))).json();
  assert.equal(published.article.status, "published");
  assert.ok(published.article.publishedAt);
  assert.equal(published.article.adminFeedback, undefined);
  assert.equal(published.article.reviewedBy, undefined);
  assert.equal(published.article.reviewedAt, undefined);
});

test("approval reversal records the acting admin, preserves the article, and permits a fresh editorial decision", async () => {
  const { api, seed, state } = fixture();
  const approvedVersion = new Date(Date.now() + 1000);
  const row = seed("approved", writerId, { updatedAt: approvedVersion, reviewedBy: otherId, reviewedAt: new Date(0), submittedAt: new Date(0) });
  const before = structuredClone(row);
  const admin = tokenFor(adminId, "Admin");
  const run = (action, version, token = admin, extra = {}) =>
    api[action](request("POST", { expectedUpdatedAt: version.toISOString(), ...extra }, token), context(articleId));
  assert.equal((await run("revokeApproval", approvedVersion, tokenFor())).status, 403);
  assert.equal((await run("revokeApproval", new Date(0))).status, 409);
  assert.equal((await run("revokeApproval", approvedVersion, admin, { feedback: "Override feedback" })).status, 400);
  assert.equal(state.writes, 0);
  const response = await run("revokeApproval", approvedVersion);
  assert.equal(response.status, 200);
  const { article, message } = await response.json();
  assert.equal(message, "Article approval revoked successfully. The article has been returned to Pending Review.");
  assert.equal(article.status, "pending_review");
  assert.equal(article.reviewedBy, adminId);
  assert.equal(article.reviewedAt, article.updatedAt);
  const pendingVersion = new Date(article.updatedAt);
  assert.ok(pendingVersion > approvedVersion);
  for (const key of ["content", "author", "adminFeedback", "submittedAt", "publishedAt", "title", "slug"]) assert.deepEqual(row[key], before[key]);
  assert.equal((await api.detail(request(), context(articleId))).status, 404);
  assert.equal((await run("revokeApproval", pendingVersion)).status, 409);
  assert.equal((await run("approve", approvedVersion)).status, 409);
  assert.equal((await run("approve", pendingVersion)).status, 200);
  assert.ok(row.updatedAt > pendingVersion);
  assert.equal((await run("publish", approvedVersion)).status, 409);
  assert.equal((await run("publish", row.updatedAt)).status, 200);
  assert.equal((await run("revokeApproval", row.updatedAt)).status, 409);
});

test("approval reversal rejects unauthorized and ineligible requests and races atomically with publication", async () => {
  const admin = tokenFor(adminId, "Admin");
  const version = new Date(0);
  const body = { expectedUpdatedAt: version.toISOString() };
  const { api, seed } = fixture();
  assert.equal((await api.revokeApproval(request("POST", body), context(articleId))).status, 401);
  assert.equal((await api.revokeApproval(request("POST", body, tokenFor(adminId, "Admin", { expiresIn: -1 })), context(articleId))).status, 401);
  assert.equal((await api.revokeApproval(request("POST", {}, admin), context(articleId))).status, 400);
  assert.equal((await api.revokeApproval(request("POST", body, admin), context("bad-id"))).status, 400);
  assert.equal((await api.revokeApproval(request("POST", body, admin), context(articleId))).status, 404);
  const row = seed("draft", writerId, { updatedAt: version });
  for (const status of ARTICLE_STATUSES.filter(status => status !== "approved")) {
    row.status = status;
    assert.equal((await api.revokeApproval(request("POST", body, admin), context(articleId))).status, 409);
  }
  for (const second of ["publish", "revokeApproval"]) {
    const { api: concurrent, seed: create, state } = fixture();
    create("approved", writerId, { updatedAt: version });
    const responses = await Promise.all(["revokeApproval", second].map(action =>
      concurrent[action](request("POST", body, admin), context(articleId))));
    assert.deepEqual(responses.map(result => result.status).sort(), [200, 409]);
    assert.equal(state.writes, 1);
  }
});

test("concurrent editorial decisions produce one winner and rejection remains locked", async () => {
  const { api, seed } = fixture();
  const row = seed("pending_review", writerId, { updatedAt: new Date(0) });
  const admin = tokenFor(adminId, "Admin");
  const review = () => request("POST", { feedback: "The evidence does not support the central claim.", expectedUpdatedAt: new Date(0).toISOString() }, admin);
  const concurrent = await Promise.all([api.reject(review(), context(articleId)), api.approve(review(), context(articleId))]);
  assert.deepEqual(concurrent.map(result => result.status).sort(), [200, 409]);
  assert.ok(["rejected", "approved"].includes(row.status));
  seed("pending_review", writerId, { _id: otherId, updatedAt: new Date(0) });
  assert.equal((await api.reject(review(), context(otherId))).status, 200);
  const owner = await (await api.detail(request("GET", undefined, tokenFor()), context(otherId))).json();
  assert.equal(owner.article.status, "rejected");
  assert.equal(owner.article.adminFeedback, "The evidence does not support the central claim.");
  assert.equal((await api.update(request("PATCH", { title: "Editing rejected article" }, tokenFor()), context(otherId))).status, 409);
  assert.equal((await api.submit(request("POST", undefined, tokenFor()), context(otherId))).status, 409);
  assert.equal((await api.approve(review(), context("bad-id"))).status, 400);
  assert.equal((await api.approve(review(), context(adminId))).status, 404);
});

test("editorial listing supports exact title scope and chronological submissions", async () => {
  const { api, seed } = fixture();
  seed("draft", writerId, { title: "Title match without submission", summary: "Newest summary entry", createdAt: new Date(400) });
  seed("approved", writerId, { _id: otherId, title: "Earlier title match", submittedAt: new Date(200), createdAt: new Date(300) });
  seed("pending_review", writerId, { _id: adminId, title: "Newest submission", summary: "A title match in summary", submittedAt: new Date(300), createdAt: new Date(100) });
  const admin = tokenFor(adminId, "Admin");
  const list = query => api.list(request("GET", undefined, admin, query)).then(response => response.json());
  assert.deepEqual((await list("?sort=submitted")).articles.map(article => article.id), [adminId, otherId]);
  assert.deepEqual((await list("?q=title%20match&searchField=title")).articles.map(article => article.id), [articleId, otherId]);
});

test("only an approved active journalist creates a draft with a generated unique slug and server author", async () => {
  const { api, rows, state } = fixture();
  const response = await api.create(request("POST", content, tokenFor()));
  assert.equal(response.status, 201);
  const data = await response.json();
  assert.equal(data.article.status, "draft"); assert.equal(data.article.author, writerId);
  assert.match(data.article.slug, /^a-news-article-title-[a-f\d]{8}$/);
  assert.equal(data.article.publishedAt, null); assert.equal(data.article.submittedAt, null);
  assert.equal(state.init, 1); assert.equal(rows.length, 1);
  const second = await (await api.create(request("POST", content, tokenFor()))).json();
  assert.notEqual(second.article.slug, data.article.slug);
  assert.equal((await api.create(request("POST", content))).status, 401);
  assert.equal((await api.create(request("POST", content, tokenFor(adminId, "Admin")))).status, 403);
});

test("validation and strict allowlists block missing fields, operators, workflow changes and mass assignment", async () => {
  const { api, state } = fixture();
  for (const [body, status] of [[{}, 400], [[], 400], [null, 400], [{ ...content, title: { $ne: null } }, 400], [{ ...content, category: "News" }, 400], [{ ...content, status: "invalid" }, 400], [{ ...content, status: "published" }, 403], [{ ...content, author: otherId }, 403], [{ ...content, adminFeedback: "approved" }, 403], [{ ...content, publishedAt: new Date() }, 403], [{ ...content, $set: { status: "published" } }, 400], [{ ...content, slug: "Bad Slug" }, 400], [{ ...content, featuredImage: "//evil.test/pic.jpg" }, 400]]) {
    assert.equal((await api.create(request("POST", body, tokenFor()))).status, status, JSON.stringify(body));
  }
  assert.equal(state.writes, 0);
  const malformed = new Request("http://localhost/api/articles", { method: "POST", headers: { authorization: `Bearer ${tokenFor()}` }, body: "{" });
  assert.equal((await api.create(malformed)).status, 400);
});

test("explicit slug collisions on create/update return 409 and title edits preserve a stable slug", async () => {
  const { api, seed } = fixture(); seed();
  assert.equal((await api.create(request("POST", { ...content, slug: "example-news" }, tokenFor()))).status, 409);
  const made = await (await api.create(request("POST", { ...content, slug: "another-story" }, tokenFor()))).json();
  const id = made.article.id;
  assert.equal((await api.update(request("PATCH", { slug: "example-news" }, tokenFor()), context(id))).status, 409);
  const updated = await (await api.update(request("PATCH", { title: "A revised story title" }, tokenFor()), context(id))).json();
  assert.equal(updated.article.slug, "another-story");
});

test("public list/detail show only published articles and omit editorial feedback and list content", async () => {
  const { api, seed } = fixture();
  for (let index = 0; index < ARTICLE_STATUSES.length; index++) seed(ARTICLE_STATUSES[index], writerId, { _id: `${index + 5}`.repeat(24), slug: `story-${index}` });
  const response = await api.list(request());
  assert.equal(response.status, 200); assert.equal(response.headers.get("cache-control"), "no-store");
  const data = await response.json();
  assert.equal(data.articles.length, 1); assert.equal(data.articles[0].status, "published");
  assert.equal(data.articles[0].adminFeedback, undefined); assert.equal(data.articles[0].content, undefined);
  assert.equal((await api.detail(request(), context("5".repeat(24)))).status, 404);
  const detail = await (await api.detail(request(), context("9".repeat(24)))).json();
  assert.equal(detail.article.content, content.content); assert.equal(detail.article.adminFeedback, undefined);
  assert.equal((await api.list(request("GET", undefined, undefined, "?status=draft"))).status, 403);
});

test("journalists list only their own records; admins read all; other authors' private details are hidden", async () => {
  const { api, seed } = fixture(); seed("draft"); seed("changes_requested", otherId, { _id: "5".repeat(24) }); seed("published", otherId, { _id: "6".repeat(24) });
  const own = await (await api.list(request("GET", undefined, tokenFor()))).json();
  assert.equal(own.pagination.total, 1); assert.equal(own.articles[0].adminFeedback, "Private editorial feedback");
  const admin = await (await api.list(request("GET", undefined, tokenFor(adminId, "Admin")))).json();
  assert.equal(admin.pagination.total, 3);
  assert.equal((await api.detail(request("GET", undefined, tokenFor()), context("5".repeat(24)))).status, 404);
  const publicOther = await (await api.detail(request("GET", undefined, tokenFor()), context("6".repeat(24)))).json();
  assert.equal(publicOther.article.adminFeedback, undefined);
  assert.equal((await api.list(request("GET", undefined, tokenFor(), `?author=${otherId}`))).status, 403);
});

test("pagination/filtering are bounded, deterministic, validated and literal search resists operators", async () => {
  const { api, seed } = fixture();
  seed("published", writerId, { _id: "5".repeat(24), category: "Sports", title: "Results [final] match" });
  seed("published", writerId, { _id: "6".repeat(24), category: "Sports", title: "Other match report" });
  const data = await (await api.list(request("GET", undefined, undefined, "?category=Sports&page=2&limit=1"))).json();
  assert.deepEqual(data.pagination, { page: 2, limit: 1, total: 2, totalPages: 2 }); assert.equal(data.articles[0].id, "5".repeat(24));
  const search = await (await api.list(request("GET", undefined, undefined, "?q=%5Bfinal%5D"))).json();
  assert.equal(search.pagination.total, 1);
  for (const query of ["?page=0", "?page=-1", "?page=1.5", "?page=1e2", "?page=10001", "?limit=101", "?limit=0", "?page=1&page=2", "?category=Unknown", "?status=bad", "?author=bad", "?author[$ne]=x", "?q=", "?q=" + "x".repeat(101), "?extra=1"]) assert.equal((await api.list(request("GET", undefined, undefined, query))).status, 400, query);
});

test("owners update/delete only editable states; other authors are denied; admins manage content but not workflow", async () => {
  for (const status of ARTICLE_STATUSES) {
    const { api, seed, state } = fixture(); seed(status);
    const expected = ["draft", "changes_requested"].includes(status) ? 200 : 409;
    assert.equal((await api.update(request("PATCH", { title: "An edited article title" }, tokenFor()), context(articleId))).status, expected, status);
    assert.equal((await api.update(request("PATCH", { title: "Other journalist edit" }, tokenFor(otherId)), context(articleId))).status, 404);
    assert.equal((await api.remove(request("DELETE", undefined, tokenFor(otherId)), context(articleId))).status, 404);
    assert.equal((await api.update(request("PATCH", { status: "published" }, tokenFor(adminId, "Admin")), context(articleId))).status, 403);
    assert.equal((await api.update(request("PATCH", { title: "Admin editorial correction" }, tokenFor(adminId, "Admin")), context(articleId))).status, 200);
    assert.equal((await api.remove(request("DELETE", undefined, tokenFor()), context(articleId))).status, expected);
    if (expected !== 200) assert.equal((await api.remove(request("DELETE", undefined, tokenFor(adminId, "Admin")), context(articleId))).status, 200);
    assert.ok(state.writes >= 1);
  }
});

test("patch validation blocks clearing required content, protected fields and empty updates", async () => {
  const { api, seed, state } = fixture(); seed();
  for (const body of [{}, { title: "" }, { summary: null }, { content: "short" }, { category: "Other" }, { submittedAt: new Date() }, { updatedAt: new Date() }, { author: otherId }, { adminFeedback: "overridden" }, { __v: 4 }]) assert.ok([400, 403].includes((await api.update(request("PATCH", body, tokenFor()), context(articleId))).status));
  assert.equal(state.writes, 0);
});

test("submit/resubmit transitions editable states to pending_review and records timestamp without publishing", async () => {
  for (const status of ["draft", "changes_requested"]) {
    const { api, seed, rows, state } = fixture(); seed(status);
    const response = await api.submit(request("POST", undefined, tokenFor()), context(articleId));
    assert.equal(response.status, 200);
    const { article } = await response.json();
    assert.equal(article.status, "pending_review"); assert.ok(article.submittedAt); assert.equal(article.publishedAt, null);
    assert.equal(article.adminFeedback, "Private editorial feedback");
    assert.equal(state.lastFilter.status, status); assert.equal(String(state.lastFilter.author), writerId); assert.ok(state.lastFilter.updatedAt);
    assert.equal((await api.submit(request("POST", undefined, tokenFor()), context(articleId))).status, 409);
    assert.equal((await api.update(request("PATCH", { title: "Cannot edit submitted article" }, tokenFor()), context(articleId))).status, 409);
    assert.equal(rows[0].status, "pending_review");
  }
});

test("submit rejects other authors, admins, noneditable states, body fields and incomplete stored content", async () => {
  const { api, seed, state, rows } = fixture(); seed();
  assert.equal((await api.submit(request("POST", undefined, tokenFor(otherId)), context(articleId))).status, 404);
  assert.equal((await api.submit(request("POST", undefined, tokenFor(adminId, "Admin")), context(articleId))).status, 403);
  assert.equal((await api.submit(request("POST", { status: "published" }, tokenFor()), context(articleId))).status, 400);
  rows[0].content = "short";
  assert.equal((await api.submit(request("POST", undefined, tokenFor()), context(articleId))).status, 400);
  assert.equal(state.writes, 0);
  for (const status of ["pending_review", "approved", "published", "rejected"]) {
    rows[0].status = status;
    assert.equal((await api.submit(request("POST", undefined, tokenFor()), context(articleId))).status, 409);
  }
});

test("all endpoints enforce invalid IDs, missing IDs, authentication and stale account permissions", async () => {
  const { api, seed, users, state } = fixture(); seed();
  for (const [handler, method, body] of [["detail", "GET", undefined], ["update", "PATCH", { title: "New article title" }], ["remove", "DELETE", undefined], ["submit", "POST", undefined]]) {
    for (const id of ["invalid", "123456789012", "z".repeat(24)]) assert.equal((await api[handler](request(method, body, tokenFor()), context(id))).status, 400);
    assert.equal((await api[handler](request(method, body, tokenFor()), context("a".repeat(24)))).status, 404);
    if (handler !== "detail") assert.equal((await api[handler](request(method, body), context(articleId))).status, 401);
  }
  for (const token of ["invalid", tokenFor(writerId, "Journalist", { expiresIn: -1 }), tokenFor(writerId, "Admin")]) {
    assert.equal((await api.create(request("POST", content, token))).status, 401);
    assert.equal((await api.list(request("GET", undefined, token))).status, 401);
    assert.equal((await api.detail(request("GET", undefined, token), context(articleId))).status, 401);
  }
  users[0].isActive = false;
  assert.equal((await api.create(request("POST", content, tokenFor()))).status, 401);
  users[0].isActive = true; users[0].isApproved = false;
  assert.equal((await api.create(request("POST", content, tokenFor()))).status, 403);
  assert.equal(state.writes, 0);
});

test("concurrent submission prevents late edits/deletion; concurrent edits prevent stale submission", async () => {
  for (const operation of ["update", "remove", "submit"]) {
    const { api, seed, state, rows } = fixture(); seed();
    state.beforeWrite = () => {
      if (operation === "submit") rows[0].updatedAt = new Date(rows[0].updatedAt.getTime() + 1000);
      else rows[0].status = "pending_review";
    };
    const response = await api[operation](request(operation === "remove" ? "DELETE" : operation === "update" ? "PATCH" : "POST", operation === "update" ? { title: "Late draft edit attempt" } : undefined, tokenFor()), context(articleId));
    assert.equal(response.status, 409); assert.equal(state.writes, 0);
  }
});

test("errors are consistent, no-store and sanitized without database details", async () => {
  const { api, seed, state } = fixture(); seed();
  state.error = new Error("secret MongoDB URI");
  const response = await api.detail(request("GET", undefined, tokenFor()), context(articleId));
  assert.equal(response.status, 500); assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), { message: "Could not complete the article request" });
  state.error = Object.assign(new Error("private validation detail"), { name: "ValidationError", errors: { title: new Error("private title detail") } });
  const invalid = await api.create(request("POST", content, tokenFor()));
  assert.equal(invalid.status, 400);
  assert.deepEqual(await invalid.json(), { message: "Check the article title." });
  assert.equal(mongoose.connection.readyState, 0, "Tests must remain disconnected from MongoDB");
});

test("editorial validation identifies feedback errors and treats a stale schema as a server error", async () => {
  const { api, seed, state } = fixture();
  const article = seed("pending_review");
  const review = () => request("POST", {
    expectedUpdatedAt: article.updatedAt.toISOString(),
    feedback: "Please verify the attribution for the quoted sources.",
  }, tokenFor(adminId, "Admin"));
  state.error = Object.assign(new Error("private database validation detail"), {
    name: "ValidationError", errors: { adminFeedback: new Error("private feedback value") },
  });
  const invalid = await api.requestChanges(review(), context(articleId));
  assert.equal(invalid.status, 400);
  assert.deepEqual(await invalid.json(), { message: "Editorial feedback must be text and cannot exceed 2000 characters." });
  state.error = new mongoose.Error.StrictModeError("reviewedAt");
  const stale = await api.requestChanges(review(), context(articleId));
  assert.equal(stale.status, 500);
  assert.deepEqual(await stale.json(), { message: "The server could not process the article update. Please try again or contact an administrator." });
});
