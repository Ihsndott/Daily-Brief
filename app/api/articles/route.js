import { articles } from "@/lib/article-server";
export const runtime = "nodejs";
export const POST = articles.create;
export const GET = articles.list;
