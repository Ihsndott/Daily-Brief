"use client";

import { useEffect, useRef, useState } from "react";
import { Files, Info, LoaderCircle } from "lucide-react";
import { articleButton, articleDate, primaryArticleButton } from "@/components/journalist/article-ui";
import { analysisSaveMessage } from "./useSavedNewsSense";

const labels = {
  exact: "Exact Duplicate Detected", high: "High Similarity Detected", moderate: "Moderate Similarity Detected",
  low: "Low Similarity Detected", none: "No Significant Matches Found",
};
const semanticNotes = {
  skipped_exact: "Gemini was skipped because an exact match was found locally.",
  no_candidates: "No candidates qualified for Gemini comparison.",
  size_limit: "The full text of the shortlisted articles could not fit the Gemini request. Local results are shown.",
  unavailable: "Gemini semantic analysis was unavailable or could not be validated. Local results are shown. Recheck to try again.",
};
const isCurrent = (article, version) => article?.status === "pending_review" && article.updatedAt === version;

function feedbackText(result) {
  const details = result.matches.map(match => {
    const assessment = match.semantic;
    return `“${match.title}” — headline ${match.headlineScore}/100, content ${match.contentScore}/100. ${assessment
      ? `${assessment.assessment}. ${assessment.similarities} ${assessment.differences}` : `${match.similarities} ${match.differences}`}`;
  });
  return [`Duplicate review draft — ${labels[result.classification]}. Checked ${result.scope.checked} published Daily Brief article(s).`,
    result.scope.limitedCategories.length && "Coverage was limited in one or more categories.",
    ...details, "Compare the published reporting and sources, then decide whether the submission adds independently reported information."].filter(Boolean).join("\n\n");
}

function Match({ match }) {
  return <article className="space-y-2 rounded-lg bg-[#F4F8FC] p-3 text-sm">
    <h5 className="font-semibold">{match.title}</h5>
    <p className="text-xs text-[#536782]">{match.category} · {articleDate.format(new Date(match.publishedAt))}</p>
    {[["Headline similarity", match.headlineScore], ["Content similarity", match.contentScore]].map(([label, score]) =>
      <label key={label} className="block text-xs">
        <span className="flex flex-wrap justify-between gap-1"><span>{label}</span><span aria-hidden="true">{score}/100</span></span>
        <progress aria-label={label} value={score} max="100" className="block h-2 w-full accent-[#174A8B]" />
      </label>)}
    {match.semantic && <p><strong>Gemini assessment</strong> {match.semantic.assessment}</p>}
    <p><strong>Similarities</strong> {match.semantic?.similarities || match.similarities}</p>
    <p><strong>Differences</strong> {match.semantic?.differences || match.differences}</p>
    <a className={`${articleButton} inline-block`} href={`/news/${encodeURIComponent(match.slug)}`} target="_blank" rel="noopener noreferrer">
      View Matching Article
    </a>
  </article>;
}

export default function DuplicateDetection({ article, request, editorialStale, editorialBusy, onReload, saved }) {
  const [override, setOverride] = useState(undefined);
  const [error, setError] = useState(null);
  const [operation, setOperation] = useState("");
  const [invalidVersion, setInvalidVersion] = useState(null);
  const [copyNotice, setCopyNotice] = useState("");
  const [manualCopy, setManualCopy] = useState("");
  const active = useRef(null);
  const { id, updatedAt } = article;
  const previous = saved.data?.duplicateDetection;
  const result = override === undefined ? previous : override;
  const needsReload = editorialStale || invalidVersion === updatedAt ||
    (saved.data?.updatedAt >= updatedAt && !isCurrent(saved.data, updatedAt) && article.status === "pending_review");
  const comparisonChanged = result?.comparisonRevision && saved.data?.comparisonRevision &&
    saved.data.comparisonRevision !== result.comparisonRevision;
  const stale = Boolean(result && (result.outdated || needsReload || !isCurrent(article, result.updatedAt) || comparisonChanged));
  const version = result?.updatedAt;
  const canCheck = article.status === "pending_review" && !needsReload && !editorialBusy;

  useEffect(() => () => active.current?.abort(), []);
  function resetMessages() {
    setError(null);
    setCopyNotice("");
    setManualCopy("");
  }

  function clear() { setOverride(null); resetMessages(); }

  async function run(kind) {
    const copy = kind === "copy";
    if (active.current || (copy ? !result || stale || editorialBusy : !canCheck)) return;
    const controller = new AbortController();
    active.current = controller;
    setOperation(kind);
    if (copy) {
      setCopyNotice("");
      setManualCopy("");
    } else resetMessages();
    try {
      if (!copy) {
        const response = await request("/api/admin/newsense/duplicates", {
          method: "POST", body: { articleId: id, expectedUpdatedAt: updatedAt }, signal: controller.signal,
        });
        if (!controller.signal.aborted && response.articleId === id) {
          saved.watchDuplicates(response.comparisonRevision);
          saved.record("duplicateDetection", response);
          setOverride(response.saved ? undefined : response);
        }
        return;
      }
      const latest = await saved.read({ signal: controller.signal, compare: true });
      if (controller.signal.aborted) return;
      if (!isCurrent(latest, version)) { setInvalidVersion(version); return; }
      if (result.comparisonRevision && latest.comparisonRevision !== result.comparisonRevision) return;
      if (result.saved && (!latest.duplicateDetection || latest.duplicateDetection.outdated ||
          latest.duplicateDetection.completedAt !== result.completedAt)) return;
      const draft = feedbackText(result);
      try {
        await navigator.clipboard.writeText(draft);
        if (!controller.signal.aborted) setCopyNotice("Draft duplicate feedback copied.");
      } catch {
        if (!controller.signal.aborted) setManualCopy(draft);
      }
    } catch (failure) {
      if (controller.signal.aborted) return;
      if (failure.status === 404 || failure.code === "article_changed") setInvalidVersion(copy ? version : updatedAt);
      if (copy) setCopyNotice("Could not confirm the article is current. Try copying again.");
      else setError({ message: failure.status ? failure.message : "The duplicate check could not be reached. Try again.",
        retry: ![404, 422].includes(failure.status) && failure.code !== "article_changed" });
    } finally {
      active.current = null;
      if (!controller.signal.aborted) setOperation("");
    }
  }

  return <section aria-label="Duplicate Article Detection" className="space-y-3 rounded-xl border border-[#DCE6F1] bg-white p-3">
    <h3 className="flex items-center gap-2 rounded-lg bg-[#EDF3F9] px-3 py-2 font-bold"><Files size={18} aria-hidden="true" className="shrink-0 text-[#174A8B]" />Duplicate Article Detection</h3>
    <div className="flex gap-2 rounded-lg bg-[#F4F8FC] p-3 text-xs leading-relaxed text-[#354B68]">
      <Info size={15} aria-hidden="true" className="mt-0.5 shrink-0 text-[#174A8B]" />
      <div><h4 className="mb-1 font-semibold">What can Duplicate Detection do?</h4>
        <p>Compare submitted articles with existing published news to identify identical or similar content, reduce repeated news coverage, and maintain originality across Daily Brief.</p>
      </div>
    </div>
    <p className="text-xs text-[#536782]">The submitted article and shortlisted article text may be sent to Google Gemini for semantic comparison.</p>
    <div className="flex flex-wrap gap-2">
      <button type="button" className={primaryArticleButton} disabled={!canCheck || Boolean(operation)} onClick={() => void run("check")}>
        {result || previous ? "Recheck Duplicates" : "Check for Duplicates"}
      </button>
      {(result || error) && <button type="button" className={articleButton} disabled={Boolean(operation)} onClick={clear}>Clear Results</button>}
      {previous && result !== previous && <button type="button" className={articleButton} onClick={() => {
        setOverride(undefined); resetMessages();
      }}>Show Saved Duplicate Analysis</button>}
    </div>
    {needsReload && <button type="button" className={articleButton} disabled={editorialBusy} onClick={onReload}>Reload article before checking again</button>}
    <div aria-busy={operation === "check"} className="space-y-3">
      {operation === "check" && <p role="status" className="flex items-center gap-2 text-sm">
        <LoaderCircle size={16} aria-hidden="true" className="shrink-0 motion-safe:animate-spin" />Checking for duplicates…
      </p>}
      {error && <>
        <p role="alert" className="rounded-lg bg-red-50 p-2 text-sm text-[#8F0628]">{error.message}</p>
        {error.retry && canCheck && <button type="button" className={articleButton} onClick={() => void run("check")}>Retry</button>}
      </>}
      {!result && !error && !operation && <p className="text-sm text-[#536782]">{article.status === "pending_review"
        ? "No saved duplicate analysis is displayed. Duplicate results will appear after you run a check." : "Only articles pending review can be checked for duplicates."}</p>}
      {result && <>
        {stale && <p role="status" className="rounded-lg bg-amber-50 p-2 text-sm text-amber-900">These duplicate results are outdated. The article, review status, or published comparison set has changed.</p>}
        <div className="space-y-1 rounded-lg bg-[#F4F8FC] p-3 text-xs">
          <p className="font-semibold">{analysisSaveMessage(result)} {stale ? "Outdated." : "Current."}</p>
          <h4 className="text-sm font-semibold">{labels[result.classification]}</h4>
          <p>Compared {result.scope.checked} published articles. Last checked <time dateTime={result.completedAt}>{articleDate.format(new Date(result.completedAt))}</time>.</p>
          <p>Scope covers up to the {result.scope.perCategoryLimit} most recent articles per category.
            {result.scope.limitedCategories.length > 0 && ` Older articles were excluded in ${result.scope.limitedCategories.join(", ")}.`}
            {result.scope.skipped > 0 && ` ${result.scope.skipped} article(s) could not be compared.`}</p>
          <p>{result.semantic.status === "completed"
            ? `Gemini assessed ${result.semantic.checked} of ${result.matches.length} displayed matches. Only full texts that fit the request were sent.`
            : result.semantic.reason === "rate_limited"
              ? "The shared Gemini request budget is exhausted. Local results are shown."
              : semanticNotes[result.semantic.status]}</p>
          {!result.scope.checked && <p>No comparable published articles were available.</p>}
          {result.scope.checked > 0 && !result.matches.length && <p>No candidates passed the local relevance checks in the articles compared.</p>}
        </div>
        {result.matches.length > 0 && <details open className="space-y-2">
          <summary className="cursor-pointer text-sm font-semibold">Matching articles ({result.matches.length} of {result.scope.matched})</summary>
          {result.matches.map(match => <Match key={match.slug} match={match} />)}
        </details>}
        {result.matches.length > 0 && <button type="button" className={articleButton} disabled={stale || Boolean(operation) || editorialBusy}
          onClick={() => void run("copy")}>Copy Duplicate Feedback</button>}
        {copyNotice && <p role="status" className="text-xs">{copyNotice}</p>}
        {manualCopy && !stale && <label className="block text-xs">Clipboard access is unavailable. Copy the draft below.
          <textarea readOnly rows={5} value={manualCopy} className="mt-1 w-full rounded border border-[#B8C7DB] p-2" />
        </label>}
      </>}
    </div>
    <p className="text-xs leading-relaxed text-[#536782]">AI similarity assessments are advisory. Review the original articles before determining whether content is duplicated.</p>
    <p className="text-xs leading-relaxed text-[#536782]">Duplicate detection compares articles within Daily Brief. It does not search the entire internet.</p>
  </section>;
}
