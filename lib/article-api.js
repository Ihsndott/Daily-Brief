import { createHash, randomUUID } from "node:crypto";
import { ApiError } from "./api.js";
import { boundedJson, RequestBodyError } from "./bounded-json.js";
import { EDITABLE_STATUSES, validateArticleBody, parseArticleQuery, validObjectId } from "./article-validation.js";
import { sanitizeArticleContent } from "./article-content.js";
import { EDITORIAL_FEEDBACK } from "./article-fields.js";
import { createPublicArticles, publishedFilter } from "./public-articles.js";

const json = (body, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const fields = "title slug summary content category featuredImage imageAttribution author status adminFeedback reviewedBy reviewedAt createdAt updatedAt submittedAt publishedAt";
const generatedSlug = title => `${title.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 200).replace(/-$/, "") || "article"}-${randomUUID().slice(0, 8)}`;
const fieldMessages = new Map([
  ["_id", "Provide a valid article ID."],
  ["updatedAt", "Reload the article to get its current version."],
  ["title", "Check the article title."],
  ["slug", "Use a valid article slug."],
  ["summary", "Check the article summary."],
  ["content", "Check the article content and length."],
  ["category", "Choose a valid article category."],
  ["featuredImage", "Use a valid featured image URL or local path."],
  ["imageAttribution", "Check the image attribution."],
  ["adminFeedback", `Editorial feedback must be text and cannot exceed ${EDITORIAL_FEEDBACK.max} characters.`],
]);

function serialize(article, user, { list = false } = {}) {
  const value = article.toObject ? article.toObject() : article;
  const result = { id: String(value._id) };
  for (const key of fields.split(" ")) {
    if (key === "content" && list) continue;
    if ((key === "reviewedBy" || key === "reviewedAt") && user?.role !== "Admin") continue;
    if (key === "adminFeedback" && (!user || !(user.role === "Admin" || String(value.author) === String(user._id)))) continue;
    if (value[key] === undefined) continue;
    if (key === "content") result.content = sanitizeArticleContent(value.content);
    else result[key] = ["author", "reviewedBy"].includes(key) && value[key] != null ? String(value[key]) : value[key];
  }
  return result;
}

export function createArticleApi({ Article, connectDB, authenticateToken, removeAnalysis, publicArticles = createPublicArticles({ Article, connectDB }) }) {
  async function identity(request, required = false) {
    const header = request.headers.get("authorization");
    if (header === null && !required) return null;
    if (!header?.startsWith("Bearer ") || !header.slice(7)) throw new ApiError(401, "Access denied. Please log in.");
    return authenticateToken(header.slice(7));
  }
  const body = request => boundedJson(request, 640 * 1024);
  async function idFrom(context) {
    const { id } = await context.params;
    if (!validObjectId(id)) throw new ApiError(400, "Invalid article ID");
    return id.toLowerCase();
  }
  const endpoint = handler => async (request, context) => {
    try { return await handler(request, context); }
    catch (error) {
      if (error instanceof ApiError || error instanceof RequestBodyError) return json({ message: error.message }, error.status);
      if (error.code === 11000) return json({ message: "An article with this slug already exists" }, 409);
      if (error.name === "ValidationError" || error.name === "CastError") {
        const paths = error.name === "ValidationError" ? Object.keys(error.errors ?? {}) : [error.path];
        const messages = paths.map(path => fieldMessages.get(path));
        if (messages.length && messages.every(Boolean)) return json({ message: messages.join(" ") }, 400);
      }
      if (["ValidationError", "CastError", "StrictModeError"].includes(error.name)) {
        console.error("Article request failed model validation on a server-managed field.");
        return json({ message: "The server could not process the article update. Please try again or contact an administrator." }, 500);
      }
      return json({ message: "Could not complete the article request" }, 500);
    }
  };
  const readable = (id, user) => user.role === "Admin" ? { _id: id } : { _id: id, $or: [{ author: user._id }, publishedFilter()] };

  async function mutationFilter(id, user, { submit = false } = {}) {
    const current = await Article.findOne({ _id: id }).select("author status").lean();
    if (!current || (user.role !== "Admin" && String(current.author) !== String(user._id))) throw new ApiError(404, "Article not found");
    if (submit || user.role === "Journalist") {
      if (!EDITABLE_STATUSES.includes(current.status)) throw new ApiError(409, "Only drafts and articles returned for changes can be edited or submitted");
    }
    // Include observed status/ownership in the write predicate: a concurrent
    // submission/review must never turn an authorized edit into a review bypass.
    return { _id: id, author: current.author, status: current.status };
  }

  const create = endpoint(async request => {
    const user = await identity(request, true);
    if (user.role !== "Journalist") throw new ApiError(403, "Only journalists can create articles");
    const key = request.headers.get("idempotency-key");
    if (key !== null && !/^[a-f0-9]{32}$/i.test(key)) throw new ApiError(400, "Invalid article creation key");
    const values = validateArticleBody(await body(request));
    await connectDB();
    // Wait for the declared unique index before accepting a first write.
    await Article.init();
    // Scope the stable ID to the authenticated author. The built-in unique ID
    // index prevents a retry after a lost response from creating a second draft.
    const id = key && createHash("sha256").update(`${user._id}:${key.toLowerCase()}`).digest("hex").slice(0, 24);
    const draft = { ...values, slug: values.slug || generatedSlug(values.title), author: user._id, status: "draft" };
    if (id) draft._id = id;
    try {
      const article = await Article.create(draft);
      return json({ message: "Article created", article: serialize(article, user) }, 201);
    } catch (error) {
      if (error.code !== 11000 || !id) throw error;
      const existing = await Article.findOne({ _id: id, author: user._id }).select(fields).lean();
      if (!existing) throw error;
      return json({ message: "Article already created", article: serialize(existing, user), replayed: true });
    }
  });

  const list = endpoint(async request => {
    const user = await identity(request);
    const { page, limit, filter, sort } = parseArticleQuery(request.url);
    if (!user) {
      if (filter.status && filter.status !== "published") throw new ApiError(403, "Only published articles are public");
      const { articles, total } = await publicArticles.list({ filter, page, limit, includeTotal: true });
      return json({ articles, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
    } else if (user.role === "Journalist") {
      if (filter.author && filter.author !== String(user._id)) throw new ApiError(403, "Journalists can list only their own articles");
      filter.author = user._id;
    }
    await connectDB();
    const sortField = sort === "submitted" ? "submittedAt" : sort === "updated" ? "updatedAt" : "createdAt";
    if (sort === "submitted") filter.submittedAt = { $ne: null };
    const [articles, total] = await Promise.all([
      Article.find(filter).select(fields.replace("content ", "")).sort({ [sortField]: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      Article.countDocuments(filter),
    ]);
    return json({ articles: articles.map(article => serialize(article, user, { list: true })), pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
  });

  const detail = endpoint(async (request, context) => {
    const user = await identity(request);
    const id = await idFrom(context);
    if (!user) {
      const article = await publicArticles.byId(id);
      if (!article) throw new ApiError(404, "Article not found");
      return json({ article });
    }
    await connectDB();
    const article = await Article.findOne(readable(id, user)).select(fields).lean();
    if (!article) throw new ApiError(404, "Article not found");
    if (user.role !== "Admin" && String(article.author) !== String(user._id)) return json({ article: await publicArticles.publicDetail(article) });
    return json({ article: serialize(article, user) });
  });

  const update = endpoint(async (request, context) => {
    const user = await identity(request, true);
    const id = await idFrom(context);
    const values = validateArticleBody(await body(request), { partial: true });
    await connectDB();
    const filter = await mutationFilter(id, user);
    const article = await Article.findOneAndUpdate(filter, { $set: values }, { new: true, runValidators: true }).select(fields).lean();
    if (!article) throw new ApiError(409, "Article changed during this request. Reload and try again.");
    return json({ message: "Article updated", article: serialize(article, user) });
  });

  const remove = endpoint(async (request, context) => {
    const user = await identity(request, true);
    const id = await idFrom(context);
    await connectDB();
    const filter = await mutationFilter(id, user);
    const article = await Article.findOneAndDelete(filter).select("_id").lean();
    if (!article) throw new ApiError(409, "Article changed during this request. Reload and try again.");
    try { await removeAnalysis?.(id); }
    catch { console.warn("NewsSense cleanup failed after article deletion."); }
    return json({ message: "Article deleted", id });
  });

  const submit = endpoint(async (request, context) => {
    const user = await identity(request, true);
    if (user.role !== "Journalist") throw new ApiError(403, "Only journalists can submit their own articles");
    const id = await idFrom(context);
    // Submission has no writable payload. Reject even valid protected fields.
    if ((await request.text()).trim()) throw new ApiError(400, "Submission does not accept a request body");
    await connectDB();
    const filter = await mutationFilter(id, user, { submit: true });
    const current = await Article.findOne(filter).select(fields).lean();
    if (!current) throw new ApiError(409, "Article changed during this request. Reload and try again.");
    const { title, slug, summary, content, category, featuredImage, imageAttribution } = current;
    validateArticleBody({ title, slug, summary, content, category, featuredImage, imageAttribution });
    const article = await Article.findOneAndUpdate({ ...filter, updatedAt: current.updatedAt }, { $set: { status: "pending_review", submittedAt: new Date() } }, { new: true, runValidators: true }).select(fields).lean();
    if (!article) throw new ApiError(409, "Article changed during this request. Reload and try again.");
    return json({ message: "Article submitted for review", article: serialize(article, user) });
  });

  const editorialAction = ({ from, to, message, needsFeedback = false, acceptsFeedback = true }) => endpoint(async (request, context) => {
    const user = await identity(request, true);
    if (user.role !== "Admin") throw new ApiError(403, "Admin access required");
    const id = await idFrom(context);
    const input = await body(request);
    const publishing = to === "published";
    const allowed = acceptsFeedback ? ["expectedUpdatedAt", "feedback"] : ["expectedUpdatedAt"];
    if (!input || typeof input !== "object" || Array.isArray(input) || Object.keys(input).some(key => !allowed.includes(key))) {
      throw new ApiError(400, "Invalid editorial action fields");
    }
    const timestamp = input.expectedUpdatedAt;
    const expectedUpdatedAt = new Date(typeof timestamp === "string" ? timestamp : NaN);
    if (!Number.isFinite(expectedUpdatedAt.getTime()) || expectedUpdatedAt.toISOString() !== timestamp) {
      throw new ApiError(400, "Supply the article's current updatedAt as expectedUpdatedAt");
    }
    if ("feedback" in input && typeof input.feedback !== "string") throw new ApiError(400, "Feedback must be text");
    const feedback = input.feedback?.trim() || "";
    const { min, max } = EDITORIAL_FEEDBACK;
    if (feedback.length > max) throw new ApiError(400, `Feedback cannot exceed ${max} characters`);
    if (needsFeedback && (feedback.replace(/\s+/g, " ").length < min || !/[\p{L}\p{N}]/u.test(feedback))) {
      throw new ApiError(400, `Provide feedback with at least ${min} characters explaining this decision`);
    }
    await connectDB();
    // A round trip through pending review must never reuse an older version.
    const time = new Date(Math.max(Date.now(), expectedUpdatedAt.getTime() + 1));
    const values = publishing
      ? { status: to, publishedAt: time, updatedAt: time }
      : { status: to, reviewedBy: user._id, reviewedAt: time, updatedAt: time, ...(feedback && { adminFeedback: feedback }) };
    // The reviewed version and source status must still match, including after a resubmission.
    const article = await Article.findOneAndUpdate(
      { _id: id, status: from, updatedAt: expectedUpdatedAt },
      { $set: values },
      { new: true, runValidators: true, timestamps: false },
    ).select(fields).lean();
    if (!article) {
      if (!(await Article.findOne({ _id: id }).select("_id").lean())) throw new ApiError(404, "Article not found");
      throw new ApiError(409, "The article changed or is no longer eligible for this action. Reload the article and try again.");
    }
    return json({ message, article: serialize(article, user) });
  });

  const approve = editorialAction({ from: "pending_review", to: "approved", message: "Article approved" });
  const requestChanges = editorialAction({ from: "pending_review", to: "changes_requested", message: "Changes requested", needsFeedback: true });
  const reject = editorialAction({ from: "pending_review", to: "rejected", message: "Article rejected", needsFeedback: true });
  const publish = editorialAction({ from: "approved", to: "published", message: "Article published", acceptsFeedback: false });
  const revokeApproval = editorialAction({
    from: "approved", to: "pending_review", acceptsFeedback: false,
    message: "Article approval revoked successfully. The article has been returned to Pending Review.",
  });

  return { create, list, detail, update, remove, submit, approve, requestChanges, reject, publish, revokeApproval };
}
