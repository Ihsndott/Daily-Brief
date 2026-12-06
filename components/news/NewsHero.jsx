import Link from "next/link";
import { articlePath } from "@/lib/public-articles";
import NewsImage from "./NewsImage";
import { NewsByline } from "./NewsCard";

export default function NewsHero({ article, label, compact = false, sparse = false }) {
  if (compact) return <HomepageNewsHero article={article} label={label} />;
  const height = sparse ? "min-h-[270px] md:min-h-[320px] lg:min-h-[360px]" : "min-h-[300px] md:min-h-[380px] lg:min-h-[480px]";
  return <article className="min-w-0 lg:col-span-8">
    <Link href={articlePath(article.slug)} prefetch={false} className={`group relative flex h-full flex-col justify-end overflow-hidden rounded-xl bg-[#00132F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#071B3B] ${height}`}>
      <div className="absolute inset-0">
        <NewsImage src={article.featuredImage} eager className="h-full w-full" imageClassName="transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none" />
      </div>
      <div className="absolute inset-0 bg-gradient-to-t from-[#00132F] via-[#00132F]/85 to-[#00132F]/55" />
      <div className="relative p-4 text-white md:p-6">
        <span className="inline-block rounded-sm bg-[#E7192D] px-3 py-1 text-xs font-bold uppercase">{label}</span>
        <h2 className={`mt-3 max-w-3xl font-bold leading-tight [overflow-wrap:anywhere] text-xl sm:text-2xl md:text-3xl`} style={{ fontFamily: "Georgia, serif" }}>{article.title}</h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-gray-200 [overflow-wrap:anywhere]">{article.summary}</p>
        <NewsByline article={article} className="mt-3 text-xs text-gray-200" />
      </div>
    </Link>
  </article>;
}

function HomepageNewsHero({ article, label }) {
  return <article className="lg:col-span-4">
    <Link href={articlePath(article.slug)} prefetch={false} className={`group relative block overflow-hidden rounded-xl h-[320px] md:h-[400px] lg:h-[420px]`}>
      <NewsImage src={article.featuredImage} eager className="h-full w-full" imageClassName="transition-transform duration-500 group-hover:scale-105" />
      <div className="absolute inset-0 bg-gradient-to-t from-[#00132F] via-[#00132F]/65 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 p-4 text-white md:p-6">
        <span className="inline-block rounded-sm bg-[#E7192D] px-3 py-1 text-[10px] font-bold uppercase md:text-xs">{label}</span>
        <h2 className={`mt-3 line-clamp-3 max-w-3xl font-bold leading-tight [overflow-wrap:anywhere] text-xl md:text-2xl`} style={{ fontFamily: "Georgia, serif" }}>{article.title}</h2>
        <p className="mt-3 line-clamp-3 max-w-2xl text-xs leading-6 text-gray-200 sm:text-sm [overflow-wrap:anywhere]">{article.summary}</p>
        <NewsByline article={article} className="mt-3 text-xs text-gray-200" />
      </div>
    </Link>
  </article>;
}
