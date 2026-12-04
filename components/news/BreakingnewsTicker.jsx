import Link from "next/link";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faBoltLightning } from "@fortawesome/free-solid-svg-icons";
import { categoryNews, latestNews } from "@/lib/public-news-server";
import { articlePath } from "@/lib/public-articles";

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
      <Link href="/#latest-news" className="flex min-h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded bg-[#E51C2A] px-2 text-xs font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#071B3B] sm:min-h-9 sm:text-sm">
        <FontAwesomeIcon icon={faBoltLightning} aria-hidden="true" />Breaking News
        <FontAwesomeIcon icon={faBoltLightning} className="hidden sm:inline-block" aria-hidden="true" />
      </Link>
      <div className="breaking-news-viewport min-w-0 flex-1">
        <div className="breaking-news-track flex w-max items-center text-xs font-semibold text-[#536782] sm:text-sm">
          {headlines.map((article, index) => <div key={article.id} className="flex items-center">
            {index > 0 && <span className="px-2 text-[#E51C2A] sm:px-4" aria-hidden="true">|</span>}
            <Link href={articlePath(article.slug)} prefetch={false} className="whitespace-nowrap px-1 py-2 hover:text-[#E51C2A] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#071B3B] sm:px-2">{article.title}</Link>
          </div>)}
        </div>
      </div>
    </nav>
  );
}
