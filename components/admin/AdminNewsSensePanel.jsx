"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, Info, LoaderCircle, Sparkles } from "lucide-react";
import { assessmentCategories, editorialFeedback, qualityDescription } from "@/lib/editorial-assessment";
import { articleButton, articleDate, articlePanel, primaryArticleButton } from "@/components/journalist/article-ui";
import DuplicateDetection from "./DuplicateDetection";
import useSavedNewsSense, { analysisSaveMessage } from "./useSavedNewsSense";

const pending = "pending_review";
const current = (article, version) => article?.status === pending && article.updatedAt === version;

function Details({ title, children }) {
  return <details className="group rounded-lg border border-[#DCE6F1] bg-white text-sm">
    <summary className="flex cursor-pointer list-none items-center justify-between gap-2 rounded-lg bg-[#F4F8FC] p-3 font-semibold focus-visible:outline-2 focus-visible:outline-[#174A8B] [&::-webkit-details-marker]:hidden">
      <h3>{title}</h3><ChevronDown size={16} aria-hidden="true" className="shrink-0 group-open:rotate-180" />
    </summary>
    <div className="space-y-2 border-t border-[#E0E8F2] p-3">{children}</div>
  </details>;
}

function Issues({ items, empty }) {
  if (!items.length) return <p>{empty}</p>;
  return items.map((item, index) => <article key={index} className="space-y-1 rounded-lg bg-[#F4F8FC] p-3">
    <h4 className="font-semibold">{item.topic}</h4>
    <blockquote className="border-l-2 border-[#B8C7DB] pl-2">{item.excerpt}</blockquote>
    <p>{item.explanation}</p>
    <p><strong>Suggested improvement</strong> {item.improvement}</p>
  </article>);
}

function List({ label, items }) {
  if (!items.length) return null;
  return <div>
    <h4 className="font-semibold">{label}</h4>
    <ul className="list-disc space-y-1 pl-5">{items.map((item, index) => <li key={index}>{item}</li>)}</ul>
  </div>;
}

function AnalysisSections({ analysis }) {
  const { overallScore, scores, grammar, bias, claims, headline, recommendation } = analysis;
  return <>
    <section className="rounded-xl border border-[#DCE6F1] bg-[#F4F8FC] p-3" aria-label="Overall Quality Score">
      <h3 className="text-sm font-semibold">Overall Quality Score</h3>
      <div className="mt-2 flex items-center gap-3">
        <div className="relative grid size-16 shrink-0 place-items-center sm:size-20">
          <svg aria-hidden="true" viewBox="0 0 40 40" className="absolute inset-0 size-full -rotate-90 fill-none">
            <circle cx="20" cy="20" r="17" stroke="#DCE6F1" strokeWidth="3" />
            <circle cx="20" cy="20" r="17" stroke="#174A8B" strokeWidth="3" pathLength="100" strokeDasharray={`${overallScore} 100`} />
          </svg>
          <span className="text-lg font-bold tabular-nums" aria-label={`${overallScore} out of 100`}>{overallScore}</span>
        </div>
        <div className="text-xs">
          <p className="font-semibold">{qualityDescription(overallScore)}</p>
          <p className="mt-1 text-[#536782]">AI-generated writing assessment only. It does not measure factual accuracy or credibility.</p>
        </div>
      </div>
    </section>
    <Details title="Detailed Assessment Scores">
      {Object.entries(assessmentCategories).map(([key, label]) => <label key={key} className="block">
        <span className="flex flex-wrap justify-between gap-1"><span>{label}</span><span aria-hidden="true">{scores[key]}/100</span></span>
        <progress aria-label={label} value={scores[key]} max="100" className="block h-2 w-full accent-[#174A8B]" />
      </label>)}
    </Details>
    <Details title="Grammar and Readability">
      <Issues items={grammar} empty="No writing issues were flagged." />
    </Details>
    <Details title="Bias and Neutrality">
      <p className="text-xs text-[#536782]">These observations concern potential framing or wording issues. Review them in context.</p>
      <Issues items={bias} empty="No neutrality concerns were flagged." />
    </Details>
    <Details title="Claims Requiring Verification">
      <p className="text-xs text-[#536782]">Independently verify flagged claims. NewsSense did not verify these statements.</p>
      {!claims.length && <p>No claims were flagged in this assessment.</p>}
      {claims.map((claim, index) => <article key={index} className="space-y-1 rounded-lg bg-[#F4F8FC] p-3">
        <p className="font-semibold">{claim.priority} priority</p>
        <blockquote className="border-l-2 border-[#B8C7DB] pl-2">{claim.excerpt}</blockquote>
        <p>{claim.reason}</p>
        <p><strong>Verification approach</strong> {claim.approach}</p>
      </article>)}
    </Details>
    <Details title="Headline Analysis">
      <p>{headline.assessment}</p>
      <List label="Alternative headlines" items={headline.alternatives} />
    </Details>
    <Details title="Editorial Recommendation">
      <h4 className="font-semibold">{recommendation.decision}</h4>
      <p>{recommendation.explanation}</p>
      <List label="Strengths" items={recommendation.strengths} />
      <List label="Concerns" items={recommendation.concerns} />
      <List label="Suggested improvements" items={recommendation.improvements} />
      <List label="Editorial next steps" items={recommendation.nextSteps} />
    </Details>
  </>;
}

export default function AdminNewsSensePanel({ article, request, editorialStale, editorialBusy, onReload }) {
  const [expanded, setExpanded] = useState(false);
  const [override, setOverride] = useState(undefined);
  const [failure, setFailure] = useState(null);
  const [loading, setLoading] = useState(false);
  const [invalidVersion, setInvalidVersion] = useState(null);
  const [copyNotice, setCopyNotice] = useState("");
  const [copying, setCopying] = useState(false);
  const [manualCopy, setManualCopy] = useState("");
  const active = useRef(null);
  const copyCheck = useRef(null);
  const region = useId();
  const { id, updatedAt } = article;
  const saved = useSavedNewsSense(id, request);
  const previous = saved.data?.editorialAssessment;
  const result = override === undefined ? previous : override;
  const needsReload = editorialStale || invalidVersion === updatedAt ||
    (saved.data?.updatedAt >= updatedAt && !current(saved.data, updatedAt) && article.status === pending);
  const stale = Boolean(result && (result.outdated || needsReload || !current(article, result.updatedAt)));
  const canAnalyze = article.status === pending && !needsReload && !editorialBusy;

  useEffect(() => () => { active.current?.abort(); copyCheck.current?.abort(); }, []);

  function resetMessages() {
    setFailure(null);
    setCopyNotice("");
    setManualCopy("");
  }

  function clear() { setOverride(null); resetMessages(); }

  async function analyze() {
    if (!canAnalyze || active.current || copyCheck.current) return;
    const controller = new AbortController();
    active.current = controller;
    setLoading(true);
    resetMessages();
    try {
      const response = await request("/api/admin/newsense/analyze", {
        method: "POST", body: { articleId: id, expectedUpdatedAt: updatedAt }, signal: controller.signal,
      });
      if (!controller.signal.aborted && response.articleId === id) {
        saved.record("editorialAssessment", response);
        setOverride(response.saved ? undefined : response);
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        if (error.code === "article_changed" || error.status === 404) setInvalidVersion(updatedAt);
        setFailure({
          message: error.status ? error.message : "NewsSense could not be reached. You can continue reviewing manually.",
          retry: error.code !== "article_changed" && error.status !== 404 && error.status !== 413 && error.status !== 422,
        });
      }
    } finally {
      active.current = null;
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  async function copy() {
    if (!result || stale || copyCheck.current || editorialBusy) return;
    const controller = new AbortController();
    copyCheck.current = controller;
    setCopying(true);
    setCopyNotice("");
    setManualCopy("");
    try {
      const latest = await saved.read({ signal: controller.signal });
      if (controller.signal.aborted) return;
      if (!current(latest, result.updatedAt)) { setInvalidVersion(result.updatedAt); return; }
      if (result.saved && (!latest.editorialAssessment || latest.editorialAssessment.outdated ||
          latest.editorialAssessment.completedAt !== result.completedAt)) return;
      const draft = editorialFeedback(result.analysis.recommendation);
      try {
        await navigator.clipboard.writeText(draft);
        if (!controller.signal.aborted) setCopyNotice("Draft feedback copied for your review.");
      } catch {
        if (!controller.signal.aborted) setManualCopy(draft);
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        if (error.status === 404) setInvalidVersion(result.updatedAt);
        else setCopyNotice("Could not confirm that the article is current. Please try copying again.");
      }
    } finally {
      copyCheck.current = null;
      if (!controller.signal.aborted) setCopying(false);
    }
  }

  return <aside aria-label="NewsSense AI" className={`${articlePanel} self-start [overflow-wrap:anywhere]`}>
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-xl bg-[#071B3B] px-4 py-3 text-white">
      <div className="min-w-0">
        <h2 className="flex items-center gap-2 text-base font-bold"><Sparkles size={18} aria-hidden="true" className="shrink-0 text-[#FF8292]" />NewsSense AI</h2>
        <p className="mt-1 text-xs text-slate-200">Intelligent editorial assistant</p>
      </div>
      <button type="button" className={`${articleButton} shrink-0 border-white/30 hover:bg-white/10 @min-[62rem]:hidden`}
        aria-expanded={expanded} aria-controls={region} onClick={() => setExpanded(value => !value)}>
        {expanded ? "Hide assistant" : "Show assistant"}
      </button>
    </div>
    <div id={region} className={`space-y-4 p-3 sm:p-4 ${expanded ? "block" : "hidden"} @min-[62rem]:block`}>
      <div className="flex gap-2 rounded-lg bg-[#F4F8FC] p-3 text-xs leading-relaxed text-[#354B68]">
        <Info size={15} aria-hidden="true" className="mt-0.5 shrink-0 text-[#174A8B]" />
        <div>
          <h3 className="mb-1 font-semibold text-[#071B3B]">What can NewsSense AI do?</h3>
          <p>Analyze submitted articles, identify potential writing issues, detect biased language, flag claims requiring verification, and receive editorial recommendations before publishing.</p>
        </div>
      </div>
      <p className="text-xs leading-relaxed text-[#536782]">Selecting Analyze Article sends the article headline, summary, and body text to Google Gemini.</p>
      {!saved.data && !saved.error && <p role="status" className="text-xs text-[#536782]">Loading saved NewsSense results…</p>}
      {saved.error && <p role="status" className="text-xs text-[#8F0628]">{saved.error} <button type="button" className="underline"
        onClick={() => void saved.read().catch(() => {})}>Retry loading saved results</button></p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={primaryArticleButton} disabled={!canAnalyze || loading || copying} onClick={() => void analyze()}>
          {result || previous ? "Reanalyze Article" : "Analyze Article"}
        </button>
        {(result || failure) && <button type="button" disabled={copying} className={articleButton} onClick={clear}>Clear Analysis</button>}
        {previous && result !== previous && <button type="button" className={articleButton} onClick={() => {
          setOverride(undefined); resetMessages();
        }}>Show Saved Editorial Analysis</button>}
      </div>
      {needsReload && <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-900">
        The article has changed. <button type="button" disabled={editorialBusy} className="font-semibold underline" onClick={onReload}>Reload article before reanalyzing</button>
      </p>}
      <section aria-label="Editorial analysis results" aria-busy={loading} className="space-y-3">
        {loading && <p role="status" className="flex items-center gap-2 text-sm">
          <LoaderCircle size={16} aria-hidden="true" className="shrink-0 motion-safe:animate-spin" />NewsSense AI is analyzing this article...
        </p>}
        {failure && <div className="space-y-2">
          <p role="alert" className="rounded-lg bg-red-50 p-2 text-sm text-[#8F0628]">{failure.message}</p>
          {failure.retry && canAnalyze && <button type="button" className={articleButton} onClick={() => void analyze()}>Retry</button>}
        </div>}
        {!loading && !result && !failure && <p className="text-sm text-[#536782]">
          {article.status === pending ? "No saved editorial analysis is displayed. Editorial analysis will appear here after you analyze the article." : "Only articles pending review can be analyzed."}
        </p>}
        {result && <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className={`rounded-md px-2 py-1 text-xs font-semibold ${stale ? "bg-amber-50 text-amber-900" : "bg-[#EDF3F9] text-[#071B3B]"}`}>{analysisSaveMessage(result)} {stale ? "Outdated." : "Current."}</p>
            <p className="text-xs text-[#536782]">Last analyzed <time dateTime={result.completedAt}>{articleDate.format(new Date(result.completedAt))}</time></p>
          </div>
          {stale && <p role="status" className="rounded-lg bg-amber-50 p-2 text-sm text-amber-900">This analysis was generated for a previous article version. Reanalyze the article to receive updated results.</p>}
          <AnalysisSections analysis={result.analysis} />
          <button type="button" disabled={stale || copying || editorialBusy} className={articleButton} onClick={() => void copy()}>Copy Editorial Feedback</button>
          {copyNotice && <p role="status" className="text-xs text-[#536782]">{copyNotice}</p>}
          {manualCopy && !stale && <label className="block text-xs">Clipboard access is unavailable. Copy the draft below.
            <textarea readOnly rows={5} value={manualCopy} className="mt-1 w-full rounded border border-[#B8C7DB] p-2" />
          </label>}
        </>}
      </section>
      <p className="text-xs leading-relaxed text-[#536782]">NewsSense AI provides editorial assistance, not independent fact-checking. Verify claims and recommendations before making editorial decisions.</p>
      <DuplicateDetection article={article} request={request} editorialStale={editorialStale} saved={saved}
        editorialBusy={editorialBusy} onReload={onReload} />
    </div>
  </aside>;
}
