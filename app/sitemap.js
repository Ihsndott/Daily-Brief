import { ARTICLE_CATEGORIES } from "@/lib/article-fields";
import { articlePath } from "@/lib/public-articles";
import { publicArticles } from "@/lib/article-server";
import { siteOrigin } from "@/lib/site-origin";
import { validSlug } from "@/lib/article-validation";

export const dynamic = "force-dynamic";

export default async function sitemap() {
  const origin = siteOrigin();
  if (!origin) return [];
  const entries = ["/", ...ARTICLE_CATEGORIES.map(category => `/${category.toLowerCase()}`)]
    .map(path => ({ url: new URL(path, origin).href }));
  let after;
  try {
    while (entries.length < 50000) {
      const batchSize = Math.min(500, 50000 - entries.length);
      const rows = await publicArticles.sitemapBatch(after, batchSize);
      if (!rows.length) break;
      for (const { slug, updatedAt, publishedAt } of rows) {
        if (!validSlug(slug) || slug.length > 220) continue;
        entries.push({ url: new URL(articlePath(slug), origin).href, lastModified: updatedAt ?? publishedAt ?? undefined });
      }
      after = rows.at(-1)._id;
      if (rows.length < batchSize) break;
    }
  } catch {
    throw new Error("The public news sitemap is temporarily unavailable");
  }
  return entries;
}
