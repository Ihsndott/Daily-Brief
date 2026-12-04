import "server-only";
import { cache } from "react";
import { publicArticles } from "./article-server";

export const latestNews = cache(() => publicArticles.list());
export const homepageCategoryLeads = cache(() => publicArticles.categoryLeads());
export const categoryNews = cache((category, page, limit, excludeSlug) => publicArticles.list({ category, page, limit, excludeSlug }));
export const newsBySlug = cache(async slug => publicArticles.bySlug(slug));
