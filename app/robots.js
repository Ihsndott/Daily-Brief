import { siteOrigin } from "@/lib/site-origin";

export const dynamic = "force-dynamic";

export default function robots() {
  const origin = siteOrigin();
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin/", "/journalist/", "/api/", "/login", "/set-password", "/newsletter/"],
    },
    ...(origin && { sitemap: new URL("/sitemap.xml", origin).href }),
  };
}
