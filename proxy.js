import { NextResponse } from "next/server";
import { ARTICLE_CATEGORIES } from "./lib/article-fields";

const categoryPaths = new Map(ARTICLE_CATEGORIES.map(category => [`/${category.toLowerCase()}`, category]));

const legacyRoutes = Object.fromEntries([
  ...["Politics", "Business", "Technology", "World", "Culture", "Sports", "Subscribe"].map(name => [`/${name}`, `/${name.toLowerCase()}`]),
  ["/JournalistLogin", "/login"], ["/journalist-login", "/login"],
]);

export function proxy(request) {
  // Next config redirect patterns ignore case, which would loop /Politics ->
  // /politics -> /politics. Compare the actual pathname case here instead.
  const { pathname } = request.nextUrl;
  const destination = legacyRoutes[pathname];
  if (!destination) {
    const headers = new Headers(request.headers);
    headers.delete("x-daily-brief-category");
    headers.delete("x-daily-brief-workspace");
    if (/^\/(?:admin|journalist)(?:\/|$)/.test(pathname)) headers.set("x-daily-brief-workspace", "1");
    const category = categoryPaths.get(pathname);
    if (category) headers.set("x-daily-brief-category", category);
    return NextResponse.next({ request: { headers } });
  }
  const url = request.nextUrl.clone();
  url.host = request.headers.get("host") || url.host;
  url.pathname = destination;
  return NextResponse.redirect(url, 308);
}

export const config = { matcher: ["/((?!api|_next|images|favicon.svg).*)"] };
