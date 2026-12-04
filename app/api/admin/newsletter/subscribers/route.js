import { newsletter } from "@/lib/newsletter-server";
export const runtime = "nodejs";
export const GET = newsletter.subscribers;
