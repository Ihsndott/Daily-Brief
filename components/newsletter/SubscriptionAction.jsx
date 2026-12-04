"use client";

import Link from "next/link";
import { useRef, useState } from "react";

export default function SubscriptionAction({ action }) {
  const confirming = action === "confirm";
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  async function proceed(event) {
    event.preventDefault();
    if (locked.current) return;
    const token = new URLSearchParams(window.location.hash.slice(1)).get("token");
    if (!token) { setMessage("Open the link from your Daily Brief email and try again."); return; }
    locked.current = true;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(`/api/newsletter/${action}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }),
      });
      const data = await response.json();
      setSuccess(response.ok);
      setMessage(data.message);
      if (response.ok) window.history.replaceState(null, "", window.location.pathname);
    } catch { setMessage("The newsletter service could not be reached. Please try again."); }
    finally { setBusy(false); locked.current = false; }
  }
  return <main className="mx-auto w-full max-w-xl px-4 py-12 sm:py-20">
    <section className="rounded-xl border border-[#DCE6F1] bg-white p-6 text-[#071B3B] shadow-sm sm:p-9">
      <h1 className="text-3xl font-bold" style={{ fontFamily: "Georgia, serif" }}>{confirming ? "Confirm your subscription" : "Unsubscribe from Daily Brief"}</h1>
      <p className="mt-4 text-sm leading-6 text-[#456080]">{confirming ? "Confirm below to receive news updates from Daily Brief." : "Confirm below to stop receiving Daily Brief newsletter emails."}</p>
      {!success && <form onSubmit={proceed} className="mt-5">
        <button type="submit" disabled={busy} className="rounded bg-[#E7192D] px-5 py-3 text-sm font-semibold text-white hover:bg-[#B91528] disabled:opacity-60">
          {busy ? "Processing…" : confirming ? "Confirm Subscription" : "Confirm Unsubscribe"}
        </button>
      </form>}
      {message && <p role={success ? "status" : "alert"} className="mt-4 rounded-lg border border-[#DCE6F1] p-3 text-sm">{message}</p>}
      <Link href="/subscribe" className="mt-5 inline-block text-sm font-semibold text-[#174A8B] hover:underline">Newsletter subscription page</Link>
    </section>
  </main>;
}
