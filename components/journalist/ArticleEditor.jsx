"use client";

import { useEffect, useRef, useState } from "react";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { ARTICLE_CATEGORIES, ARTICLE_LIMITS, EDITABLE_STATUSES, validImage, validWebUrl } from "@/lib/article-fields";
import { articleButton, articleField, articlePanel, articleStatusLabels, primaryArticleButton } from "./article-ui";
import NewsSensePanel from "./NewsSensePanel";
import { dashboardAction, dashboardActionFocus } from "@/components/layout/dashboard-ui";

const empty = { title: "", summary: "", category: "", featuredImage: "", imageAttribution: "" };
const extensions = [StarterKit.configure({
  heading: { levels: [1, 2, 3] },
  blockquote: false, code: false, codeBlock: false, horizontalRule: false, strike: false, underline: false,
  link: { openOnClick: false, autolink: false, linkOnPaste: false, isAllowedUri: validWebUrl },
})];

const contentStyle = "min-h-64 px-4 py-3 outline-none [overflow-wrap:anywhere] [&_p]:mb-3 [&_h1]:mb-3 [&_h1]:text-2xl [&_h1]:font-bold [&_h2]:mb-2 [&_h2]:text-xl [&_h2]:font-bold [&_h3]:mb-2 [&_h3]:text-lg [&_h3]:font-bold [&_ul]:mb-3 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:mb-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_a]:text-[#174A8B] [&_a]:underline";
const contentEditorProps = { attributes: { class: contentStyle, "aria-label": "Article content", role: "textbox", "aria-multiline": "true" } };

export default function ArticleEditor({ id, request, onBack, onChanged, onBusy }) {
  const [detail, setDetail] = useState({ article: null, loading: Boolean(id), error: "" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    request(`/api/articles/${id}`, { signal: controller.signal }).then(({ article }) => {
      if (!controller.signal.aborted) setDetail({ article, loading: false, error: "" });
    }).catch(error => {
      if (!controller.signal.aborted) setDetail({ article: null, loading: false, error: error.message });
    });
    return () => controller.abort();
  }, [attempt, id, request]);

  return (
    <section className="min-w-0 @container" aria-label="Article editor">
      {detail.loading ? <p className={`${articlePanel} p-4 sm:p-6`} role="status">Loading article…</p> : detail.error ? (
        <div role="alert" className={`${articlePanel} space-y-3 p-4 text-[#8F0628] sm:p-6`}>
          <p>{detail.error}</p>
          <button type="button" className={articleButton} onClick={() => {
            setDetail({ article: null, loading: true, error: "" });
            setAttempt(value => value + 1);
          }}>Reload article</button>
          <button type="button" className={`ml-2 ${articleButton}`} onClick={onBack}>Back to articles</button>
        </div>
      ) : <EditorForm initial={detail.article} request={request} onBack={onBack} onChanged={onChanged} onBusy={onBusy} />}
    </section>
  );
}

function EditorForm({ initial, request, onBack, onChanged, onBusy }) {
  const [article, setArticle] = useState(initial);
  const [values, setValues] = useState(() => Object.fromEntries(Object.keys(empty).map(key => [key, initial?.[key] || ""])));
  const [preview, setPreview] = useState(initial?.featuredImage || "");
  const [previewFailed, setPreviewFailed] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const current = useRef(initial);
  const key = useRef(null);
  const editable = !article || EDITABLE_STATUSES.includes(article.status);
  const editor = useEditor({
    extensions,
    content: initial?.content || "",
    immediatelyRender: false,
    editable,
    editorProps: contentEditorProps,
  });
  const controls = useEditorState({
    editor,
    selector: ({ editor: instance }) => instance && ({
      words: instance.getText({ blockSeparator: " " }).trim().match(/\S+/g)?.length || 0,
      paragraph: instance.isActive("paragraph"), h1: instance.isActive("heading", { level: 1 }),
      h2: instance.isActive("heading", { level: 2 }), h3: instance.isActive("heading", { level: 3 }),
      bold: instance.isActive("bold"), italic: instance.isActive("italic"),
      bullet: instance.isActive("bulletList"), numbered: instance.isActive("orderedList"),
      link: instance.isActive("link"), undo: instance.can().undo(), redo: instance.can().redo(),
    }),
  });
  const document = useEditorState({ editor, selector: ({ editor: instance }) => instance?.state.doc, equalityFn: Object.is });
  useEffect(() => { editor?.setEditable(editable && !busy, false); }, [busy, editable, editor]);

  function updateValue(name, value) {
    setValues(previous => ({ ...previous, [name]: value }));
  }

  function updateField(event) {
    const { name, value } = event.target;
    updateValue(name, value);
    if (name === "featuredImage") {
      setPreview("");
      setPreviewFailed(false);
    }
  }

  function previewImage() {
    const url = values.featuredImage.trim();
    setPreviewFailed(false);
    if (!validImage(url)) {
      setError("Use an HTTP(S) image URL without credentials or a local image path.");
      return;
    }
    setError("");
    setPreview(url);
  }

  function checkValues() {
    const data = Object.fromEntries(Object.entries(values).map(([name, value]) => [name, value.trim()]));
    for (const [name, label] of [["title", "Title"], ["summary", "Summary"]]) {
      const { min, max } = ARTICLE_LIMITS[name];
      if (data[name].length < min || data[name].length > max) throw new Error(`${label} must be ${min}–${max} characters.`);
    }
    if (!ARTICLE_CATEGORIES.includes(data.category)) throw new Error("Choose an article category.");
    data.content = editor.getHTML();
    const { min, max } = ARTICLE_LIMITS.content;
    const visible = editor.getText({ blockSeparator: " " }).replace(/\s+/g, " ").trim();
    if (visible.length < min || data.content.length > max) throw new Error(`Article content needs at least ${min} visible characters and must fit within ${max} characters of HTML.`);
    if (!validImage(data.featuredImage) || data.featuredImage.length > ARTICLE_LIMITS.featuredImage.max) {
      throw new Error("Enter a valid HTTP(S) image URL without credentials or use a local image path.");
    }
    if (data.imageAttribution.length > ARTICLE_LIMITS.imageAttribution.max) throw new Error("Image attribution cannot exceed 500 characters.");
    return data;
  }

  async function verifyNewImage(url) {
    if (!url || url === current.current?.featuredImage) return;
    const check = new Image();
    check.referrerPolicy = "no-referrer";
    let timeout;
    try {
      await new Promise((resolve, reject) => {
        const fail = () => reject(new Error("The featured image could not be loaded. Check the URL and try again."));
        timeout = setTimeout(fail, 5000);
        check.onload = resolve;
        check.onerror = fail;
        check.src = url;
      });
    } finally {
      clearTimeout(timeout);
      check.onload = null;
      check.onerror = null;
    }
  }

  function record(saved) {
    current.current = saved;
    setArticle(saved);
    return saved;
  }

  async function save(data) {
    if (current.current) {
      const result = await request(`/api/articles/${current.current.id}`, { method: "PATCH", body: data });
      return record(result.article);
    }
    key.current ||= Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, "0")).join("");
    const result = await request("/api/articles", { method: "POST", body: data, headers: { "Idempotency-Key": key.current } });
    record(result.article);
    if (result.replayed && EDITABLE_STATUSES.includes(result.article.status)) {
      const updated = await request(`/api/articles/${result.article.id}`, { method: "PATCH", body: data });
      return record(updated.article);
    }
    return result.article;
  }

  async function persist(submit) {
    if (!editor || !editable || lock.current) return;
    lock.current = true;
    setError("");
    setBusy(true);
    onBusy(true);
    try {
      const data = checkValues();
      await verifyNewImage(data.featuredImage);
      const saved = await save(data);
      onChanged(saved.status === "draft" ? "Draft saved." : "Article saved.");
      if (!submit || !EDITABLE_STATUSES.includes(saved.status)) return;
      if (!window.confirm("Submit this article for review? Editing will be unavailable while it is under review.")) return;
      try {
        const result = await request(`/api/articles/${saved.id}/submit`, { method: "POST" });
        record(result.article);
      } catch (failure) {
        // A committed submission can outlive a dropped response. Refresh its status.
        if (failure.status === 401) throw failure;
        const latest = await request(`/api/articles/${saved.id}`).catch(() => null);
        if (latest) record(latest.article);
        if (latest?.article.status !== "pending_review") throw failure;
      }
      onChanged("Article submitted for review.");
    } catch (failure) {
      if (failure.status === 409 && current.current) {
        const latest = await request(`/api/articles/${current.current.id}`).catch(() => null);
        if (latest && !EDITABLE_STATUSES.includes(latest.article.status)) record(latest.article);
      }
      setError(failure.message);
    } finally {
      lock.current = false;
      setBusy(false);
      onBusy(false);
    }
  }

  function editLink() {
    const previous = editor.getAttributes("link").href || "";
    const url = window.prompt("Enter an HTTP(S) link. Leave it empty to remove the link.", previous)?.trim();
    if (url === undefined) return;
    if (url && !validWebUrl(url)) { setError("Enter an HTTP(S) link without credentials."); return; }
    setError("");
    const command = editor.chain().focus().extendMarkRange("link");
    if (url) command.setLink({ href: url }).run();
    else command.unsetLink().run();
  }

  const formatting = editor && [
    ["Paragraph", "paragraph", () => editor.chain().focus().setParagraph().run()],
    ...[1, 2, 3].map(level => [`Heading ${level}`, `h${level}`, () => editor.chain().focus().toggleHeading({ level }).run()]),
    ["Bold", "bold", () => editor.chain().focus().toggleBold().run()],
    ["Italic", "italic", () => editor.chain().focus().toggleItalic().run()],
    ["Bullet list", "bullet", () => editor.chain().focus().toggleBulletList().run()],
    ["Numbered list", "numbered", () => editor.chain().focus().toggleOrderedList().run()],
    ["Link", "link", editLink],
    ["Undo", "undo", () => editor.chain().focus().undo().run()],
    ["Redo", "redo", () => editor.chain().focus().redo().run()],
  ];

  return (
    <div className={`grid min-w-0 gap-4 ${editable ? "@min-[62rem]:grid-cols-[minmax(0,65fr)_minmax(0,35fr)]" : ""}`}>
    <form className={`${articlePanel} space-y-5 p-4 sm:p-6`} noValidate onSubmit={event => { event.preventDefault(); void persist(false); }}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" className={articleButton} disabled={busy} onClick={onBack}>Back to articles</button>
        {article && <p className="text-sm font-semibold" aria-label="Article status">{articleStatusLabels[article.status]}</p>}
      </div>
      {!editable && <p className="rounded-lg bg-[#F4F8FC] p-3 text-sm">This article is read-only.</p>}
      {article?.adminFeedback && <aside className="rounded-lg border border-amber-200 bg-amber-50 p-4">
        <h2 className="text-sm font-semibold">{article.status === "rejected" ? "Rejection reason" : "Editorial feedback"}</h2>
        <p className="mt-1 whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{article.adminFeedback}</p>
      </aside>}
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-[#8F0628]">{error}</p>}
      <fieldset disabled={!editable || busy} className="min-w-0 space-y-4">
        <label className="block text-sm font-semibold">Article title
          <input name="title" className={articleField} required maxLength={ARTICLE_LIMITS.title.max} value={values.title} onChange={updateField} />
        </label>
        <label className="block text-sm font-semibold">Short summary
          <textarea name="summary" className={articleField} rows={3} required maxLength={ARTICLE_LIMITS.summary.max} value={values.summary} onChange={updateField} />
        </label>
        <label className="block text-sm font-semibold">Category
          <select name="category" className={articleField} required value={values.category} onChange={updateField}>
            <option value="">Choose a category</option>
            {ARTICLE_CATEGORIES.map(category => <option key={category}>{category}</option>)}
          </select>
        </label>
        <div className="flex flex-wrap items-end gap-2">
          <label className="min-w-0 flex-1 text-sm font-semibold">Featured image URL
            <input name="featuredImage" inputMode="url" className={articleField} value={values.featuredImage} maxLength={ARTICLE_LIMITS.featuredImage.max} onChange={updateField} />
          </label>
          {editable && <button type="button" className={dashboardAction} onClick={previewImage}>Preview image</button>}
        </div>
        {preview && !previewFailed && validImage(preview) && (
          // Arbitrary external images are loaded directly in the browser, never proxied through Next.js.
          <img key={preview} src={preview} referrerPolicy="no-referrer" alt="Featured image preview" className="max-h-64 max-w-full rounded-lg object-contain" onError={() => setPreviewFailed(true)} />
        )}
        {previewFailed && <p role="alert" className="text-sm text-[#8F0628]">The featured image could not be displayed. Check the URL.</p>}
        <label className="block text-sm font-semibold">Image attribution
          <input name="imageAttribution" className={articleField} value={values.imageAttribution} maxLength={ARTICLE_LIMITS.imageAttribution.max} onChange={updateField} />
        </label>
      </fieldset>
      <div>
        <h2 className="mb-1 text-sm font-semibold">Article content</h2>
        <div className="rounded-lg border border-[#B8C7DB] focus-within:ring-2 focus-within:ring-[#174A8B]">
          {editable && formatting && <div role="group" aria-label="Formatting" className="flex flex-wrap gap-1 border-b border-[#E0E8F2] bg-[#F8FAFD] p-2">
            {formatting.map(([label, name, action]) => {
              const history = name === "undo" || name === "redo";
              return <button key={name} type="button" disabled={busy || (history && !controls?.[name])}
                aria-pressed={history ? undefined : Boolean(controls?.[name])}
                onMouseDown={event => event.preventDefault()} onClick={action}
                className={`${articleButton} min-h-11 px-2 text-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#174A8B] aria-pressed:bg-blue-100 sm:min-h-9`}>{label}</button>;
            })}
          </div>}
          <EditorContent editor={editor} />
        </div>
        <p className="mt-2 text-right text-xs text-[#536782]">{controls?.words || 0} words</p>
      </div>
      {editable && <div className="flex flex-wrap gap-3">
        <button type="submit" className={dashboardAction} disabled={busy || !editor}>{busy ? "Saving…" : article?.status === "changes_requested" ? "Save Changes" : "Save Draft"}</button>
        <button type="button" className={`${primaryArticleButton} ${dashboardActionFocus}`} disabled={busy || !editor} onClick={() => void persist(true)}>Submit for Review</button>
      </div>}
    </form>
    {editable && <NewsSensePanel editor={editor} document={document} values={values} articleId={article?.id}
      request={request} busy={busy} updateValue={updateValue} />}
    </div>
  );
}
