import { newsletter } from "@/lib/newsletter-server";
export const runtime = "nodejs";
export const POST = newsletter.unsubscribe;
