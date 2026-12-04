"use client";

import { useRef, useState } from "react";
import { normalizeNewsletterEmail } from "@/lib/newsletter-fields";

export function useNewsletterSubscription({ categories, frequency } = {}) {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [isSuccess, setIsSuccess] = useState(false);
  const [loading, setLoading] = useState(false);
  const locked = useRef(false);

  async function subscribe(event) {
    event.preventDefault();
    if (locked.current) return;
    setMessage("");
    setIsSuccess(false);
    const address = normalizeNewsletterEmail(email);
    if (!address) { setMessage("Enter a valid email address."); return; }
    if (categories && !categories.length) { setMessage("Choose at least one news category."); return; }
    locked.current = true;
    setLoading(true);
    try {
      const response = await fetch("/api/newsletter/subscribe", {
        method: "POST", headers: { "Content-Type": "application/json" },
        // Clicking Subscribe beside the consent notice is the opt-in action.
        body: JSON.stringify({ email: address, categories, frequency, consent: true }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Unable to subscribe right now.");
      setMessage(data.message);
      setIsSuccess(true);
      setEmail("");
    } catch (error) {
      setMessage(error instanceof TypeError ? "Could not reach the newsletter service. Please try again." : error.message);
    } finally {
      locked.current = false;
      setLoading(false);
    }
  }
  return { email, setEmail, message, isSuccess, loading, subscribe };
}

export default function SubscribeForm({ formClassName, inputClassName, buttonClassName, compact, children }) {
  const { email, setEmail, message, isSuccess, loading, subscribe } = useNewsletterSubscription();
  return <>
    <form className={formClassName} onSubmit={subscribe} aria-label="Newsletter subscription">
      <input aria-label="Email address" type="email" required autoComplete="email" maxLength={254}
        placeholder="Your email address" className={inputClassName} disabled={loading}
        value={email} onChange={event => setEmail(event.target.value)} />
      <button type="submit" aria-label="Subscribe to newsletter" disabled={loading} aria-busy={loading} className={`${buttonClassName} disabled:opacity-60`}>
        {loading ? compact ? "…" : "Submitting…" : children}
      </button>
    </form>
    <p className="mt-2 text-xs leading-5">By subscribing, you agree to receive Daily Brief emails after confirming. Unsubscribe anytime.</p>
    {message && <p role={isSuccess ? "status" : "alert"} className="mt-2 rounded border border-current px-2 py-1 text-xs">{message}</p>}
  </>;
}
