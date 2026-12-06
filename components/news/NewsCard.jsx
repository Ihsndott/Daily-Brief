import Link from "next/link";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCalendarDays } from "@fortawesome/free-solid-svg-icons";
import { articlePath } from "@/lib/public-articles";
import NewsImage from "./NewsImage";

const dateFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "Asia/Colombo" });

export function NewsByline({ article, className = "" }) {
  return <p className={`flex flex-wrap items-center gap-x-2 gap-y-1 [overflow-wrap:anywhere] ${className}`}>
    <span>{article.authorName}</span>
    {article.publishedAt && <time dateTime={new Date(article.publishedAt).toISOString()} className="inline-flex items-center gap-1">
      <FontAwesomeIcon icon={faCalendarDays} aria-hidden="true" /> {dateFormat.format(new Date(article.publishedAt))}
    </time>}
  </p>;
}

export function CompactNewsCard({ article, variant = "homepage" }) {
  if (variant === "category") return <HomepageCategoryCard article={article} />;
  const variants = {
    trending: ["flex gap-3 border-b border-[#E6EDF5] p-3 last:border-b-0", "h-[78px] w-[105px] shrink-0 rounded sm:w-[125px] lg:w-[100px]"],
    homepage: ["flex gap-3 rounded-md border border-[#D8E5F3] bg-white p-2", "h-28 w-24 shrink-0 rounded sm:w-[102px]"],
    sidebar: ["flex gap-3 rounded-md border border-[#D8E5F3] bg-white p-2", "h-20 w-20 shrink-0 rounded"],
  };
  const [card, image] = variants[variant];
  return <article>
    <Link href={articlePath(article.slug)} prefetch={false} className={`group h-full rounded-md hover:text-[#E7192D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#071B3B] ${card}`}>
      <NewsImage src={article.featuredImage} className={image} />
      <div className="min-w-0 flex-1 self-center">
        <p className="mb-1 text-xs font-bold uppercase text-[#D71920]">{article.category}</p>
        <h3 className="font-bold leading-snug text-[#071B3B] group-hover:text-[#E7192D] text-sm [overflow-wrap:anywhere]">{article.title}</h3>
        {variant === "homepage" && <p className="mt-1 line-clamp-2 text-xs text-[#456080] [overflow-wrap:anywhere]">{article.summary}</p>}
        <NewsByline article={article} className="mt-2 text-xs text-[#536782]" />
      </div>
    </Link>
  </article>;
}

function HomepageCategoryCard({ article }) {
  return <article>
    <Link href={articlePath(article.slug)} prefetch={false} className={`group h-full hover:text-[#E7192D] flex min-h-[140px] shrink-0 gap-3 rounded-lg border border-[#DCE6F1] bg-white p-2 shadow-sm`}>
      <NewsImage src={article.featuredImage} className="w-2/5 shrink-0 self-stretch rounded" />
      <div className="min-w-0 flex-1 self-center">
        <p className="mb-1 text-[10px] font-bold uppercase text-[#E7192D]">{article.category}</p>
        <h3 className="font-bold leading-snug text-[#071B3B] group-hover:text-[#E7192D] text-sm [overflow-wrap:anywhere]">{article.title}</h3>
        <NewsByline article={article} className="mt-2 text-[10px] text-[#536782]" />
      </div>
    </Link>
  </article>;
}

export default function NewsCard({ article }) {
  return <article className="overflow-hidden rounded-xl border border-[#E0E8F2] bg-white shadow-sm transition hover:shadow-lg">
    <Link href={articlePath(article.slug)} prefetch={false} className="group block h-full rounded-xl focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-[#071B3B]">
      <NewsImage src={article.featuredImage} className="h-[210px] w-full" imageClassName="transition-transform duration-300 group-hover:scale-105" />
      <div className="p-4">
        <p className="text-xs font-bold uppercase tracking-wide text-[#D71920]">{article.category}</p>
        <h3 className="mt-2 text-lg font-bold leading-snug text-[#071B3B] group-hover:text-[#E7192D] [overflow-wrap:anywhere]" style={{ fontFamily: "Georgia, serif" }}>{article.title}</h3>
        <p className="mt-2 text-sm leading-relaxed text-[#456080] [overflow-wrap:anywhere]">{article.summary}</p>
        <NewsByline article={article} className="mt-4 text-xs text-[#536782]" />
      </div>
    </Link>
  </article>;
}
