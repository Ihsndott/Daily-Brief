import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { api } from "@/lib/server";
import { ApiError } from "@/lib/api";

export async function requireRole(role) {
  const token = (await cookies()).get("dailyBriefSession")?.value;
  if (!token) redirect("/login");
  let user;
  try { user = await api.authenticateToken(token); }
  catch (error) {
    if (error instanceof ApiError) redirect(error.code === "session_expired" ? "/login?expired=1" : "/login");
    throw new Error("Unable to verify your account. Please try again later.");
  }
  if (user.role !== role) redirect(user.role === "Admin" ? "/admin/dashboard" : "/journalist/dashboard");
  return user;
}
