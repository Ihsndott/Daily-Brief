import { newsletter } from "@/lib/newsletter-server";
export const runtime = "nodejs";
export const GET = newsletter.detail;
export const PATCH = newsletter.update;
