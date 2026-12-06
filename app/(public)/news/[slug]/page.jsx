import Link from "next/link";
import { notFound } from "next/navigation";
import { articlePath } from "@/lib/public-articles";
import { categoryNews, newsBySlug } from "@/lib/public-news-server";
import { siteOrigin } from "@/lib/site-origin";
import { validWebUrl } from "@/lib/article-fields";
import NewsImage from "@/components/news/NewsImage";
import NewsCard, { NewsByline } from "@/components/news/NewsCard";
import NewsState from "@/components/news/NewsState";

async function loadStory(slug) {
  let article;
  try { article = await newsBySlug(slug); }
  catch { return { article: null, unavailable: true }; }
  if (!article) notFound();
  return { article, unavailable: false };
}

function seoUrls(article) {
  const origin = siteOrigin();
  const canonical = origin ? new URL(articlePath(article.slug), origin).href : undefined;
  const image = validWebUrl(article.featuredImage) ? article.featuredImage
    : origin && article.featuredImage ? new URL(article.featuredImage, origin).href : undefined;
  return { canonical, image };
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const { article } = await loadStory(slug);
  if (!article) return { title: "News temporarily unavailable | Daily Brief", robots: { index: false } };
  const { canonical, image } = seoUrls(article);
  return {
    title: `${article.title} | Daily Brief`,
    description: article.summary,
    authors: [{ name: article.authorName }],
    ...(canonical && { alternates: { canonical } }),
    openGraph: {
      type: "article", title: article.title, description: article.summary, siteName: "Daily Brief",
      url: canonical, section: article.category, authors: [article.authorName],
      publishedTime: article.publishedAt ? new Date(article.publishedAt).toISOString() : undefined,
      modifiedTime: article.updatedAt ? new Date(article.updatedAt).toISOString() : undefined,
      ...(image && { images: [{ url: image, alt: article.title }] }),
    },
    twitter: {
      card: image ? "summary_large_image" : "summary", title: article.title, description: article.summary,
      ...(image && { images: [image] }),
    },
  };
}

export default async function NewsArticlePage({ params }) {
  const { slug } = await params;
  const { article, unavailable } = await loadStory(slug);
  if (unavailable) return <main className="mx-auto max-w-4xl p-6"><NewsState>News is temporarily unavailable. Please try again shortly.</NewsState></main>;
  let related, relatedUnavailable = false;
  try { ({ articles: related } = await categoryNews(article.category, 1, 3, slug)); }
  catch { relatedUnavailable = true; }
  const { canonical, image } = seoUrls(article);
  const structured = {
    "@context": "https://schema.org", "@type": "NewsArticle", headline: article.title, description: article.summary,
    articleSection: article.category, author: { "@type": "Person", name: article.authorName },
    publisher: { "@type": "Organization", name: "Daily Brief" },
    ...(article.publishedAt && { datePublished: article.publishedAt }),
    ...(article.updatedAt && { dateModified: article.updatedAt }),
    ...(canonical && { url: canonical, mainEntityOfPage: canonical }),
    ...(image && { image: [image] }),
  };
  return <main className="mx-auto max-w-6xl px-4 py-8 text-[#071B3B] sm:px-6 md:py-12">
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structured).replace(/</g, "\\u003c") }} />
    <article className="overflow-hidden rounded-xl border border-[#DCE6F1] bg-white shadow-sm">
      <header className="mx-auto max-w-4xl space-y-4 px-4 py-6 sm:px-5 md:px-10 md:py-10">
        <Link href={`/${article.category.toLowerCase()}`} className="text-xs font-bold uppercase tracking-wide text-[#E7192D] hover:underline">{article.category}</Link>
        <h1 className="text-3xl font-bold leading-tight [overflow-wrap:anywhere] sm:text-4xl lg:text-5xl" style={{ fontFamily: "Georgia, serif" }}>{article.title}</h1>
        <p className="text-base leading-relaxed text-[#304867] [overflow-wrap:anywhere] md:text-lg">{article.summary}</p>
        <NewsByline article={article} className="border-t border-[#E0E8F2] pt-4 text-sm text-[#536782]" />
      </header>
      <figure>
        <NewsImage src={article.featuredImage} alt={article.title} eager className="aspect-video w-full" />
        {article.imageAttribution && <figcaption className="px-4 py-2 text-right text-xs leading-5 text-[#456080] [overflow-wrap:anywhere] sm:px-5">{article.imageAttribution}</figcaption>}
      </figure>
      {/* The published detail query allowlists markup, including legacy stored articles. */}
      <div data-article-content className="mx-auto box-content max-w-[72ch] whitespace-pre-line px-4 py-6 text-base leading-7 text-[#172F4E] [overflow-wrap:anywhere] sm:px-5 md:px-8 md:py-8 md:text-lg md:leading-8 [&_a]:text-[#174A8B] [&_a]:underline [&_h1]:mb-4 [&_h1]:mt-8 [&_h1]:text-3xl [&_h1]:font-bold [&_h2]:mb-3 [&_h2]:mt-7 [&_h2]:text-2xl [&_h2]:font-bold [&_h3]:mb-2 [&_h3]:mt-6 [&_h3]:text-xl [&_h3]:font-bold [&_li]:my-1 [&_ol]:mb-5 [&_ol]:list-decimal [&_ol]:pl-7 [&_p]:mb-5 [&_ul]:mb-5 [&_ul]:list-disc [&_ul]:pl-7"
        dangerouslySetInnerHTML={{ __html: article.content }} />
    </article>
    <section aria-labelledby="related-news-heading" className="mt-8">
      <h2 id="related-news-heading" className="mb-5 border-l-4 border-[#E7192D] pl-4 text-2xl font-bold" style={{ fontFamily: "Georgia, serif" }}>Related {article.category} News</h2>
      {related?.length ? <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {related.map(item => <NewsCard key={item.id} article={item} />)}
      </div> : <NewsState empty={!relatedUnavailable}>{relatedUnavailable ? "Related news is temporarily unavailable." : "No related articles yet."}</NewsState>}
    </section>
  </main>;
}
