import "server-only";
import Article from "@/models/Article";
import User from "@/models/User";
import connectDB from "@/lib/mongodb";
import { api } from "@/lib/server";
import { createArticleApi } from "@/lib/article-api";
import { createPublicArticles } from "@/lib/public-articles";
import { analysisStore } from "@/lib/article-analysis-server";

export const publicArticles = createPublicArticles({ Article, User, connectDB });
export const articles = createArticleApi({ Article, connectDB, publicArticles, authenticateToken: api.authenticateToken,
  removeAnalysis: analysisStore.remove });
