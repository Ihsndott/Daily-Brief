import { articles } from "@/lib/article-server";
export const runtime = "nodejs";
export const GET = articles.detail;
export const PATCH = articles.update;
export const DELETE = articles.remove;
