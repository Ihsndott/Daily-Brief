import "server-only";
import Subscriber from "@/models/Subscriber";
import Campaign from "@/models/NewsletterCampaign";
import { publicArticles } from "@/lib/article-server";
import { api } from "@/lib/server";
import connectDB from "@/lib/mongodb";
import getTransporter from "@/lib/email";
import { createNewsletterApi } from "@/lib/newsletter-api";
import { sharedLimits } from "@/lib/rate-limit-server";

export const newsletter = createNewsletterApi({
  Subscriber, Campaign, publicArticles, connectDB, authenticateToken: api.authenticateToken, sharedLimits,
  sendMail: mail => getTransporter({ newsletter: true }).sendMail(mail), env: process.env,
});
