import { api } from "@/lib/server";
import { cookies } from "next/headers";
import { createSessionRestore } from "@/lib/restore-session";
export const runtime = "nodejs";
export const GET = api.session;
export const POST = createSessionRestore({
  readCookie: async () => (await cookies()).get("dailyBriefSession")?.value,
  authenticateToken: api.authenticateToken,
});
