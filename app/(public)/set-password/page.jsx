import { Suspense } from "react";
import SetPassword from "@/components/auth/SetPassword";
export default function SetPasswordPage() {
  return <Suspense fallback={<p className="p-8 text-center">Loading invitation…</p>}><SetPassword /></Suspense>;
}
