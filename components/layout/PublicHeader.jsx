"use client";

import { useEffect, useRef } from "react";
import Navbar from "./Navbar";

export default function PublicHeader({ children }) {
  const header = useRef(null);
  useEffect(() => {
    const element = header.current;
    const root = document.documentElement;
    const measure = () => root.style.setProperty("--public-header-height", `${element.getBoundingClientRect().height}px`);
    const observer = new ResizeObserver(measure);
    measure();
    observer.observe(element);

    // A fragment's section can arrive after the Next.js template has mounted.
    // Align it once the target exists, with the measured scroll padding applied.
    let fragment;
    try { fragment = decodeURIComponent(window.location.hash.slice(1)); }
    catch { /* Ignore malformed fragments. */ }
    let fragmentObserver;
    if (fragment) {
      const revealFragment = () => {
        const target = document.getElementById(fragment);
        if (!target?.getClientRects().length) return;
        fragmentObserver?.disconnect();
        target.scrollIntoView({ block: "start" });
      };
      fragmentObserver = new MutationObserver(revealFragment);
      fragmentObserver.observe(document.body, { childList: true, subtree: true });
      revealFragment();
    }

    return () => {
      observer.disconnect();
      fragmentObserver?.disconnect();
      root.style.removeProperty("--public-header-height");
    };
  }, []);

  return <header ref={header} data-public-header className="sticky top-0 z-40">
    <Navbar />
    {children}
  </header>;
}
