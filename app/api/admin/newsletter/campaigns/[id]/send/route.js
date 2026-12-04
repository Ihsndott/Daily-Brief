import { newsletter } from "@/lib/newsletter-server";
export const runtime = "nodejs";
export const POST = newsletter.send;
export const maxDuration = 60;
