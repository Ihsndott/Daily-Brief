import { newsletter } from "@/lib/newsletter-server";
export const runtime = "nodejs";
export const GET = newsletter.campaigns;
export const POST = newsletter.create;
