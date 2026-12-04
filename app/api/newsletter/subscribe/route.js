import { newsletter } from "@/lib/newsletter-server";
export const runtime = "nodejs";
export const POST = newsletter.subscribe;
export const maxDuration = 60;
