import Link from "next/link";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faBoltLightning } from "@fortawesome/free-solid-svg-icons";
import { categoryNews, latestNews } from "@/lib/public-news-server";
import { articlePath } from "@/lib/public-articles";
import BreakingNewsTrack from "./BreakingNewsTrack";

export default async function BreakingnewsTicker({ category }) {
  let articles;
  try { ({ articles } = await (category ? categoryNews(category, 1, 6) : latestNews())); }
  catch { return null; }
  const titles = new Set();
  const headlines = articles.filter(({ title }) => {
    const normalized = title.trim().replace(/\s+/g, " ").toLowerCase();
    if (titles.has(normalized)) return false;
    titles.add(normalized);
    return true;
  });
  if (!headlines.length) return null;
  return (
    <nav aria-label="Breaking news" className="flex min-w-0 items-center gap-2 border-b border-[#536782]/20 bg-white px-2 py-1 sm:gap-4 sm:px-4">
      <Link href="/#latest-news" className="flex shrink-0 items-center gap-1 whitespace-nowrap rounded bg-[#E51C2A] font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#071B3B] max-sm:min-w-[105px] max-sm:justify-center max-sm:px-1.5 max-sm:py-1 max-sm:text-[11px]/4 sm:min-h-9 sm:px-2 sm:text-sm">
        <FontAwesomeIcon icon={faBoltLightning} className="max-sm:text-xs" aria-hidden="true" />Breaking News
        <FontAwesomeIcon icon={faBoltLightning} className="max-sm:hidden!" aria-hidden="true" />
      </Link>
      <BreakingNewsTrack headlines={headlines.map(({ id, title, slug }) => ({ id, title, href: articlePath(slug) }))} />
    </nav>
  );
}
