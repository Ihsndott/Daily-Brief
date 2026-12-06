"use client";

import { useEffect, useRef, useState } from "react";
import { CAMPAIGN_STATUSES, SUBSCRIBER_STATUSES } from "@/lib/newsletter-fields";
import NewsImage from "@/components/news/NewsImage";
import { articleButton, articleDate, articleField, articlePanel, primaryArticleButton } from "@/components/journalist/article-ui";

const root = "/api/admin/newsletter";
const statusName = status => status.replaceAll("_", " ");
const date = value => value ? articleDate.format(new Date(value)) : "—";
const metrics = [["Total Subscribers", "total"], ["Active Subscribers", "active"], ["Pending Subscribers", "pending"],
  ["Unsubscribed Subscribers", "unsubscribed"], ["Newsletters Sent", "newslettersSent"]];

function useData(request, path, revision) {
  const [state, setState] = useState({});
  const key = `${path}:${revision}`;
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    request(path, { signal: controller.signal }).then(data => {
      if (!controller.signal.aborted) setState({ key, data });
    }).catch(error => {
      if (!controller.signal.aborted) setState({ key, error: error.message });
    });
    return () => controller.abort();
  }, [request, key, path]);
  return state.key === key ? state : {};
}

function ResultState({ data, error, label, retry }) {
  if (error) return <p role="alert" className="p-4 text-sm text-[#8F0628]">{error} <button type="button" className="ml-2 font-semibold underline" onClick={retry}>Retry</button></p>;
  if (!data) return <p role="status" className="p-4 text-sm">Loading {label}…</p>;
  return null;
}

export default function AdminNewsletter({ request }) {
  const [tab, setTab] = useState("Subscribers");
  const [editor, setEditor] = useState(null);
  const [revision, setRevision] = useState(0);
  const stats = useData(request, `${root}/stats`, revision);
  const refresh = () => setRevision(value => value + 1);
  return <section className="space-y-5" aria-label="Newsletter workspace">
    <ResultState {...stats} label="newsletter statistics" retry={refresh} />
    <div aria-label="Newsletter statistics" className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-5">
      {metrics.map(([label, key]) => <div key={key} className={`${articlePanel} p-4`}>
        <h2 className="text-sm font-medium text-[#536782]">{label}</h2>
        <p className="mt-2 text-2xl font-bold">{stats.data?.[key] ?? "—"}</p>
      </div>)}
    </div>
    <nav aria-label="Newsletter sections" className="flex flex-wrap gap-2">
      {["Subscribers", "Campaigns"].map(label => <button type="button" key={label} aria-pressed={tab === label}
        className={`${articleButton} bg-white aria-pressed:bg-[#DCE6F1]`} onClick={() => { setTab(label); setEditor(null); }}>{label}</button>)}
    </nav>
    {tab === "Campaigns" && editor !== null
      ? <CampaignEditor key={editor} id={editor} request={request} onBack={() => setEditor(null)} refresh={refresh} />
      : <ManagementList key={tab} request={request} tab={tab} revision={revision} onOpen={setEditor} refresh={refresh} />}
  </section>;
}

function ManagementList({ request, tab, revision, onOpen, refresh }) {
  const subscribers = tab === "Subscribers";
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState({ q: "", status: "", page: 1 });
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const query = new URLSearchParams({ page: filters.page });
  if (filters.status) query.set("status", filters.status);
  if (filters.q) query.set("q", filters.q);
  const name = subscribers ? "subscribers" : "campaigns";
  const result = useData(request, `${root}/${name}?${query}`, revision);
  const records = result.data?.[name] || [];
  async function deactivate(id) {
    if (lock.current || !window.confirm("Deactivate this subscription? The reader must confirm again to resubscribe.")) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      setNotice((await request(`${root}/subscribers/${id}/deactivate`, { method: "POST" })).message);
      refresh();
    } catch (failure) { setError(failure.message); }
    finally { lock.current = false; setBusy(false); }
  }
  const columns = subscribers ? ["Email", "Status", "Subscribed", "Confirmed", "Unsubscribed", "Actions"]
    : ["Subject", "Status", "Created", "Processed", "SMTP accepted", "Failed", "Actions"];
  const deactivateAction = row => row.status !== "unsubscribed" && <button type="button" disabled={busy}
    className="min-h-11 rounded px-2 font-semibold text-[#8F0628] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
    onClick={() => void deactivate(row.id)} aria-label={`Deactivate ${row.email}`}>Deactivate</button>;
  return <section className={`${articlePanel} @container`} aria-label={subscribers ? "Subscriber management" : "Campaign management"}>
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E0E8F2] p-4">
      <form className="flex flex-wrap items-end gap-2" onSubmit={event => { event.preventDefault(); setFilters({ ...filters, q: search.trim(), page: 1 }); }}>
        <label className="text-sm font-semibold">{subscribers ? "Search by email" : "Search by subject"}
          <input className={articleField} type="search" maxLength={100} value={search} onChange={event => setSearch(event.target.value)} />
        </label>
        <label className="text-sm font-semibold">Status
          <select className={`${articleField} capitalize`} value={filters.status} onChange={event => setFilters({ ...filters, status: event.target.value, page: 1 })}>
            <option value="">All statuses</option>
            {(subscribers ? SUBSCRIBER_STATUSES : CAMPAIGN_STATUSES).map(status => <option key={status} value={status}>{statusName(status)}</option>)}
          </select>
        </label>
        <button className={articleButton}>Search</button>
      </form>
      {!subscribers && <button type="button" className={primaryArticleButton} onClick={() => onOpen("")}>New Campaign</button>}
    </div>
    {notice && <p role="status" className="p-4 text-sm">{notice}</p>}
    {error && <p role="alert" className="p-4 text-sm text-[#8F0628]">{error}</p>}
    <ResultState {...result} label={name} retry={refresh} />
    {result.data && subscribers && records.length > 0 && <ul aria-label="Subscribers results"
      className="divide-y divide-[#E0E8F2] @min-[42rem]:hidden">
      {records.map(row => <li key={row.id} className="space-y-2 p-3 text-sm">
        <p className="font-semibold [overflow-wrap:anywhere]">{row.email}</p>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="rounded bg-[#EDF3F9] px-2 py-1 text-xs font-semibold capitalize">{statusName(row.status)}</span>
          {deactivateAction(row)}
        </div>
        <dl className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#536782]">
          <div><dt>Subscribed</dt><dd>{date(row.subscribedAt)}</dd></div>
          {row.confirmedAt && <div><dt>Confirmed</dt><dd>{date(row.confirmedAt)}</dd></div>}
          {row.unsubscribedAt && <div><dt>Unsubscribed</dt><dd>{date(row.unsubscribedAt)}</dd></div>}
        </dl>
      </li>)}
    </ul>}
    {result.data && (records.length ? <div className={`overflow-x-auto ${subscribers ? "hidden @min-[42rem]:block" : ""}`} role="region" aria-label={`${tab} results`} tabIndex={0}>
      <table className="w-full min-w-[650px] text-left text-sm">
        <thead className="bg-[#F4F8FC]"><tr>{columns.map(label => <th key={label} scope="col" className="p-3 text-xs">{label}</th>)}</tr></thead>
        <tbody className="divide-y divide-[#E0E8F2]">{records.map(row => <tr key={row.id}>
          <th scope="row" className="p-3 font-semibold [overflow-wrap:anywhere]">{subscribers ? row.email : row.subject}</th>
          <td className="p-3 capitalize">{statusName(row.status)}</td>
          {subscribers ? <>
            <td className="p-3">{date(row.subscribedAt)}</td><td className="p-3">{date(row.confirmedAt)}</td><td className="p-3">{date(row.unsubscribedAt)}</td>
            <td className="p-3">{deactivateAction(row)}</td>
          </> : <>
            <td className="p-3">{date(row.createdAt)}</td><td className="p-3">{date(row.sentAt)}</td><td className="p-3">{row.successCount}</td><td className="p-3">{row.failureCount}</td>
            <td className="p-3"><button type="button" aria-label={`Open ${row.subject}`} className="font-semibold text-[#174A8B] hover:underline" onClick={() => onOpen(row.id)}>Open</button></td>
          </>}
        </tr>)}</tbody>
      </table>
    </div> : <p className="p-4 text-sm">No {name} match these filters.</p>)}
    {result.data && (filters.page > 1 || result.data.pagination.totalPages > 1) && <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E0E8F2] p-4 text-sm">
      <p>Page {filters.page} · {result.data.pagination.total} {name}</p>
      <div className="flex gap-2">
        <button className={articleButton} disabled={filters.page <= 1} onClick={() => setFilters({ ...filters, page: filters.page - 1 })}>Previous</button>
        <button className={articleButton} disabled={filters.page >= result.data.pagination.totalPages} onClick={() => setFilters({ ...filters, page: filters.page + 1 })}>Next</button>
      </div>
    </div>}
  </section>;
}

function CampaignEditor({ id, request, onBack, refresh }) {
  const [revision, setRevision] = useState(0);
  const result = useData(request, id ? `${root}/campaigns/${id}` : null, revision);
  return <section className={`${articlePanel} space-y-4 p-4 sm:p-6`} aria-label="Newsletter composer">
    <button type="button" className={articleButton} onClick={onBack}>Back to campaigns</button>
    {id && <ResultState {...result} label="campaign" retry={() => setRevision(value => value + 1)} />}
    {(!id || result.data) && <CampaignForm request={request} initial={result.data} refresh={refresh} />}
  </section>;
}

function CampaignForm({ request, initial, refresh }) {
  const [campaign, setCampaign] = useState(initial?.campaign || null);
  const [details, setDetails] = useState(initial || null);
  const [subject, setSubject] = useState(initial?.campaign.subject || "");
  const [content, setContent] = useState(initial?.campaign.content || "");
  const [articles, setArticles] = useState(() => Object.fromEntries((initial?.campaign.selectedArticles || [])
    .map(id => [id, initial.articles.find(article => article.id === id)?.title || "Unavailable article"])));
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [retry, setRetry] = useState(0);
  const [testAddress, setTestAddress] = useState("");
  const [preview, setPreview] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const controller = useRef(null);
  useEffect(() => () => controller.current?.abort(), []);
  const editable = !campaign || campaign.status === "draft";
  const results = useData(request, editable ? `/api/articles?status=published&limit=20${query ? `&q=${encodeURIComponent(query)}&searchField=title` : ""}` : null, retry);
  const selectedArticles = Object.keys(articles);
  const dirty = !campaign || campaign.subject !== subject || campaign.content !== content || selectedArticles.join() !== campaign.selectedArticles.join();

  async function action(work) {
    if (controller.current) return;
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true);
    setNotice("");
    setError("");
    try { await work(abort.signal); }
    catch (failure) { if (!abort.signal.aborted) setError(failure.message); }
    finally { controller.current = null; if (!abort.signal.aborted) setBusy(false); }
  }
  async function load(id, signal) {
    const result = await request(`${root}/campaigns/${id}`, { signal });
    setCampaign(result.campaign);
    setDetails(result);
    return result;
  }
  function save() {
    void action(async signal => {
      const result = await request(`${root}/campaigns${campaign ? `/${campaign.id}` : ""}`, {
        method: campaign ? "PATCH" : "POST", signal,
        body: { subject, content, selectedArticles, ...(campaign && { expectedUpdatedAt: campaign.updatedAt }) },
      });
      setCampaign(result.campaign);
      setSubject(result.campaign.subject);
      setContent(result.campaign.content);
      setPreview(false);
      setNotice(result.message);
      refresh();
    });
  }
  function send() {
    if (controller.current || !window.confirm("Send this newsletter to eligible, confirmed subscribers?")) return;
    void action(async signal => {
      const id = campaign.id;
      let result;
      try {
        do {
          result = await request(`${root}/campaigns/${id}/send`, {
            method: "POST", signal, body: { confirm: true, expectedUpdatedAt: campaign.updatedAt },
          });
          setCampaign(result.campaign);
          setNotice(result.message);
        } while (result.hasMore && !signal.aborted);
      } finally {
        if (!signal.aborted) {
          await load(id, signal).catch(() => {});
          refresh();
        }
      }
    });
  }
  function toggle(article) {
    setArticles(current => {
      if (!(article.id in current)) return { ...current, [article.id]: article.title };
      return Object.fromEntries(Object.entries(current).filter(([id]) => id !== article.id));
    });
  }

  return <div className="@container/campaign space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#071B3B] p-3 text-white">
      <h2 className="text-lg font-bold" style={{ fontFamily: "Georgia, serif" }}>{campaign ? "Newsletter campaign" : "Compose newsletter"}</h2>
      {campaign && <p className="rounded-md bg-white/15 px-2 py-1 text-xs font-semibold capitalize" aria-label="Campaign status">{statusName(campaign.status)}</p>}
    </div>
    {notice && <p role="status" className="rounded bg-[#F4F8FC] p-3 text-sm">{notice}</p>}
    {error && <p role="alert" className="rounded bg-red-50 p-3 text-sm text-[#8F0628]">{error}</p>}
    <fieldset disabled={!editable || busy} className="grid min-w-0 items-start gap-3 @min-[40rem]/campaign:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="min-w-0 space-y-3 rounded-lg border border-[#DCE6F1] bg-[#F8FAFD] p-3">
      <h3 className="text-sm font-bold">Campaign content</h3>
      <label className="block text-sm font-semibold">Email subject
        <input className={articleField} maxLength={150} value={subject} onChange={event => setSubject(event.target.value)} />
      </label>
      <label className="block text-sm font-semibold">Newsletter introduction
        <textarea className={articleField} rows={5} maxLength={12000} value={content} onChange={event => setContent(event.target.value)} />
      </label>
      </div>
      {editable && <div className="min-w-0 rounded-lg border border-[#DCE6F1] bg-[#F8FAFD] p-3">
        <h3 className="mb-2 text-sm font-semibold">Published articles</h3>
        <form onSubmit={event => { event.preventDefault(); setQuery(search.trim()); }} className="flex items-end gap-2">
          <label className="min-w-0 flex-1 text-sm">Search published titles
            <input type="search" className={articleField} maxLength={100} value={search} onChange={event => setSearch(event.target.value)} />
          </label>
          <button className={articleButton}>Search</button>
        </form>
        <ResultState {...results} label="published articles" retry={() => setRetry(value => value + 1)} />
        <div className="mt-3 max-h-48 overflow-y-auto">
          {results.data?.articles.map(article => <label key={article.id} className="flex gap-2 py-1 text-sm [overflow-wrap:anywhere]">
            <input type="checkbox" checked={article.id in articles} disabled={selectedArticles.length >= 12 && !(article.id in articles)} onChange={() => toggle(article)} />
            {article.title}
          </label>)}
          {results.data && !results.data.articles.length && <p className="text-sm">No published articles match.</p>}
        </div>
      </div>}
    </fieldset>
    {selectedArticles.length > 0 && <ul aria-label="Selected articles" className="space-y-1 text-sm">
      {Object.entries(articles).map(([id, title]) => <li key={id} className="[overflow-wrap:anywhere]">{title}
        {editable && <button type="button" disabled={busy} className="ml-2 text-[#8F0628] underline" aria-label={`Remove ${title}`} onClick={() => toggle({ id })}>Remove</button>}
      </li>)}
    </ul>}
    <div className="grid items-start gap-3 @min-[40rem]/campaign:grid-cols-2">
    <section className="space-y-2 rounded-lg border border-[#DCE6F1] bg-[#F8FAFD] p-3">
      <h3 className="text-sm font-bold">Draft &amp; preview</h3>
      <div className="flex flex-wrap gap-2">
      {editable && <button type="button" className={articleButton} disabled={busy || !dirty} onClick={save}>Save Draft</button>}
      {campaign && <button type="button" className={articleButton} disabled={busy || (editable && dirty)} onClick={() => void action(async signal => {
        await load(campaign.id, signal);
        setPreview(true);
      })}>Preview Newsletter</button>}
      </div>
    </section>
    {campaign && ((editable || campaign.status === "sending") || !dirty) && <section className="space-y-3 rounded-lg border border-[#DCE6F1] bg-[#F8FAFD] p-3">
    <h3 className="text-sm font-bold">Email delivery</h3>
    {!dirty && <form className="flex min-w-0 flex-wrap items-end gap-2" onSubmit={event => {
      event.preventDefault();
      void action(async signal => {
        const response = await request(`${root}/campaigns/${campaign.id}/test`, { method: "POST", signal, body: { email: testAddress } });
        setNotice(response.message);
      });
    }}>
      <label className="min-w-0 basis-full text-sm font-semibold">Test email address
        <input type="email" required maxLength={254} value={testAddress} onChange={event => setTestAddress(event.target.value)} className={articleField} />
      </label>
      <button className={articleButton} disabled={busy}>Send Test Email</button>
    </form>}
    {(editable || campaign.status === "sending") && <button type="button" className={primaryArticleButton} disabled={busy || (editable && dirty)} onClick={send}>
      {campaign.status === "sending" ? "Continue Sending" : "Send Newsletter"}
    </button>}
    </section>}
    </div>
    {busy && <p role="status" className="text-sm">Processing newsletter…</p>}
    {preview && details && <section aria-label="Newsletter preview" className="rounded-lg border border-[#DCE6F1] bg-[#F4F8FC] p-4 [overflow-wrap:anywhere]">
      <p className="text-sm font-bold uppercase text-[#E7192D]">Daily Brief</p>
      <h3 className="mb-3 text-xl font-bold">{details.campaign.subject}</h3>
      {/* The campaign API persists an allowlisted introduction. */}
      <div className="whitespace-pre-line [&_a]:underline [&_ul]:list-disc [&_ol]:list-decimal [&_ul]:pl-5 [&_ol]:pl-5"
        dangerouslySetInnerHTML={{ __html: details.campaign.content }} />
      {details.articles.map(article => <article key={article.id} className="mt-4 border-t border-[#DCE6F1] pt-3">
        {article.featuredImage && <NewsImage src={article.featuredImage} className="mb-2 aspect-video w-full max-w-sm rounded-md" />}
        <h4 className="font-bold">{article.title}</h4><p className="text-sm">{article.summary}</p>
        <a href={`/news/${article.slug}`} className="text-sm font-semibold text-[#174A8B] underline">Read more</a>
      </article>)}
      {details.articles.length !== details.campaign.selectedArticles.length && <p className="mt-2 text-sm text-[#8F0628]">A selected article is no longer published.</p>}
    </section>}
    {campaign && campaign.status !== "draft" && <section aria-label="Campaign delivery results" className="space-y-2 rounded-lg border border-[#DCE6F1] p-3 text-sm">
      <h3 className="font-semibold">Delivery results</h3>
      <p>{campaign.successCount} accepted by SMTP · {campaign.failureCount} failed or uncertain · {campaign.skippedCount} skipped · {campaign.recipientCount} queued initially</p>
      {details?.deliveries.length > 0 && <ul className="space-y-1">
        {details.deliveries.map(row => <li key={row.subscriberId} className="[overflow-wrap:anywhere]">{row.email || "Unavailable subscriber"} · {statusName(row.status)} · {date(row.finishedAt || row.attemptedAt)}</li>)}
      </ul>}
    </section>}
  </div>;
}
