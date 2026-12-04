"use client";


import { useCallback, useEffect, useState } from "react";
import { AdminArticleList, AdminArticleOverview, AdminArticleReview } from "./AdminArticles";
import AdminNewsletter from "./AdminNewsletter";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faNewspaper,
  faGaugeHigh,
  faFileLines,
  faRobot,
  faCircleCheck,
  faUsers,
  faLayerGroup,
  faEnvelope,
  faGear,
  faBars,
  faXmark,
  faMagnifyingGlass,
  faArrowRightFromBracket,
  faClock,
  faUserPlus,
  faSearch,
  faRefresh
} from "@fortawesome/free-solid-svg-icons";

const menuItems = [
  { label: "Dashboard", icon: faGaugeHigh, path: "/admin/dashboard" },
  { label: "News Submissions", icon: faFileLines, path: "/admin/submissions" },
  { label: "AI Drafts", icon: faRobot, path: "/admin/ai-drafts" },
  { label: "Published News", icon: faCircleCheck, path: "/admin/published" },
  { label: "Journalists", icon: faUsers, path: "/admin/journalists" },
  { label: "Categories", icon: faLayerGroup, path: "/admin/categories" },
  { label: "Newsletter", icon: faEnvelope, path: "/admin/subscribers" },
  { label: "NewsSense Settings", icon: faGear, path: "/admin/newssense" },
];

function AdminDashboard({ today, currentTime, year }) {
  const router = useRouter();

  const [activeMenu, setActiveMenu] = useState("Dashboard");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState("");
  const [journalists, setJournalists] = useState([]);
  const [journalistName, setJournalistName] = useState("");
  const [journalistEmail, setJournalistEmail] = useState("");
  const [showJournalistForm, setShowJournalistForm] = useState(false);
  const [journalistLoading, setJournalistLoading] = useState(false);
  const [journalistSearch, setJournalistSearch] = useState("");
  const [journalistError, setJournalistError] = useState("");

  
const API_URL = "";

const fetchJournalists = async () => {
  const token = sessionStorage.getItem("adminToken");

  if (!token) {
    setJournalistError("Please log in again as Admin.");
    return;
  }

  try {
    setJournalistLoading(true);
    setJournalistError("");

    const response = await fetch(`${API_URL}/api/journalists`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || "Failed to load journalists.");
    }

    setJournalists(data.journalists || []);
  } catch (error) {
    setJournalistError(error.message);
  } finally {
    setJournalistLoading(false);
  }
};

const handleAddJournalist = async (event) => {
  event.preventDefault();
  setJournalistError("");

  const token = sessionStorage.getItem("adminToken");

  if (!token) {
    setJournalistError("Please log in again as Admin.");
    return;
  }

  try {
    setJournalistLoading(true);

    const response = await fetch(`${API_URL}/api/journalists/invite`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        name: journalistName.trim(),
        email: journalistEmail.trim(),
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || "Could not invite journalist.");
    }

    setJournalistName("");
    setJournalistEmail("");
    setShowJournalistForm(false);

    setNotice(data.message || "Journalist invitation sent successfully.");

    await fetchJournalists();
  } catch (error) {
    setJournalistError(error.message);
  } finally {
    setJournalistLoading(false);
  }
};


  const handleLogout = async () => {
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error();
    } catch {
      setNotice("Unable to log out. Please try again.");
      return;
    }
    sessionStorage.removeItem("adminToken");
    sessionStorage.removeItem("journalistToken");
    router.replace("/login");
    router.refresh();
  };

  const [selectedArticle, setSelectedArticle] = useState(null);
  const [articleSearch, setArticleSearch] = useState("");
  const [articleRevision, setArticleRevision] = useState(0);
  const [articleAuthors, setArticleAuthors] = useState([]);
  const [authorError, setAuthorError] = useState("");
  const [authorRetry, setAuthorRetry] = useState(0);
  const editorialScreen = ["Dashboard", "News Submissions", "Published News"].includes(activeMenu);

  const articleRequest = useCallback(async (path, { method = "GET", body, signal } = {}) => {
    const token = sessionStorage.getItem("adminToken");
    let response;
    if (token) {
      try {
        response = await fetch(path, {
          method, signal, cache: "no-store",
          headers: { Authorization: `Bearer ${token}`, ...(body && { "Content-Type": "application/json" }) },
          body: body && JSON.stringify(body),
        });
      } catch (error) {
        if (error.name === "AbortError") throw error;
        throw new Error("The editorial service could not be reached. Please try again.");
      }
    }
    if (!response || response.status === 401) {
      sessionStorage.removeItem("adminToken");
      router.replace("/login");
      router.refresh();
      throw Object.assign(new Error("Please sign in again to continue."), { status: 401 });
    }
    const result = await response.json().catch(() => null);
    if (!response.ok || !result) {
      throw Object.assign(new Error(result?.message || "Could not complete this request."), { status: response.status });
    }
    return result;
  }, [router]);

  useEffect(() => {
    if (!editorialScreen) return;
    const controller = new AbortController();
    articleRequest("/api/journalists", { signal: controller.signal }).then(result => {
      if (!controller.signal.aborted) { setArticleAuthors(result.journalists); setAuthorError(""); }
    }).catch(error => { if (!controller.signal.aborted) setAuthorError(error.message); });
    return () => controller.abort();
  }, [articleRequest, authorRetry, editorialScreen]);

  function navigate(label, query = "") {
    setActiveMenu(label);
    setSelectedArticle(null);
    setArticleSearch(query);
    setMobileMenuOpen(false);
    setNotice("");
    setJournalistError("");
    setShowJournalistForm(false);
    if (label === "Journalists") void fetchJournalists();
  }

  function editorialChanged(message) {
    setNotice(`${message}.`);
    setArticleRevision(value => value + 1);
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
          Admin Workspace
        </p>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-5">
        {menuItems.map((item) => (
          <button
            key={item.label}
            onClick={() => navigate(item.label)}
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
              AD
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[#071B3B]">
                Daily Brief Admin
              </p>
              <p className="text-xs text-[#7185A2]">Administrator</p>
            </div>
          </div>

          <button
            onClick={handleLogout}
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
      {/* Top header */}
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
            <FontAwesomeIcon
              icon={faNewspaper}
              className="text-2xl text-[#E7192D]"
            />
            <span className="text-lg font-extrabold tracking-tight sm:text-xl">
              DAILY <span className="text-[#E7192D]">BRIEF</span>
            </span>
          </Link>
          <span className="hidden rounded bg-white/10 px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-gray-300 sm:inline-block">
            Admin
          </span>
        </div>

        <div className="flex items-center gap-3 sm:gap-5">
          <form className="hidden items-center gap-2 rounded-full bg-white/10 px-3 py-2 md:flex" onSubmit={event => {
            event.preventDefault();
            navigate("News Submissions", search.trim());
          }}>
            <input aria-label="Quick article title search" value={search} onChange={event => setSearch(event.target.value)}
              placeholder="Search submissions..." maxLength={100}
              className="w-36 bg-transparent text-xs text-white outline-none placeholder:text-gray-300 lg:w-48" />
            <button type="submit" aria-label="Search submissions"><FontAwesomeIcon icon={faMagnifyingGlass} className="text-xs text-white" /></button>
          </form>
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#DCE6F1] text-xs font-bold text-[#071B3B]">
            AD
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

        {/* Main content */}
        <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {/* Page heading */}
          <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-[0.15em] text-[#E7192D]">
                Administration
              </p>
              <h1 className="text-2xl font-bold sm:text-3xl" style={{ fontFamily: "Georgia, serif" }}>
                {selectedArticle ? "Article Review" : activeMenu === "Dashboard" ? "Admin Overview" : activeMenu}
              </h1>
              <p className="mt-2 text-sm leading-6 text-[#7185A2]">
                {activeMenu === "Dashboard" && !selectedArticle && "Manage submissions and track editorial activity."}
              </p>
            </div>

            <div className="flex items-center gap-3 rounded-lg border border-[#E0E8F2] bg-white px-4 py-3 shadow-sm">
              <FontAwesomeIcon icon={faClock} className="text-[#7185A2]" />
              <div>
                <p className="text-xs font-semibold">{today}</p>
                <p className="text-xs text-[#7185A2]">
                  {currentTime}
                </p>
              </div>
            </div>
          </div>

          {notice && (
            <div className="mb-5 flex items-start justify-between gap-4 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
              <p role="status">{notice}</p>
              <button
                onClick={() => setNotice("")}
                className="shrink-0 font-semibold"
                aria-label="Dismiss message"
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>
          )}

          
{activeMenu === "Journalists" ? (
  <section className="space-y-6">
    {/* Journalist page heading */}
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
      <div>
        <h2 className="text-2xl font-bold">
          Journalist Management
        </h2>
        <p className="mt-2 text-sm text-[#7185A2]">
          Create journalist accounts and manage invitations.
        </p>
      </div>

      <button
        onClick={() => {
          setShowJournalistForm(!showJournalistForm);
          setJournalistError("");
        }}
        className="flex items-center justify-center gap-2 rounded-lg bg-[#E7192D] px-4 py-3 text-sm font-semibold text-white hover:bg-[#C91527]"
      >
        <FontAwesomeIcon icon={faUserPlus} />
        Add Journalist
      </button>
    </div>

    {/* Add journalist form */}
    {showJournalistForm && (
      <form
        onSubmit={handleAddJournalist}
        className="rounded-xl border border-[#E0E8F2] bg-white p-5 shadow-sm"
      >
        <h3 className="mb-4 text-lg font-bold">
          Invite a Journalist
        </h3>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label
              htmlFor="journalistName"
              className="mb-2 block text-sm font-medium"
            >
              Full Name
            </label>
            <input
              id="journalistName"
              type="text"
              required
              maxLength={100}
              value={journalistName}
              onChange={(event) => setJournalistName(event.target.value)}
              placeholder="Enter journalist's name"
              className="w-full rounded-lg border border-[#DCE6F1] px-4 py-3 text-sm outline-none focus:border-[#071B3B]"
            />
          </div>

          <div>
            <label
              htmlFor="journalistEmail"
              className="mb-2 block text-sm font-medium"
            >
              Email Address
            </label>
            <input
              id="journalistEmail"
              type="email"
              required
              maxLength={254}
              value={journalistEmail}
              onChange={(event) => setJournalistEmail(event.target.value)}
              placeholder="journalist@example.com"
              className="w-full rounded-lg border border-[#DCE6F1] px-4 py-3 text-sm outline-none focus:border-[#071B3B]"
            />
          </div>
        </div>

        <p className="mt-3 text-xs leading-5 text-[#7185A2]">
          An invitation email with a secure password-setup link
          will be sent to this address.
        </p>

        <div className="mt-5 flex flex-wrap gap-3">
          <button
            type="submit"
            disabled={journalistLoading}
            className="rounded-lg bg-[#071B3B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#102B55] disabled:opacity-60"
          >
            {journalistLoading ? "Sending Invitation..." : "Send Invitation"}
          </button>

          <button
            type="button"
            onClick={() => setShowJournalistForm(false)}
            className="rounded-lg border border-[#DCE6F1] px-5 py-2.5 text-sm font-semibold hover:bg-[#F4F8FC]"
          >
            Cancel
          </button>
        </div>
      </form>
    )}

    {/* Error message */}
    {journalistError && (
      <div
        role="alert"
        className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
      >
        {journalistError}
      </div>
    )}

    {/* Search */}
    <div className="flex items-center gap-3 rounded-lg border border-[#E0E8F2] bg-white px-4 py-3">
      <FontAwesomeIcon
        icon={faMagnifyingGlass}
        className="text-[#7185A2]"
      />
      <input
        type="search"
        value={journalistSearch}
        onChange={(event) => setJournalistSearch(event.target.value)}
        placeholder="Search journalists by name or email..."
        className="w-full text-sm outline-none"
      />
      <button
        type="button"
        onClick={fetchJournalists}
        disabled={journalistLoading}
        className="text-sm font-semibold text-[#071B3B] hover:text-[#E7192D] disabled:opacity-50"
      >
        Refresh
      </button>
    </div>

    {/* Journalist list */}
    <div className="overflow-hidden rounded-xl border border-[#E0E8F2] bg-white shadow-sm">
      <div className="border-b border-[#E0E8F2] p-5">
        <h3 className="text-lg font-bold">Journalist Accounts</h3>
        <p className="mt-1 text-xs text-[#7185A2]">
          {journalists.length} account(s) retrieved from MongoDB
        </p>
      </div>

      {journalistLoading && journalists.length === 0 ? (
        <p className="p-6 text-sm text-[#7185A2]">
          Loading journalist accounts...
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-left">
            <thead className="bg-[#F8FAFD]">
              <tr className="text-xs uppercase tracking-wide text-[#7185A2]">
                <th className="px-5 py-4">Journalist</th>
                <th className="px-5 py-4">Email</th>
                <th className="px-5 py-4">Status</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-[#E8EEF5]">
              {journalists
                .filter((journalist) =>
                  `${journalist.name} ${journalist.email}`
                    .toLowerCase()
                    .includes(journalistSearch.toLowerCase())
                )
                .map((journalist) => (
                  <tr key={journalist.id} className="hover:bg-[#FBFCFE]">
                    <td className="px-5 py-4">
                      <p className="text-sm font-semibold">
                        {journalist.name}
                      </p>
                      <p className="mt-1 text-xs text-[#7185A2]">
                        Journalist
                      </p>
                    </td>

                    <td className="px-5 py-4 text-sm text-[#536782]">
                      {journalist.email}
                    </td>

                    <td className="px-5 py-4">
                      <span
                        className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
                          journalist.invitationStatus === "Active"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-amber-50 text-amber-700"
                        }`}
                      >
                        {journalist.invitationStatus}
                      </span>
                    </td>
                  </tr>
                ))}

              {!journalistLoading && journalists.length === 0 && (
                <tr>
                  <td
                    colSpan="3"
                    className="px-5 py-10 text-center text-sm text-[#7185A2]"
                  >
                    No journalist accounts found.
                  </td>
                </tr>
              )}

              {!journalistLoading &&
                journalists.length > 0 &&
                journalists.filter((journalist) =>
                  `${journalist.name} ${journalist.email}`
                    .toLowerCase()
                    .includes(journalistSearch.toLowerCase())
                ).length === 0 && (
                  <tr>
                    <td
                      colSpan="3"
                      className="px-5 py-10 text-center text-sm text-[#7185A2]"
                    >
                      No journalists match your search.
                    </td>
                  </tr>
                )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  </section>
) : (
  <>


          {editorialScreen ? <>
            {authorError && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-[#8F0628]">
              Journalist details could not be loaded. <button className="font-semibold underline" onClick={() => setAuthorRetry(value => value + 1)}>Retry journalist details</button>
            </p>}
            <div hidden={Boolean(selectedArticle)}>
              {activeMenu === "Dashboard"
                ? <AdminArticleOverview request={articleRequest} journalists={articleAuthors} revision={articleRevision}
                    onOpen={setSelectedArticle} onList={() => navigate("News Submissions")} />
                : <AdminArticleList key={`${activeMenu}:${articleSearch}`} request={articleRequest} journalists={articleAuthors}
                    revision={articleRevision} initialStatus={activeMenu === "Published News" ? "published" : ""}
                    initialSearch={articleSearch} onOpen={setSelectedArticle} />}
            </div>
            {selectedArticle && <AdminArticleReview key={selectedArticle} id={selectedArticle} request={articleRequest}
              journalists={articleAuthors} onBack={() => setSelectedArticle(null)} onChanged={editorialChanged} />}
          </> : activeMenu === "Newsletter" ? <AdminNewsletter request={articleRequest} /> : <section className="rounded-xl border border-[#E0E8F2] bg-white p-5 text-sm text-[#536782]">
            {activeMenu} is not available in the editorial workspace.
          </section>}
          <footer className="mt-8 border-t border-[#E0E8F2] py-5 text-center text-xs text-[#7185A2]">
            © {year} Daily Brief. Admin Workspace.
          </footer>
            </>
)}
        </main>
      </div>
    </div>
  );
}

export default AdminDashboard;
