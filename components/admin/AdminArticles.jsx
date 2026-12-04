"use client";

import { useEffect, useRef, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faFileLines, faClock, faRotateLeft, faCircleCheck, faNewspaper, faPen, faXmark } from "@fortawesome/free-solid-svg-icons";
import { ARTICLE_CATEGORIES, ARTICLE_STATUSES, EDITORIAL_FEEDBACK, validImage } from "@/lib/article-fields";
import { articleButton, articleDate, articleField, articlePanel, articleStatusLabels, primaryArticleButton } from "@/components/journalist/article-ui";

const metrics = [
  ["Total Articles", "", faFileLines, "bg-blue-50 text-blue-700"],
  ["Draft Articles", "draft", faPen, "bg-blue-50 text-blue-700"],
  ["Pending Review", "pending_review", faClock, "bg-amber-50 text-amber-700"],
  ["Changes Requested", "changes_requested", faRotateLeft, "bg-red-50 text-red-700"],
  ["Approved Articles", "approved", faCircleCheck, "bg-emerald-50 text-emerald-700"],
  ["Published Articles", "published", faNewspaper, "bg-emerald-50 text-emerald-700"],
  ["Rejected Articles", "rejected", faXmark, "bg-red-50 text-red-700"],
];
const statusColors = Object.fromEntries(metrics.slice(1).map(([, status, , color]) => [status, color]));
const date = value => value ? articleDate.format(new Date(value)) : "—";
const authorName = (article, journalists) => journalists.find(user => user.id === article.author)?.name || "Unavailable journalist";

function Status({ value }) {
  return <span className={`inline-block rounded-full px-2.5 py-1 text-xs font-semibold ${statusColors[value]}`}>{articleStatusLabels[value]}</span>;
}

function ArticleRows({ articles, journalists, onOpen }) {
  return (
    <div role="region" aria-label="Article results" tabIndex={0} className="overflow-x-auto">
      <table className="w-full min-w-[760px] text-left text-xs">
        <thead className="bg-[#F8FAFD] text-[11px] uppercase tracking-wide text-[#536782]">
          <tr>{["Article title", "Journalist", "Category", "Submitted", "Last updated", "Status", "Actions"].map(label =>
            <th key={label} scope="col" className="px-4 py-3">{label}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-[#E8EEF5]">
          {articles.map(article => (
            <tr key={article.id} className="hover:bg-[#F8FAFD]">
              <th scope="row" className="max-w-64 px-4 py-4 text-left [overflow-wrap:anywhere]">{article.title}</th>
              <td className="px-4 py-4">{authorName(article, journalists)}</td>
              <td className="px-4 py-4">{article.category}</td>
              <td className="px-4 py-4">{date(article.submittedAt)}</td>
              <td className="px-4 py-4">{date(article.updatedAt)}</td>
              <td className="px-4 py-4"><Status value={article.status} /></td>
              <td className="px-4 py-4">
                <button type="button" onClick={() => onOpen(article.id)} aria-label={`${article.status === "pending_review" ? "Review" : "View"} ${article.title}`}
                  className="font-semibold text-[#174A8B] hover:underline">{article.status === "pending_review" ? "Review" : "View"}</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function LoadError({ message, reload }) {
  return <div role="alert" className="m-4 rounded-lg bg-red-50 p-3 text-sm text-[#8F0628]">
    {message} <button type="button" className="ml-2 font-semibold underline" onClick={reload}>Reload</button>
  </div>;
}

export function AdminArticleOverview({ request, journalists, onOpen, onList, revision }) {
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    Promise.all([
      ...metrics.map(([, status]) => request(`/api/articles?limit=1${status ? `&status=${status}` : ""}`, options)),
      request("/api/articles?limit=6&sort=submitted", options),
      request("/api/articles?limit=6&sort=updated", options),
    ]).then(data => {
      if (!controller.signal.aborted) setResult({ counts: data.slice(0, metrics.length), recent: data.at(-2).articles, activity: data.at(-1).articles });
    }).catch(failure => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  }, [request, retry, revision]);

  return <>
    {error && <LoadError message={error} reload={() => { setError(""); setResult(null); setRetry(value => value + 1); }} />}
    {!result && !error && <p role="status" className="mb-5 text-sm">Loading editorial overview…</p>}
    <section aria-label="Article statistics" className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {metrics.map(([label, , icon, color], index) => (
        <div key={label} className={`${articlePanel} flex items-start justify-between p-5`}>
          <div><h2 className="text-sm font-medium text-[#536782]">{label}</h2>
            <p className="mt-3 text-3xl font-bold tracking-tight">{result?.counts[index].pagination.total ?? "—"}</p></div>
          <span className={`flex h-11 w-11 items-center justify-center rounded-lg ${color}`}><FontAwesomeIcon icon={icon} /></span>
        </div>
      ))}
    </section>
    <div className="grid items-start gap-6 2xl:grid-cols-[minmax(0,1.8fr)_minmax(280px,0.85fr)]">
      <section className={articlePanel}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E0E8F2] p-5">
          <h2 className="text-lg font-bold" style={{ fontFamily: "Georgia, serif" }}>Recent Submissions</h2>
          <button className={articleButton} onClick={onList}>View all articles</button>
        </div>
        {result && (result.recent.length ? <ArticleRows articles={result.recent} journalists={journalists} onOpen={onOpen} />
          : <p className="p-5 text-sm text-[#536782]">No articles have been submitted yet.</p>)}
      </section>
      <section className={`${articlePanel} p-5`}>
        <h2 className="font-bold" style={{ fontFamily: "Georgia, serif" }}>Recent Activity</h2>
        {result && (result.activity.length ? <ul className="mt-3 divide-y divide-[#E8EEF5]">
          {result.activity.map(article => <li key={article.id} className="py-3 text-xs">
            <button onClick={() => onOpen(article.id)} className="text-left font-semibold hover:underline [overflow-wrap:anywhere]">{article.title}</button>
            <div className="mt-1 flex flex-wrap items-center gap-2"><Status value={article.status} /><span className="text-[#536782]">Updated {date(article.updatedAt)}</span></div>
          </li>)}
        </ul> : <p className="mt-3 text-sm text-[#536782]">No article activity yet.</p>)}
      </section>
    </div>
  </>;
}

export function AdminArticleList({ request, journalists, onOpen, initialStatus, initialSearch, revision }) {
  const [search, setSearch] = useState(initialSearch);
  const [filters, setFilters] = useState({ q: initialSearch, category: "", status: initialStatus, author: "", page: 1 });
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ page: filters.page, limit: 10, sort: "updated" });
    for (const key of ["q", "category", "status", "author"]) if (filters[key]) params.set(key, filters[key]);
    if (filters.q) params.set("searchField", "title");
    request(`/api/articles?${params}`, { signal: controller.signal }).then(data => {
      if (controller.signal.aborted) return;
      const last = Math.max(1, data.pagination.totalPages);
      if (filters.page > last) setFilters(current => ({ ...current, page: last }));
      else { setResult(data); setError(""); }
    }).catch(failure => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  }, [filters, retry, request, revision]);

  function changeFilters(values) {
    setResult(null);
    setError("");
    setFilters(current => ({ ...current, page: 1, ...values }));
  }

  return <section className={articlePanel} aria-label="Article management">
    <form className="flex flex-wrap items-end gap-3 border-b border-[#E0E8F2] p-5" onSubmit={event => {
      event.preventDefault();
      changeFilters({ q: search.trim() });
    }}>
      <label className="min-w-40 flex-1 text-sm font-semibold">Search by title
        <input className={articleField} type="search" maxLength={100} value={search} onChange={event => setSearch(event.target.value)} />
      </label>
      <button className={articleButton}>Search</button>
      <label className="text-sm font-semibold">Category
        <select className={articleField} value={filters.category} onChange={event => changeFilters({ category: event.target.value })}>
          <option value="">All categories</option>
          {ARTICLE_CATEGORIES.map(category => <option key={category}>{category}</option>)}
        </select>
      </label>
      <label className="text-sm font-semibold">Status
        <select className={articleField} value={filters.status} onChange={event => changeFilters({ status: event.target.value })}>
          <option value="">All statuses</option>
          {ARTICLE_STATUSES.map(status => <option key={status} value={status}>{articleStatusLabels[status]}</option>)}
        </select>
      </label>
      <label className="min-w-0 max-w-full text-sm font-semibold">Journalist
        <select className={articleField} value={filters.author} onChange={event => changeFilters({ author: event.target.value })}>
          <option value="">All journalists</option>
          {journalists.map(user => <option key={user.id} value={user.id}>{user.name}</option>)}
        </select>
      </label>
    </form>
    {error && <LoadError message={error} reload={() => { setResult(null); setError(""); setRetry(value => value + 1); }} />}
    {!result && !error && <p role="status" className="p-5 text-sm">Loading articles…</p>}
    {result && (result.articles.length ? <ArticleRows articles={result.articles} journalists={journalists} onOpen={onOpen} />
      : <p className="p-5 text-sm text-[#536782]">No articles match these filters.</p>)}
    {result?.pagination.total > 0 && <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E0E8F2] p-4 text-sm">
      <p>Page {result.pagination.page} of {result.pagination.totalPages} · {result.pagination.total} articles</p>
      <div className="flex gap-2">
        <button className={articleButton} disabled={filters.page <= 1} onClick={() => changeFilters({ page: filters.page - 1 })}>Previous</button>
        <button className={articleButton} disabled={filters.page >= result.pagination.totalPages} onClick={() => changeFilters({ page: filters.page + 1 })}>Next</button>
      </div>
    </div>}
  </section>;
}

export function AdminArticleReview({ id, request, journalists, onBack, onChanged }) {
  const [article, setArticle] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false);
  const [stale, setStale] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const lock = useRef(false);
  useEffect(() => {
    const controller = new AbortController();
    request(`/api/articles/${id}`, { signal: controller.signal }).then(data => {
      if (!controller.signal.aborted) setArticle(data.article);
    }).catch(error => { if (!controller.signal.aborted) setLoadError(error.message); });
    return () => controller.abort();
  }, [id, request, retry]);

  function reload() {
    setArticle(null);
    setLoadError("");
    setActionError("");
    setStale(false);
    setImageFailed(false);
    setRetry(value => value + 1);
  }

  async function act(action) {
    if (lock.current || stale) return;
    const message = feedback.trim();
    if (["request-changes", "reject"].includes(action) &&
        (message.replace(/\s+/g, " ").length < EDITORIAL_FEEDBACK.min || !/[\p{L}\p{N}]/u.test(message))) {
      setActionError(`Enter at least ${EDITORIAL_FEEDBACK.min} characters explaining the decision.`);
      return;
    }
    if (action === "publish" && !window.confirm(`Publish “${article.title}”? It will become available through the public article API.`)) return;
    lock.current = true;
    setBusy(true);
    setActionError("");
    try {
      const result = await request(`/api/articles/${id}/${action}`, {
        method: "POST",
        body: { expectedUpdatedAt: article.updatedAt, ...(action !== "publish" && { feedback: message }) },
      });
      setArticle(result.article);
      setFeedback("");
      onChanged(result.message);
    } catch (error) {
      setActionError(error.message);
      if (error.status === 409 || error.status === 404) setStale(true);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  const author = journalists.find(user => user.id === article?.author);
  return <section className={`${articlePanel} space-y-5 p-4 sm:p-6`} aria-label="Article review">
    <button type="button" className={articleButton} disabled={busy} onClick={onBack}>Back to articles</button>
    {loadError && <LoadError message={loadError} reload={reload} />}
    {!article && !loadError && <p role="status">Loading article…</p>}
    {article && <>
      <div>
        <Status value={article.status} />
        <h2 className="mt-3 text-2xl font-bold [overflow-wrap:anywhere]" style={{ fontFamily: "Georgia, serif" }}>{article.title}</h2>
        <p className="mt-2 text-[#536782] [overflow-wrap:anywhere]">{article.summary}</p>
      </div>
      <dl className="grid gap-3 rounded-lg bg-[#F4F8FC] p-4 text-sm sm:grid-cols-2">
        <div><dt className="font-semibold">Journalist</dt><dd className="[overflow-wrap:anywhere]">{authorName(article, journalists)}{author?.email && <span className="block text-[#536782]">{author.email}</span>}</dd></div>
        <div><dt className="font-semibold">Category</dt><dd>{article.category}</dd></div>
        <div><dt className="font-semibold">Submitted</dt><dd>{date(article.submittedAt)}</dd></div>
        <div><dt className="font-semibold">Last updated</dt><dd>{date(article.updatedAt)}</dd></div>
        {article.reviewedAt && <div><dt className="font-semibold">Reviewed</dt><dd>{date(article.reviewedAt)}</dd></div>}
        {article.publishedAt && <div><dt className="font-semibold">Published</dt><dd>{date(article.publishedAt)}</dd></div>}
      </dl>
      {article.featuredImage && validImage(article.featuredImage) && <figure>
        {imageFailed ? <p className="text-sm text-[#536782]">The featured image could not be loaded.</p> :
          <img src={article.featuredImage} alt="Article featured image" referrerPolicy="no-referrer" onError={() => setImageFailed(true)} className="max-h-96 max-w-full rounded-lg object-contain" />}
        {article.imageAttribution && <figcaption className="mt-2 text-xs text-[#536782] [overflow-wrap:anywhere]">{article.imageAttribution}</figcaption>}
      </figure>}
      <section aria-label="Article content">
        {/* Detail responses sanitize this HTML server-side, including legacy content. */}
        <div className="whitespace-pre-line text-sm leading-7 [overflow-wrap:anywhere] [&_a]:text-[#174A8B] [&_a]:underline [&_h1]:mt-4 [&_h1]:text-2xl [&_h1]:font-bold [&_h2]:mt-4 [&_h2]:text-xl [&_h2]:font-bold [&_h3]:mt-3 [&_h3]:text-lg [&_h3]:font-bold [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:mb-3 [&_ul]:list-disc [&_ul]:pl-6"
          dangerouslySetInnerHTML={{ __html: article.content }} />
      </section>
      {article.adminFeedback && <aside className="rounded-lg border border-amber-200 bg-amber-50 p-4">
        <h3 className="text-sm font-semibold">Previous editorial feedback</h3>
        <p className="mt-1 whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{article.adminFeedback}</p>
      </aside>}
      {actionError && <div role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-[#8F0628]">{actionError}
        {stale && <button className="ml-2 font-semibold underline" onClick={reload}>Reload article</button>}
      </div>}
      {article.status === "pending_review" && <fieldset disabled={busy || stale} className="space-y-3 border-t border-[#E0E8F2] pt-4">
        <label className="block text-sm font-semibold">Editorial feedback
          <textarea className={articleField} rows={4} maxLength={EDITORIAL_FEEDBACK.max} value={feedback} onChange={event => setFeedback(event.target.value)} />
        </label>
        <p className="text-xs text-[#536782]">Feedback is required for changes and rejection, and optional for approval.</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={primaryArticleButton} onClick={() => void act("approve")}>Approve</button>
          <button type="button" className={articleButton} onClick={() => void act("request-changes")}>Request Changes</button>
          <button type="button" className={articleButton} onClick={() => void act("reject")}>Reject</button>
        </div>
      </fieldset>}
      {article.status === "approved" && <button type="button" className={primaryArticleButton} disabled={busy || stale} onClick={() => void act("publish")}>Publish</button>}
    </>}
  </section>;
}
