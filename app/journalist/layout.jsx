import { requireRole } from "@/lib/auth";
export default async function JournalistLayout({ children }) { await requireRole("Journalist"); return children; }
