"use client";


import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import ArticleList, { ArticleTable } from "./ArticleList";
import { articleButton, articlePanel, primaryArticleButton } from "./article-ui";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faNewspaper,
  faGaugeHigh,
  faFileLines,
  faPen,
  faClock,
  faPaperPlane,
  faRotateLeft,
  faCircleCheck,
  faBars,
  faXmark,
  faArrowRight,
  faArrowRightFromBracket,
  faRobot,
  faMessage,
  faPlus,
  faShieldHalved
} from "@fortawesome/free-solid-svg-icons";

const menuItems = [
  { label: "Dashboard", icon: faGaugeHigh },
  { label: "My Articles", icon: faFileLines },
  { label: "Create Article", icon: faPen },
  { label: "Drafts", icon: faClock },
  { label: "Submitted for Review", icon: faPaperPlane },
  { label: "Returned for Revision", icon: faRotateLeft },
  { label: "Published", icon: faCircleCheck },
];

const ArticleEditor = dynamic(() => import("./ArticleEditor"), { loading: () => <p role="status">Loading editor…</p> });

const statusMenus = {
  Drafts: "draft",
  "Submitted for Review": "pending_review",
  "Returned for Revision": "changes_requested",
  Published: "published",
};
const metrics = [
  ["Total Articles", "total", faFileLines, "bg-blue-50 text-blue-700"],
  ["Draft Articles", "draft", faPen, "bg-blue-50 text-blue-700"],
  ["Pending Review", "pending_review", faClock, "bg-amber-50 text-amber-700"],
  ["Approved Articles", "approved", faCircleCheck, "bg-emerald-50 text-emerald-700"],
  ["Published Articles", "published", faNewspaper, "bg-emerald-50 text-emerald-700"],
  ["Changes Requested", "changes_requested", faRotateLeft, "bg-red-50 text-red-700"],
  ["Rejected Articles", "rejected", faXmark, "bg-red-50 text-red-700"],
];

function JournalistDashboard({ year }) {
  const router = useRouter();
  const [activeMenu, setActiveMenu] = useState("Dashboard");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [headerSearch, setHeaderSearch] = useState("");
  const [listSearch, setListSearch] = useState("");
  const [notice, setNotice] = useState("");
  const [openArticle, setOpenArticle] = useState(null);
  const [busy, setBusy] = useState(false);
  const [overview, setOverview] = useState(null);
  const [overviewError, setOverviewError] = useState("");
  const [overviewReload, setOverviewReload] = useState(0);

  const endSession = useCallback(() => {
    sessionStorage.removeItem("journalistToken");
    sessionStorage.removeItem("adminToken");
    router.replace("/login");
    router.refresh();
  }, [router]);

  const request = useCallback(async (path, { method = "GET", body, signal, headers } = {}) => {
    const token = sessionStorage.getItem("journalistToken");
    if (!token) {
      endSession();
      throw Object.assign(new Error("Please sign in to continue."), { status: 401 });
    }
    let response;
    try {
      response = await fetch(path, {
        method, signal, cache: "no-store",
        headers: { ...headers, Authorization: `Bearer ${token}`, ...(body && { "Content-Type": "application/json" }) },
        body: body && JSON.stringify(body),
      });
    } catch (error) {
      if (error.name === "AbortError") throw error;
      throw new Error("The article service could not be reached. Please try again.");
    }
    if (response.status === 401) {
      endSession();
      throw Object.assign(new Error("Your session has expired. Please sign in again."), { status: 401 });
    }
    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload) {
      throw Object.assign(new Error(payload?.message || "Could not complete the article request."), { status: response.status });
    }
    return payload;
  }, [endSession]);

  useEffect(() => {
    if (activeMenu !== "Dashboard") return;
    const controller = new AbortController();
    const states = metrics.slice(1).map(([, status]) => status);
    const feedbackStates = ["changes_requested", "rejected", "approved", "published"];
    Promise.all([
      request("/api/articles?limit=6", { signal: controller.signal }),
      ...states.map(status => request(
        `/api/articles?limit=${feedbackStates.includes(status) ? "3&sort=updated" : "1"}&status=${status}`,
        { signal: controller.signal },
      )),
    ]).then(([recent, ...counts]) => {
      if (controller.signal.aborted) return;
      const values = Object.fromEntries(states.map((status, index) => [status, counts[index].pagination.total]));
      values.total = recent.pagination.total;
      setOverview({
        values,
        recent: recent.articles,
        feedback: counts.flatMap(({ articles }, index) => feedbackStates.includes(states[index]) ? articles : [])
          .filter(article => article.adminFeedback).sort((left, right) => right.updatedAt.localeCompare(left.updatedAt)).slice(0, 3),
      });
    }).catch(error => { if (!controller.signal.aborted) setOverviewError(error.message); });
    return () => controller.abort();
  }, [activeMenu, overviewReload, request]);

  async function handleLogout() {
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error();
    } catch {
      setNotice("Unable to log out. Please try again.");
      return;
    }
    endSession();
  }

  function handleMenuClick(label, search = "") {
    if (busy) return;
    setActiveMenu(label);
    setMobileMenuOpen(false);
    setOpenArticle(null);
    setListSearch(search);
    if (label === "Dashboard") {
      setOverview(null);
      setOverviewError("");
      setOverviewReload(value => value + 1);
    }
  }

  function handleOpen(id) {
    setOpenArticle(id);
    setActiveMenu("Article");
  }

  const sidebar = (
    <div className="flex h-full flex-col bg-white">
      <div className="border-b border-[#E0E8F2] px-5 py-5">
        <Link href="/" className="flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-md bg-[#071B3B] text-white">
            <FontAwesomeIcon icon={faNewspaper} />
          </span>
          <span className="text-lg font-extrabold tracking-tight text-[#071B3B]">
            DAILY <span className="text-[#E7192D]">BRIEF</span>
          </span>
        </Link>
        <p className="ml-11 mt-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#7185A2]">
          Journalist Workspace
        </p>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-5">
        {menuItems.map((item) => (
          <button
            key={item.label}
            onClick={() => handleMenuClick(item.label)}
            disabled={busy}
            aria-current={activeMenu === item.label ? "page" : undefined}
            className={`flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm transition ${
              activeMenu === item.label
                ? "bg-red-50 font-semibold text-[#E7192D]"
                : "text-[#304867] hover:bg-[#F4F8FC] hover:text-[#071B3B]"
            }`}
          >
            <FontAwesomeIcon icon={item.icon} className="w-4" />
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      <div className="border-t border-[#E0E8F2] p-4">
        <div className="rounded-lg bg-[#F4F8FC] p-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#071B3B] text-xs font-bold text-white">
              JR
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[#071B3B]">
                Journalist
              </p>
              <p className="text-xs text-[#7185A2]">News Contributor</p>
            </div>
          </div>

          <button
            onClick={handleLogout}
            disabled={busy}
            className="mt-3 flex w-full items-center gap-2 rounded-md px-2 py-2 text-sm text-[#8F0628] hover:bg-red-50"
          >
            <FontAwesomeIcon icon={faArrowRightFromBracket} />
            Logout
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F4F8FC] text-[#071B3B]">
      {/* Top navigation */}
      <header className="sticky top-0 z-30 flex h-[68px] items-center justify-between border-b border-white/10 bg-[#071B3B] px-4 text-white shadow-sm sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setMobileMenuOpen(true)}
            className="rounded-md p-2 hover:bg-white/10 lg:hidden"
            aria-label="Open sidebar"
          >
            <FontAwesomeIcon icon={faBars} />
          </button>

          <Link href="/" className="flex items-center gap-2">
            <FontAwesomeIcon icon={faNewspaper} className="text-2xl text-[#E7192D]" />
            <span className="text-lg font-extrabold tracking-tight sm:text-xl">
              DAILY <span className="text-[#E7192D]">BRIEF</span>
            </span>
          </Link>
          <span className="hidden rounded bg-white/10 px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-gray-300 sm:inline-block">
            Journalist
          </span>
        </div>

        <div className="flex items-center gap-3 sm:gap-5">
          <form className="hidden items-center gap-2 rounded-full bg-white/10 px-3 py-2 md:flex" onSubmit={event => {
            event.preventDefault();
            handleMenuClick("My Articles", headerSearch.trim());
          }}>
            <input aria-label="Quick article search" value={headerSearch} onChange={event => setHeaderSearch(event.target.value)}
              placeholder="Search my articles..." maxLength={100} disabled={busy}
              className="w-36 bg-transparent text-xs text-white outline-none placeholder:text-gray-300 lg:w-48" />
            <button type="submit" disabled={busy} aria-label="Search my articles" className="text-xs text-white">
              <FontAwesomeIcon icon={faArrowRight} />
            </button>
          </form>

          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#DCE6F1] text-xs font-bold text-[#071B3B]">
            JR
          </div>
        </div>
      </header>

      <div className="flex min-h-[calc(100vh-68px)]">
        {/* Desktop sidebar */}
        <aside className="hidden w-64 shrink-0 border-r border-[#E0E8F2] lg:block">
          <div className="sticky top-[68px] h-[calc(100vh-68px)]">
            {sidebar}
          </div>
        </aside>

        {/* Mobile sidebar */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <button
              className="absolute inset-0 bg-[#071B3B]/50"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close sidebar overlay"
            />
            <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] shadow-xl">
              <div className="flex items-center justify-end border-b border-[#E0E8F2] p-2">
                <button
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded p-2 text-[#071B3B] hover:bg-[#F4F8FC]"
                  aria-label="Close sidebar"
                >
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              </div>
              {sidebar}
            </aside>
          </div>
        )}

        {/* Dashboard content */}
        <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-[0.15em] text-[#E7192D]">Journalist Workspace</p>
              <h1 className="text-2xl font-bold sm:text-3xl" style={{ fontFamily: "Georgia, serif" }}>
                {activeMenu === "Dashboard" ? "Good morning, Journalist" : activeMenu === "Article" ? "Article details" : activeMenu}
              </h1>
              {activeMenu === "Dashboard" && <p className="mt-2 text-sm leading-6 text-[#536782]">Here&apos;s an overview of your articles and submissions.</p>}
            </div>
            {!["Create Article", "Article"].includes(activeMenu) && (
              <button onClick={() => handleMenuClick("Create Article")} className={primaryArticleButton}>
                <FontAwesomeIcon icon={faPlus} className="mr-2" /> Create New Article
              </button>
            )}
          </div>

          {notice && (
            <div className="mb-5 flex items-start justify-between gap-4 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
              <p role="status">{notice}</p>
              <button onClick={() => setNotice("")} aria-label="Dismiss message"><FontAwesomeIcon icon={faXmark} /></button>
            </div>
          )}

          {["Create Article", "Article"].includes(activeMenu) && (
            <ArticleEditor key={openArticle || "new"} id={openArticle} request={request} onChanged={setNotice}
              onBack={() => handleMenuClick("My Articles")} onBusy={setBusy} />
          )}
          {!["Dashboard", "Create Article", "Article"].includes(activeMenu) && (
            <ArticleList key={`${activeMenu}:${listSearch}`} request={request} initialStatus={statusMenus[activeMenu] || ""}
              initialSearch={listSearch} onOpen={handleOpen} onChanged={setNotice} />
          )}

          {activeMenu === "Dashboard" && <>
            {overviewError && <div role="alert" className="mb-5 rounded-lg bg-red-50 p-4 text-sm text-[#8F0628]">
              {overviewError} <button className="ml-2 font-semibold underline" onClick={() => handleMenuClick("Dashboard")}>Reload overview</button>
            </div>}
            {!overview && !overviewError && <p role="status" className="mb-5 text-sm">Loading article overview…</p>}
            <section aria-label="Article statistics" className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {metrics.map(([label, key, icon, colors]) => (
                <div key={key} className={`${articlePanel} p-5`}>
                  <div className="flex items-start justify-between">
                    <div>
                      <h2 className="text-sm font-medium text-[#536782]">{label}</h2>
                      <p className="mt-3 text-3xl font-bold tracking-tight">{overview?.values[key] ?? "—"}</p>
                    </div>
                    <span className={`flex h-11 w-11 items-center justify-center rounded-lg ${colors}`}>
                      <FontAwesomeIcon icon={icon} className="text-lg" />
                    </span>
                  </div>
                </div>
              ))}
            </section>

            <div className="grid grid-cols-1 items-start gap-6 2xl:grid-cols-[minmax(0,1.8fr)_minmax(280px,0.85fr)]">
              <section className={`${articlePanel} overflow-hidden`}>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E0E8F2] p-5">
                  <h2 className="text-lg font-bold" style={{ fontFamily: "Georgia, serif" }}>My Recent Articles</h2>
                  <button onClick={() => handleMenuClick("My Articles")} className={articleButton}>View All <FontAwesomeIcon icon={faArrowRight} /></button>
                </div>
                {overview && (overview.recent.length ? <ArticleTable articles={overview.recent} onOpen={handleOpen} />
                  : <p className="p-5 text-sm text-[#536782]">You haven&apos;t created any articles yet.</p>)}
              </section>

              <div className="space-y-6">
                <section className={`${articlePanel} p-5`}>
                  <h2 className="font-bold" style={{ fontFamily: "Georgia, serif" }}>
                    <FontAwesomeIcon icon={faMessage} className="mr-2" />Editorial Feedback
                  </h2>
                  {overview && (overview.feedback.length ? (
                    <ul className="mt-3 space-y-3">
                      {overview.feedback.map(article => <li key={article.id}>
                        <button onClick={() => handleOpen(article.id)} className="text-left text-sm font-semibold hover:underline [overflow-wrap:anywhere]">{article.title}</button>
                        <p className="mt-1 line-clamp-3 text-xs leading-5 text-[#536782] [overflow-wrap:anywhere]">{article.adminFeedback}</p>
                      </li>)}
                    </ul>
                  ) : <p className="mt-3 text-sm text-[#536782]">No recent editorial feedback.</p>)}
                  <button onClick={() => handleMenuClick("Returned for Revision")} className={`mt-4 w-full ${articleButton}`}>View Feedback</button>
                </section>

              {/* NewsSense assistant */}
              <section className="rounded-xl border border-[#E0E8F2] bg-white p-5 shadow-sm">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#071B3B] text-white">
                    <FontAwesomeIcon icon={faRobot} className="text-lg" />
                  </span>
                  <div>
                    <h2 className="font-bold" style={{ fontFamily: "Georgia, serif" }}>
                      NewsSense Assistant
                    </h2>
                    <p className="mt-1 text-xs text-[#7185A2]">
                      Your AI writing assistant
                    </p>
                  </div>
                </div>

                <p className="mt-4 text-xs leading-5 text-[#536782]">
                  Improve your drafts, refine article structure and prepare clear, reader-friendly news stories.
                </p>

                <div className="mt-4 space-y-3">
                  <div className="flex items-start gap-3 rounded-lg bg-[#F4F8FC] p-3">
                    <FontAwesomeIcon icon={faNewspaper} className="mt-1 text-[#174A8B]" />
                    <div>
                      <p className="text-xs font-semibold">Generate News</p>
                      <p className="mt-1 text-[11px] leading-5 text-[#7185A2]">
                        Prepare a draft using reliable source references.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 rounded-lg bg-[#F4F8FC] p-3">
                    <FontAwesomeIcon icon={faShieldHalved} className="mt-1 text-[#174A8B]" />
                    <div>
                      <p className="text-xs font-semibold">Check Sources</p>
                      <p className="mt-1 text-[11px] leading-5 text-[#7185A2]">
                        Review facts and references before submission.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 rounded-lg bg-[#F4F8FC] p-3">
                    <FontAwesomeIcon icon={faPen} className="mt-1 text-[#174A8B]" />
                    <div>
                      <p className="text-xs font-semibold">Get Writing Help</p>
                      <p className="mt-1 text-[11px] leading-5 text-[#7185A2]">
                        Improve clarity, tone and article structure.
                      </p>
                    </div>
                  </div>
                </div>

                <button
                  onClick={() =>
                    setNotice("NewsSense tools will be connected after the article workflow is implemented.")
                  }
                  className="mt-5 w-full rounded-lg border border-[#E7192D] px-4 py-3 text-xs font-semibold text-[#E7192D] transition hover:bg-[#E7192D] hover:text-white"
                >
                  Open NewsSense <FontAwesomeIcon icon={faArrowRight} className="ml-2" />
                </button>
              </section>
            </div>
          </div>

          </>}

          <footer className="mt-8 border-t border-[#E0E8F2] py-5 text-center text-xs text-[#7185A2]">
            © {year} Daily Brief. Journalist Workspace.
          </footer>
        </main>
      </div>
    </div>
  );
}

export default JournalistDashboard;
