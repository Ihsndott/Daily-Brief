"use client";

import { useEffect, useState, useRef } from "react";
import { ARTICLE_CATEGORIES, ARTICLE_STATUSES, EDITABLE_STATUSES } from "@/lib/article-fields";
import { articleDate, articleField, articlePanel, articleStatusLabels } from "./article-ui";
import { dashboardAction, dashboardCard, dashboardCardList, dashboardCardMeta, dashboardFilterFields, dashboardFilters, dashboardSearch } from "@/components/layout/dashboard-ui";

const categoryColors = {
  Business: "bg-blue-50 text-blue-700", Politics: "bg-red-50 text-red-700",
  Technology: "bg-violet-50 text-violet-700", Culture: "bg-purple-50 text-purple-700",
  Sports: "bg-orange-50 text-orange-700", World: "bg-teal-50 text-teal-700",
};
const statusColors = {
  published: "bg-emerald-50 text-emerald-700", approved: "bg-emerald-50 text-emerald-700",
  pending_review: "bg-amber-50 text-amber-800", changes_requested: "bg-red-50 text-red-700",
  rejected: "bg-red-50 text-red-700",
};

function ArticleActions({ article, onOpen, onDelete, deleting, mobile = false }) {
  const editable = EDITABLE_STATUSES.includes(article.status);
  const label = editable ? "Edit" : "View";
  return <>
    <button type="button" disabled={Boolean(deleting)} className={`${mobile ? dashboardAction : "font-semibold hover:underline"} text-[#174A8B]`}
      onClick={() => onOpen(article.id)} aria-label={`${label} ${article.title}`}>{label}</button>
    {onDelete && editable && <button type="button" disabled={Boolean(deleting)}
      className={`${mobile ? dashboardAction : "ml-3 font-semibold hover:underline"} text-[#8F0628]`}
      onClick={() => onDelete(article)} aria-label={`Delete ${article.title}`}>{deleting === article.id ? "Deleting…" : "Delete"}</button>}
  </>;
}

function Category({ article }) {
  return <span className={`rounded-full px-2 py-1 ${categoryColors[article.category]}`}>{article.category}</span>;
}

function Status({ article }) {
  return <span className={`inline-block rounded-full px-2 py-1 text-xs font-semibold ${statusColors[article.status] || "bg-slate-100 text-slate-700"}`}>{articleStatusLabels[article.status]}</span>;
}

export function ArticleTable({ articles, onOpen, onDelete, deleting }) {
  return (
    <div className="@container" role="region" aria-label="Article results">
      <ul className={`${dashboardCardList} @min-[46rem]:hidden`}>
        {articles.map(article => <li key={article.id} className={dashboardCard}>
          <h3 className="text-sm font-semibold leading-5">{article.title}</h3>
          <div className={dashboardCardMeta}>
            <Category article={article} />
            {(article.updatedAt || article.createdAt) && <span>{article.updatedAt ? "Updated" : "Created"} {articleDate.format(new Date(article.updatedAt || article.createdAt))}</span>}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Status article={article} />
            <div className="flex flex-wrap gap-2"><ArticleActions article={article} onOpen={onOpen} onDelete={onDelete} deleting={deleting} mobile /></div>
          </div>
          {onDelete && article.adminFeedback && <p className="line-clamp-2 text-xs leading-5 text-[#536782]"><strong>Editorial feedback</strong> {article.adminFeedback}</p>}
        </li>)}
      </ul>
      <div className="hidden @min-[46rem]:block">
        <table className="w-full min-w-[720px] text-left text-xs">
          <thead className="bg-[#F8FAFD] text-[11px] uppercase tracking-wide text-[#536782]">
            <tr>
              {["Article", "Category", "Created", "Last Updated", "Status", "Actions"].map(label => (
                <th key={label} scope="col" className="px-4 py-3">{label}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E8EEF5]">
            {articles.map(article => (
                <tr key={article.id} className="hover:bg-[#FBFCFE]">
                  <th scope="row" className="max-w-64 px-4 py-4 text-left font-semibold [overflow-wrap:anywhere]">{article.title}</th>
                  <td className="px-4 py-4"><Category article={article} /></td>
                  <td className="px-4 py-4 text-[#536782]">{article.createdAt && articleDate.format(new Date(article.createdAt))}</td>
                  <td className="px-4 py-4 text-[#536782]">{article.updatedAt && articleDate.format(new Date(article.updatedAt))}</td>
                  <td className="px-4 py-4"><Status article={article} /></td>
                  <td className="whitespace-nowrap px-4 py-4">
                    <ArticleActions article={article} onOpen={onOpen} onDelete={onDelete} deleting={deleting} />
                  </td>
                </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function ArticleList({ request, initialStatus, initialSearch, onOpen, onChanged }) {
  const [search, setSearch] = useState(initialSearch);
  const [filters, setFilters] = useState({ q: initialSearch, category: "", status: initialStatus, page: 1 });
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState("");
  const deleteLock = useRef(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ page: filters.page, limit: 10 });
    for (const key of ["q", "category", "status"]) if (filters[key]) params.set(key, filters[key]);
    request(`/api/articles?${params}`, { signal: controller.signal }).then(data => {
      if (controller.signal.aborted) return;
      const last = Math.max(1, data.pagination.totalPages);
      if (filters.page > last) setFilters(current => ({ ...current, page: last }));
      else setResult(data);
    }).catch(failure => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  }, [filters, reload, request]);

  function changeFilters(update) {
    setResult(null);
    setError("");
    setFilters(current => ({ ...current, page: 1, ...update }));
  }

  async function deleteArticle(article) {
    if (deleteLock.current || !window.confirm(`Delete “${article.title}”? This cannot be undone.`)) return;
    deleteLock.current = true;
    setDeleting(article.id);
    setError("");
    try {
      await request(`/api/articles/${article.id}`, { method: "DELETE" });
      onChanged("Article deleted.");
      setResult(null);
      setReload(value => value + 1);
    } catch (failure) { setError(failure.message); }
    finally { deleteLock.current = false; setDeleting(""); }
  }

  return (
    <section className={articlePanel} aria-labelledby="article-list-title">
      <form className={dashboardFilters} onSubmit={event => {
        event.preventDefault();
        changeFilters({ q: search.trim() });
      }}>
        <h2 id="article-list-title" className="sr-only">Article results</h2>
        <div className={dashboardFilterFields}>
          <div className={dashboardSearch}>
            <label className="min-w-0 flex-1 text-sm font-semibold">
              Search articles
              <input className={articleField} type="search" maxLength={100} value={search} onChange={event => setSearch(event.target.value)} />
            </label>
            <button className={dashboardAction}>Search</button>
          </div>
          <label className="min-w-0 text-sm font-semibold">
            Category
          <select className={`${articleField} px-2!`} value={filters.category} onChange={event => changeFilters({ category: event.target.value })}>
              <option value="">All categories</option>
              {ARTICLE_CATEGORIES.map(category => <option key={category}>{category}</option>)}
            </select>
          </label>
        <label className={`min-w-0 text-sm font-semibold ${filters.status === "changes_requested" ? "@max-[18rem]:col-span-2" : ""}`}>
            Status
          <select className={`${articleField} px-2!`} value={filters.status} onChange={event => changeFilters({ status: event.target.value })}>
              <option value="">All statuses</option>
              {ARTICLE_STATUSES.map(status => <option key={status} value={status}>{articleStatusLabels[status]}</option>)}
            </select>
          </label>
        </div>
      </form>
      {error && <div role="alert" className="m-5 rounded-lg bg-red-50 p-3 text-sm text-[#8F0628]">
        {error} <button type="button" className="ml-2 font-semibold underline" onClick={() => { setResult(null); setError(""); setReload(value => value + 1); }}>Reload articles</button>
      </div>}
      {!result && !error && <p role="status" className="p-5 text-sm">Loading articles…</p>}
      {result && (result.articles.length ? (
        <ArticleTable articles={result.articles} onOpen={onOpen} onDelete={deleteArticle} deleting={deleting} />
      ) : <p className="p-5 text-sm text-[#536782]">No articles match these filters.</p>)}
      {result?.pagination.total > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E0E8F2] p-4 text-sm">
          <p>Page {result.pagination.page} of {result.pagination.totalPages} · {result.pagination.total} articles</p>
          <div className="flex gap-2">
            <button type="button" className={dashboardAction} disabled={filters.page <= 1 || Boolean(deleting)} onClick={() => changeFilters({ page: filters.page - 1 })}>Previous</button>
            <button type="button" className={dashboardAction} disabled={filters.page >= result.pagination.totalPages || Boolean(deleting)} onClick={() => changeFilters({ page: filters.page + 1 })}>Next</button>
          </div>
        </div>
      )}
    </section>
  );
}
