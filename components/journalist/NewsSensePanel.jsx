"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AlignLeft, BookOpen, ChevronDown, FileText, Info, ListChecks, LoaderCircle, Pencil, Sparkles, Tag } from "lucide-react";
import { NEWSENSE_MAX_TEXT, NEWSENSE_MIN_TEXT, newsenseTools } from "@/lib/newsense-tools";
import { articleButton, articlePanel } from "./article-ui";

const emptyMessage = "AI suggestions will appear here after selecting a writing tool.";
const targetFields = { "suggest-headlines": "title", "generate-summary": "summary", "suggest-category": "category" };
const toolIcons = {
  "suggest-headlines": Pencil,
  "check-grammar": ListChecks,
  "generate-summary": FileText,
  "suggest-category": Tag,
  "improve-readability": AlignLeft,
  "improve-content": BookOpen,
};

function cardsFor(action, result) {
  switch (action) {
    case "suggest-headlines": return result.headlines.map(headline => ({ title: headline, label: "Use Headline", value: headline }));
    case "generate-summary": return [{ title: "Suggested summary", text: result.summary, label: "Use Summary", value: result.summary }];
    case "suggest-category": return [{ title: result.category, text: result.explanation, label: "Use Category", value: result.category }];
    case "check-grammar": return result.corrections.map(item => ({
      title: "Suggested correction", original: item.original, replacement: item.replacement,
      text: item.explanation, label: "Apply Correction", value: item,
    }));
    default: return result.suggestions.map(item => ({ title: item.topic, text: item.advice, example: item.example }));
  }
}

function correctionRange(doc, original, replacement) {
  if (!doc || /["“”„«»‘]|(^|\s)'|'($|\s)/u.test(replacement)) return null;
  const allText = doc.textBetween(0, doc.content.size, "\n", "\n");
  const match = allText.indexOf(original);
  if (match < 0 || allText.indexOf(original, match + 1) !== -1) return null;
  const wordStart = /^[\p{L}\p{M}\p{N}]/u;
  const wordEnd = /[\p{L}\p{M}\p{N}]$/u;
  if ((wordStart.test(original) && wordEnd.test(allText.slice(0, match))) ||
      (wordEnd.test(original) && wordStart.test(allText.slice(match + original.length)))) return null;
  let range = null;
  doc.descendants((node, position, parent) => {
    if (!node.isText) return;
    const offset = node.text.indexOf(original);
    // Keep clear of quotations and ranges spanning different formatting marks.
    if (offset < 0 || /["“”„«»‘]|(^|\s)'|'($|\s)/u.test(parent.textContent)) return;
    const prior = doc.textBetween(0, position, "\n", "\n");
    if ((prior.match(/["“„«]/gu)?.length ?? 0) > (prior.match(/["”»]/gu)?.length ?? 0)) return;
    range = { from: position + offset, to: position + offset + original.length, marks: node.marks };
  });
  return range;
}

export default function NewsSensePanel({ editor, document, values, articleId, request, busy, updateValue }) {
  const [expanded, setExpanded] = useState(false);
  const [pending, setPending] = useState(false);
  const [analysis, setAnalysis] = useState(null);
  const [failure, setFailure] = useState(null);
  const [notice, setNotice] = useState("");
  const active = useRef(null);
  const resultsHeading = useRef(null);
  const region = useId();
  useEffect(() => () => active.current?.abort(), []);

  function goTo(target) {
    if (!target) return;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "center", behavior: "instant" });
  }

  async function analyze(action) {
    if (!editor || active.current || busy) return;
    const snapshot = editor.state.doc;
    const field = targetFields[action];
    const text = editor.getText({ blockSeparator: "\n\n" }).trim();
    setNotice("");
    setAnalysis(null);
    setFailure(null);
    if (text.replace(/\s+/g, " ").length < NEWSENSE_MIN_TEXT || text.length > NEWSENSE_MAX_TEXT) {
      setFailure({ message: text.length > NEWSENSE_MAX_TEXT
        ? "This article is too long for NewsSense. The editor and draft actions are still available."
        : `Add at least ${NEWSENSE_MIN_TEXT} characters of article text before using NewsSense.` });
      return;
    }
    const controller = new AbortController();
    active.current = controller;
    setPending(true);
    try {
      const { result } = await request("/api/journalist/newsense/analyze", {
        method: "POST", signal: controller.signal, body: { action, text, ...(articleId && { articleId }) },
      });
      if (!controller.signal.aborted) {
        setAnalysis({
          action, snapshot, target: field && values[field],
          insufficientHeadlineEvidence: action === "suggest-headlines" && result.headlines.length === 0,
          cards: cardsFor(action, result).map((card, id) => ({ ...card, id })),
        });
      }
    } catch (error) {
      if (!controller.signal.aborted) setFailure({
        action, message: error.status ? error.message : "NewsSense could not be reached. Try again.",
      });
    } finally {
      active.current = null;
      if (!controller.signal.aborted) setPending(false);
    }
  }

  const field = analysis && targetFields[analysis.action];
  const stale = analysis && (analysis.snapshot !== document || (field && values[field] !== analysis.target));
  function dismiss(id) {
    setAnalysis(previous => ({ ...previous, cards: previous.cards.filter(card => card.id !== id) }));
  }

  function apply(card) {
    if (busy || stale || editor.state.doc !== analysis.snapshot) return;
    if (field) {
      if (values[field] === card.value) { dismiss(card.id); return; }
      if (field !== "category" && values[field].trim() && !window.confirm(`Replace the current ${field} with this suggestion?`)) return;
      updateValue(field, card.value);
      setAnalysis(null);
    } else {
      const { original, replacement } = card.value;
      const { state, view } = editor;
      const range = correctionRange(state.doc, original, replacement);
      if (!range) return;
      const transaction = state.tr.replaceWith(range.from, range.to, state.schema.text(replacement, range.marks));
      view.dispatch(transaction);
      // Recheck each remaining exact match against the updated document.
      setAnalysis(previous => ({ ...previous, snapshot: transaction.doc, cards: previous.cards.filter(item => item.id !== card.id) }));
    }
    setNotice("Suggestion applied to your unsaved article.");
  }

  return (
    <aside aria-label="NewsSense AI" className={`${articlePanel} isolate self-start`}>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-xl bg-[#071B3B] px-4 py-3 text-white">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-base font-bold"><Sparkles size={18} aria-hidden="true" className="shrink-0 text-[#FF8292]" />NewsSense AI</h2>
          <p className="mt-1 text-xs text-slate-200">Your intelligent writing assistant</p>
        </div>
        <button type="button" className={`${articleButton} shrink-0 border-white/30 hover:bg-white/10 @min-[62rem]:hidden`}
          aria-expanded={expanded} aria-controls={region} onClick={() => setExpanded(value => !value)}>
          {expanded ? "Hide tools" : "Show tools"} <ChevronDown size={14} aria-hidden="true" className={`inline ${expanded ? "rotate-180" : ""}`} />
        </button>
      </div>
      <div id={region} className={`@container/writing space-y-4 p-3 sm:p-4 ${expanded ? "block" : "hidden"} @min-[62rem]:block`}>
        <div className="flex gap-2 rounded-lg bg-[#F4F8FC] p-3 text-xs leading-relaxed text-[#354B68]">
          <Info size={15} aria-hidden="true" className="mt-0.5 shrink-0 text-[#174A8B]" />
          <div>
            <h3 className="mb-1 font-semibold text-[#071B3B]">What can NewsSense AI do?</h3>
            <p>Improve your news articles with AI-powered writing suggestions. Generate engaging headlines, correct grammar, create summaries, identify suitable categories, and improve readability while maintaining your original journalistic voice.</p>
          </div>
        </div>
        <p className="text-xs leading-relaxed text-[#536782]">Selecting a tool sends the current article body to Google Gemini, an external AI service. Use only article text you are permitted to share.</p>
        <div role="group" aria-label="AI writing tools" className="grid grid-cols-2 gap-2 @min-[38rem]/writing:grid-cols-3">
          {Object.entries(newsenseTools).map(([action, tool]) => {
            const Icon = toolIcons[action];
            return (
            <button key={action} type="button" aria-disabled={pending || busy || !editor} onClick={() => void analyze(action)}
              aria-label={tool.name} title={tool.description} className={`${articleButton} flex min-h-[76px] min-w-0 flex-col items-center justify-center gap-2 p-2 text-center text-xs leading-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#174A8B] ${analysis?.action === action ? "border-[#E7192D] bg-red-50" : "bg-[#F8FAFD]"}`}>
              <Icon size={19} aria-hidden="true" className="shrink-0 text-[#174A8B]" />
              <span>{tool.name}</span>
            </button>
          );})}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={articleButton} onClick={() => goTo(editor?.view.dom)}>Back to Editor</button>
          {analysis && <button type="button" className={articleButton} onClick={() => goTo(resultsHeading.current)}>View AI Results</button>}
        </div>
        <p className="sr-only" role="status">{analysis ? "AI results are ready. Select View AI Results to review them." : ""}</p>
        <section aria-label="AI results" aria-busy={pending} className="space-y-3 rounded-lg border border-[#E0E8F2] p-3 [overflow-wrap:anywhere]">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-[#EDF3F9] px-3 py-2">
            <h3 ref={resultsHeading} tabIndex={-1} className="rounded text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#174A8B]">AI results</h3>
            {(analysis || failure) && <button type="button" className={articleButton} onClick={() => {
              setFailure(null); setAnalysis(null); setNotice("");
            }}>Clear Results</button>}
          </div>
          {pending && <p role="status" className="flex items-center gap-2 text-sm"><LoaderCircle size={15} aria-hidden="true" className="motion-safe:animate-spin" />Analyzing article…</p>}
          {failure && <div className="space-y-2">
            <p role="alert" className="text-sm text-[#8F0628]">{failure.message}</p>
            {failure.action && <button type="button" disabled={busy} className={articleButton} onClick={() => void analyze(failure.action)}>Retry</button>}
          </div>}
          {notice && <p role="status" className="text-xs text-[#354B68]">{notice}</p>}
          {!pending && !failure && !analysis && !notice && <p className="text-sm text-[#536782]">{emptyMessage}</p>}
          {analysis && <div className="space-y-2">
            {stale && <p role="status" className="rounded bg-amber-50 p-2 text-xs text-amber-900">These suggestions are outdated. Run the tool again for the current article.</p>}
            {!analysis.cards.length && <p className="text-sm text-[#536782]">{analysis.insufficientHeadlineEvidence
              ? "There is not enough source information for three grounded headlines." : "No suggestions to review."}</p>}
            {analysis.cards.map(card => {
              const range = card.original && !stale && correctionRange(document, card.original, card.replacement);
              return <article key={card.id} className="space-y-2 rounded-lg bg-[#F4F8FC] p-3 text-sm">
                <h4 className="font-semibold leading-5">{card.title}</h4>
                {card.original && <div className="space-y-1 text-xs">
                  <p><strong>Original</strong> {card.original}</p>
                  <p><strong>Correction</strong> {card.replacement}</p>
                  {!stale && !range && <p>Review this correction manually. It may affect part of a word, formatting, or quoted text.</p>}
                </div>}
                {card.text && <p>{card.text}</p>}
                {card.example && <p className="text-xs"><strong>Example</strong> {card.example}</p>}
                <div className="flex flex-wrap gap-2">
                  {card.label && <button type="button" className={`${articleButton} bg-[#E7192D] text-white hover:bg-[#B91224]`} disabled={Boolean(busy || stale || (card.original && !range))}
                    onClick={() => apply(card)}>{card.label}</button>}
                  <button type="button" className={articleButton} onClick={() => dismiss(card.id)}>Dismiss</button>
                </div>
              </article>;
            })}
          </div>}
          {analysis && <button type="button" className={articleButton} onClick={() => goTo(editor?.view.dom)}>Return to Article Editor</button>}
        </section>
        <p className="text-xs leading-relaxed text-[#536782]">AI-generated suggestions may contain inaccuracies. Review and verify all suggestions against your original article before applying them.</p>
      </div>
    </aside>
  );
}
