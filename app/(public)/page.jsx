import { Suspense } from "react";
import Link from "next/link";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowRight } from "@fortawesome/free-solid-svg-icons";
import { ARTICLE_CATEGORIES } from "@/lib/article-fields";
import { latestNews, homepageCategoryLeads } from "@/lib/public-news-server";
import NewsCard, { CompactNewsCard } from "@/components/news/NewsCard";
import NewsHero from "@/components/news/NewsHero";
import NewsState from "@/components/news/NewsState";
import NewsletterTeaser from "@/components/news/NewsletterTeaser";

function HomeIntro() {
  return <div className="flex flex-col justify-center lg:col-span-4">
    <p className="mb-4 text-xs font-bold text-[#D71920] md:text-sm">
      <span className="mr-2 inline-block h-[4px] w-7 rounded bg-[#D71920] align-middle" />TOP STORIES
    </p>
    <h1 className="text-4xl font-bold leading-tight text-[#071B3B] md:text-5xl" style={{ fontFamily: "Georgia, serif" }}>
      Breaking News.<br />Clear Perspectives.
    </h1>
    <p className="mt-5 max-w-md text-sm leading-7 text-[#304867] md:text-base">
      Stay informed with trusted reporting, thoughtful analysis, and the latest updates from Sri Lanka and around the world.
    </p>
    <div className="mt-6">
      <Link href="#latest-news" className="inline-block rounded-md bg-[#E7192D] px-5 py-3 text-xs font-semibold text-white transition-colors hover:bg-[#B91224] md:text-sm"
        style={{ fontFamily: "Montserrat, sans-serif" }}>
        Explore Latest News <FontAwesomeIcon icon={faArrowRight} className="ml-3" />
      </Link>
    </div>
  </div>;
}

async function HomepageNews() {
  let latest = [], categoryLeads = [], failed = false;
  try {
    const [recent, byCategory] = await Promise.all([latestNews(), homepageCategoryLeads()]);
    latest = recent.articles;
    categoryLeads = byCategory;
  } catch { failed = true; }

  return <>
    <section className="bg-[#F4F8FC] px-4 py-8 md:px-8 lg:px-12">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <HomeIntro />
        {latest[0] && <NewsHero article={latest[0]} label="Top Story" compact />}
        {categoryLeads.length > 0 && <div aria-label="Latest in each category" className="flex h-[420px] flex-col gap-3 overflow-y-auto pr-2 lg:col-span-4">
          {categoryLeads.map(article => <CompactNewsCard key={article.id} article={article} variant="category" />)}
        </div>}
      </div>
      <nav aria-label="News categories" className="mx-auto mt-6 grid grid-cols-2 overflow-hidden rounded-lg bg-[#001735] md:grid-cols-6">
        {ARTICLE_CATEGORIES.map(category => <Link key={category} href={`/${category.toLowerCase()}`}
          className="flex items-center justify-center border-b border-white/15 px-3 py-4 text-xs font-semibold uppercase text-white transition-colors hover:text-red-400 md:border-r md:border-b-0 md:text-sm">
          {category}
        </Link>)}
      </nav>
    </section>

    {latest.length > 0 && <section className="bg-[#F4F8FC] px-4 py-8 md:px-8 lg:px-12">
      <div className="mb-6 flex items-center justify-between gap-3">
        <h2 className="border-l-4 border-[#E7192D] pl-4 text-2xl font-bold text-[#071B3B] md:text-3xl">Featured Stories</h2>
        <Link href="#latest-news" className="text-sm font-semibold text-[#D71920] hover:text-[#071B3B]">View All →</Link>
      </div>
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {latest.slice(latest.length > 1 ? 1 : 0, 5).map(article => <NewsCard key={article.id} article={article} />)}
      </div>
    </section>}

    <section className="px-4 py-6 md:px-8 lg:px-12">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <section id="latest-news" className="lg:col-span-2" aria-labelledby="latest-news-heading">
          <h2 id="latest-news-heading" className="mb-5 border-l-4 border-[#E7192D] pl-4 text-2xl font-bold text-[#071B3B] md:text-3xl" style={{ fontFamily: "Georgia, serif" }}>
            Latest News
          </h2>
          {latest.length ? <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {latest.map(article => <CompactNewsCard key={article.id} article={article} />)}
          </div> : <NewsState empty={!failed}>{failed ? "News is temporarily unavailable. Please try again shortly." : "No published articles yet."}</NewsState>}
        </section>
        <aside className="rounded-lg bg-[#EDF3F9] p-4">
          {latest.length > 0 && <>
            <h2 className="mb-4 border-l-4 border-[#E7192D] pl-3 text-xl font-bold text-[#071B3B]" style={{ fontFamily: "Georgia, serif" }}>Latest Highlights</h2>
            <div className="space-y-3">
              {latest.slice(0, 3).map(article => <CompactNewsCard key={article.id} article={article} variant="sidebar" />)}
            </div>
          </>}
          <NewsletterTeaser />
        </aside>
      </div>
    </section>
  </>;
}

export default function Home() {
  return <main>
    <Suspense fallback={<div className="px-4 py-8 md:px-8 lg:px-12"><HomeIntro /><NewsState loading>Loading the latest news...</NewsState></div>}>
      <HomepageNews />
    </Suspense>
  </main>;
}
