"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faNewspaper, faBars, faXmark, faSearch } from "@fortawesome/free-solid-svg-icons";
import { ARTICLE_CATEGORIES } from "@/lib/article-fields";

const sections = [["Home", "/"], ...ARTICLE_CATEGORIES.map(category => [category, `/${category.toLowerCase()}`])];
const actions = [["Journalist Login", "/login"], ["Subscribe", "/subscribe"]];
const focus = "focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white";

export default function Navbar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const toggle = useRef(null);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 80rem)");
    const onResize = event => { if (event.matches) setMobileOpen(false); };
    desktop.addEventListener("change", onResize);
    return () => desktop.removeEventListener("change", onResize);
  }, []);

  function sectionLinks(mobile = false) {
    return sections.map(([label, href]) => (
      <Link key={href} href={href} onClick={() => setMobileOpen(false)}
        aria-current={pathname === href ? "page" : undefined}
        className={`whitespace-nowrap font-semibold transition hover:text-[#FF8292] active:scale-95 aria-[current=page]:underline aria-[current=page]:decoration-2 aria-[current=page]:decoration-[#E31B23] aria-[current=page]:underline-offset-8 ${focus} ${mobile ? "block rounded px-2 py-2.5 hover:bg-white/10" : "text-lg 2xl:text-xl"}`}>
        {label}
      </Link>
    ));
  }

  const actionLinks = actions.map(([label, href]) => (
    <Link key={href} href={href} onClick={() => setMobileOpen(false)} aria-current={pathname === href ? "page" : undefined}
      className={`whitespace-nowrap rounded border px-3 py-2 text-center text-sm font-semibold transition active:scale-95 aria-[current=page]:ring-2 aria-[current=page]:ring-white ${focus} ${href === "/subscribe" ? "border-[#E51C2A] bg-[#E51C2A] hover:bg-[#B91528]" : "border-white hover:bg-white/10"}`}>
      {label}
    </Link>
  ));

  return (
    <nav aria-label="Main navigation" className="relative z-10 bg-[#061B3A] text-white"
      onKeyDown={event => {
        if (event.key === "Escape" && mobileOpen) {
          setMobileOpen(false);
          toggle.current?.focus();
        }
      }}>
      <div className="flex min-w-0 items-center justify-between gap-3 px-4 py-2.5 sm:px-6 sm:py-3 xl:gap-4 2xl:px-10">
        <Link href="/" onClick={() => setMobileOpen(false)}
          className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded text-xl font-bold sm:gap-2 sm:text-2xl lg:text-3xl ${focus}`}
          style={{ fontFamily: "Glacial Indifference" }}>
          <FontAwesomeIcon icon={faNewspaper} className="mr-1 text-[#E51C2A]" aria-hidden="true" />
          <span>Daily</span><span className="text-[#E51C2A]">Brief</span>
        </Link>
        <div className="hidden items-center gap-4 xl:flex 2xl:gap-8" style={{ fontFamily: "Lato, sans-serif" }}>
          {sectionLinks()}
        </div>
        <div className="flex shrink-0 items-center gap-2 xl:gap-3">
          <FontAwesomeIcon icon={faSearch} className="text-lg sm:text-xl xl:text-2xl" aria-hidden="true" />
          <div className="hidden items-center gap-2 xl:flex">{actionLinks}</div>
          <button type="button" ref={toggle} onClick={() => setMobileOpen(value => !value)} aria-expanded={mobileOpen}
            aria-controls={mobileOpen ? "mobile-navigation" : undefined}
            aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
            className={`grid size-11 place-items-center rounded text-xl hover:bg-white/10 xl:hidden ${focus}`}>
            <FontAwesomeIcon icon={mobileOpen ? faXmark : faBars} aria-hidden="true" />
          </button>
        </div>
      </div>
      {mobileOpen && <div id="mobile-navigation"
        className="absolute inset-x-0 top-full max-h-[calc(100dvh_-_var(--public-header-height,0px))] overflow-y-auto overscroll-contain border-t border-white/15 bg-[#061B3A] px-4 pb-4 pt-2 shadow-lg sm:px-6 xl:hidden">
        <div className="grid grid-cols-2 gap-1 sm:grid-cols-3 sm:gap-x-4" style={{ fontFamily: "Lato, sans-serif" }}>
          {sectionLinks(true)}
        </div>
        <div className="mt-3 flex flex-wrap gap-2 border-t border-white/15 pt-3">{actionLinks}</div>
      </div>}
    </nav>
  );
}
