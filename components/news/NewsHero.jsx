import Link from "next/link";
import { articlePath } from "@/lib/public-articles";
import NewsImage from "./NewsImage";
import { NewsByline } from "./NewsCard";

export default function NewsHero({ article, label, compact = false }) {
  return <article className={compact ? "lg:col-span-4" : "lg:col-span-8"}>
    <Link href={articlePath(article.slug)} prefetch={false} className={`group relative block overflow-hidden rounded-xl ${compact ? "h-[320px] md:h-[400px] lg:h-[420px]" : "h-[330px] sm:h-[380px] lg:h-[600px]"}`}>
      <NewsImage src={article.featuredImage} eager className="h-full w-full" imageClassName="transition-transform duration-500 group-hover:scale-105" />
      <div className="absolute inset-0 bg-gradient-to-t from-[#00132F] via-[#00132F]/65 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 p-4 text-white md:p-6">
        <span className="inline-block rounded-sm bg-[#E7192D] px-3 py-1 text-[10px] font-bold uppercase md:text-xs">{label}</span>
        <h2 className={`mt-3 line-clamp-3 max-w-3xl font-bold leading-tight [overflow-wrap:anywhere] ${compact ? "text-xl md:text-2xl" : "text-xl sm:text-2xl md:text-3xl"}`} style={{ fontFamily: "Georgia, serif" }}>{article.title}</h2>
        <p className="mt-3 line-clamp-3 max-w-2xl text-xs leading-6 text-gray-200 sm:text-sm [overflow-wrap:anywhere]">{article.summary}</p>
        <NewsByline article={article} className="mt-3 text-xs text-gray-200" />
      </div>
    </Link>
  </article>;
}
