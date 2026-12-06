import Link from "next/link";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowRight } from "@fortawesome/free-solid-svg-icons";
import { categoryNews } from "@/lib/public-news-server";
import NewsCard, { CompactNewsCard } from "./NewsCard";
import NewsHero from "./NewsHero";
import NewsState from "./NewsState";

function selectedPage(raw) {
  return typeof raw === "string" && /^[1-9]\d{0,4}$/.test(raw) && Number(raw) <= 10000 ? Number(raw) : 1;
}

export default async function CategoryNews({ category, searchParams }) {
  const page = selectedPage((await searchParams)?.page);
  const slug = category.toLowerCase();
  const latest = `latest-${slug}`;
  let first, listing;
  try {
    const firstPage = categoryNews(category, 1, 6);
    [first, listing] = await Promise.all([firstPage, page === 1 ? firstPage : categoryNews(category, page, 6)]);
  } catch {
    return <div id={latest} className="px-4 py-6 md:px-8 lg:px-12"><NewsState>News is temporarily unavailable. Please try again shortly.</NewsState></div>;
  }
  const [lead, ...trending] = first.articles;
  return <>
    {lead && <section className="grid grid-cols-1 items-start gap-5 bg-[#F4F8FC] px-4 pb-6 md:px-8 lg:grid-cols-12 lg:px-12">
      <NewsHero article={lead} sparse={trending.length < 2} label={category === "Politics" ? "Top Political Story" : `Top ${category} Story`} />
      <aside className="overflow-hidden rounded-lg border border-[#DCE6F1] bg-white lg:col-span-4">
        <div className="flex items-center justify-between gap-3 border-b border-[#E6EDF5] px-4 py-3">
          <h2 className="text-lg font-bold text-[#071B3B]" style={{ fontFamily: "Georgia, serif" }}>Trending in {category}</h2>
          <Link href={`#${latest}`} className="rounded px-1 py-2 text-sm font-semibold text-[#D71920] hover:text-[#071B3B] focus-visible:outline-2 focus-visible:outline-offset-2">View All ›</Link>
        </div>
        {trending.length ? trending.map(article => <CompactNewsCard key={article.id} article={article} variant="trending" />)
          : <p className="p-4 text-sm text-[#536782]">More {category.toLowerCase()} stories will appear here as they are published.</p>}
      </aside>
    </section>}
    <section id={latest} aria-labelledby={`${latest}-heading`} className="bg-[#F4F8FC] px-4 py-8 md:px-8 lg:px-12">
      <h2 id={`${latest}-heading`} className="mb-6 border-l-4 border-[#E7192D] pl-4 text-2xl font-bold text-[#071B3B] md:text-3xl">
        Latest {category} News
      </h2>
      {listing.articles.length ? <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {listing.articles.map(article => <NewsCard key={article.id} article={article} />)}
      </div> : <NewsState empty>{page === 1 ? `No published ${category.toLowerCase()} articles yet.` : "There are no articles on this page."}</NewsState>}
      {(page > 1 || (listing.hasMore && page < 10000)) && <nav aria-label={`${category} news pagination`} className="mt-8 flex flex-wrap items-center justify-center gap-4 text-sm">
        {page > 1 && <Link prefetch={false} href={`/${slug}${page === 2 ? "" : `?page=${page - 1}`}#${latest}`} className="rounded-md border border-[#B8C7DB] bg-white px-4 py-3 font-semibold text-[#071B3B]">Previous Page</Link>}
        <span className="text-[#536782]">Page {page}</span>
        {listing.hasMore && page < 10000 && <Link prefetch={false} href={`/${slug}?page=${page + 1}#${latest}`}
          className="flex items-center gap-3 rounded-md bg-[#071B3B] px-6 py-3 font-semibold text-white transition-colors hover:bg-[#E7192D]">
          Load More News <FontAwesomeIcon icon={faArrowRight} aria-hidden="true" />
        </Link>}
      </nav>}
    </section>
  </>;
}
