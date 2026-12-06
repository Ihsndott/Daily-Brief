"use client";

import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faEnvelope, faLocationDot, faNewspaper } from "@fortawesome/free-solid-svg-icons";
import Link from "next/link";
import { useId } from "react";
import SubscribeForm from "@/components/newsletter/SubscribeForm";

const quickLinks = [["Home", "/"], ["Journalist Login", "/login"], ["Subscribe", "/subscribe"]];
const categoryColumns = [["Politics", "Business", "Technology"], ["World", "Culture", "Sports"]];
const gutter = "px-4 sm:px-6 2xl:px-10";
const focus = "rounded focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white";
const linkStyle = `${focus} inline-block py-1 text-sm text-slate-200 transition-colors hover:text-[#FF8292]`;
const headingStyle = "mb-3 text-base font-bold after:mt-2 after:block after:h-1 after:w-9 after:rounded-full after:bg-[#E7192D]";
const columnStyle = "min-w-0 lg:border-l lg:border-white/10 lg:pl-5 xl:pl-8";

function FooterMap() {
  const dots = useId();
  return <svg aria-hidden="true" viewBox="0 0 360 186" className="pointer-events-none absolute right-0 top-5 w-64 opacity-15 sm:w-80">
    <defs>
      <pattern id={dots} patternUnits="userSpaceOnUse" width="3" height="3">
        <circle cx="1.5" cy="1.5" r=".65" fill="#9AB1CC" />
      </pattern>
    </defs>
    <path fill={`url(#${dots})`} d="M9 43l14-8 11-10 18-4 11-9 22 3 10-5 17 5 3 7-16 9-14 2-5 12 9 5 14-4 5 6-11 8-11 10-3 12 11 9 1 10-8-2-7-13-11-7-11-1-9-11-5-13-12-6-11 4-9-3zm94-26 12-9 22 1 11-6 14 4-8 11-12 5-8 11-16-3-10-6zm-7 78 12 1 9 9 15 5 8 12-5 10-8 6-6 14-10 13-6 14-5-8 2-15-5-12-2-17-9-12 2-12zm70-49 7-8 9-2 7-12 9-5 9 4-6 8 8 4 12-4 11-11 22-1 13-9 15 7 23 3 9 7 19 2 20 12-6 8-16-1-7 9-12 2-4 10-11 6-7 12-9 2-6-12-8-3-9 14-8 2-6-10-9-5-3-9-13-3-11 4-4-7-13-2-5 5-10-4-7-8zm3 24 13-5 15 5 9 10 15 6-5 14-9 9-6 18-10 7-9-5-3-13-9-8-9-17 3-12zm48 49 6 2-3 12-6 6-2-7zm44-23 7-1 8 7 4 9-6 2-7-7zm21 13 9 2 4 8 13 1 7 5-12 3-12-5-6-4zm47-45 7-4 1 9-6 9-6 4 1-6zm-28 75 11-8 13 2 6-5 11 7 6 12-3 12-11 2-13-7-13 5-8-6zm43 30 6 3-3 8-5-2zm10-42 5-2 1 6-5 2z" />
  </svg>;
}

export default function Footer({ year }) {
  return <footer className="relative isolate mt-8 text-white">
    <svg aria-hidden="true" viewBox="0 0 1440 26" preserveAspectRatio="none" className="block h-4 w-full sm:h-6">
      <path fill="#E7192D" d="M920 26C1120 16 1304 1 1440 5V26Z" />
      <path fill="#061B35" d="M0 5C345 13 639 28 980 21C1150 18 1325 12 1440 16V26H0Z" />
    </svg>
    <div className="relative overflow-hidden bg-gradient-to-br from-[#061B35] via-[#071B3B] to-[#061B3A]">
      <FooterMap />
      <div className={`relative ${gutter}`}>
        <div className="grid gap-x-7 gap-y-6 py-6 sm:grid-cols-2 sm:py-8 lg:grid-cols-[minmax(0,25fr)_minmax(0,18fr)_minmax(0,25fr)_minmax(0,32fr)] lg:gap-x-4 xl:gap-x-6">
          <div className="min-w-0">
            <Link href="/" className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-xl font-bold sm:gap-2 sm:text-2xl lg:text-3xl ${focus}`}
              style={{ fontFamily: "Glacial Indifference" }}>
              <FontAwesomeIcon icon={faNewspaper} className="mr-1 text-[#E51C2A]" aria-hidden="true" />
              <span>Daily</span><span className="text-[#E51C2A]">Brief</span>
            </Link>
            <p className="mt-3 max-w-xs text-sm leading-6 text-slate-200">
              Breaking news, in-depth analysis and trusted reporting from Sri Lanka and around the world.
            </p>
          </div>

          <div className={columnStyle}>
            <h3 className={headingStyle}>Quick Links</h3>
            <ul className="space-y-1">
              {quickLinks.map(([label, href]) => <li key={href}><Link href={href} className={linkStyle}>{label}</Link></li>)}
            </ul>
          </div>

          <div className={columnStyle}>
            <h3 className={headingStyle}>News Categories</h3>
            <div className="grid grid-cols-2 gap-x-3">
              {categoryColumns.map(column => <ul key={column[0]} className="space-y-1">
                {column.map(category => <li key={category}>
                  <Link href={`/${category.toLowerCase()}`} className={linkStyle}>{category}</Link>
                </li>)}
              </ul>)}
            </div>
          </div>

          <div className={columnStyle}>
            <h3 className={headingStyle}>Stay Connected</h3>
            <div className="space-y-2 border-b border-white/20 pb-3 text-sm text-slate-200">
              <p className="flex items-center gap-2"><FontAwesomeIcon icon={faEnvelope} className="w-4 shrink-0 text-[#E7192D]" aria-hidden="true" /><span className="[overflow-wrap:anywhere]">info@dailybrief.lk</span></p>
              <p className="flex items-center gap-2"><FontAwesomeIcon icon={faLocationDot} className="w-4 shrink-0 text-[#E7192D]" aria-hidden="true" />Sri Lanka</p>
            </div>
            <div className="pt-3 text-slate-200">
              <h4 className="mb-2 text-sm font-bold text-white">Get daily news updates</h4>
              <SubscribeForm formClassName="flex items-stretch gap-2"
                inputClassName="min-w-0 flex-1 rounded-md bg-white px-3 py-2 text-base text-[#071B3B] placeholder:text-[#536782] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:text-sm"
                buttonClassName={`min-h-11 shrink-0 bg-[#E7192D] px-3 text-sm font-semibold text-white transition-colors hover:bg-[#B91224] ${focus}`}>
                Subscribe
              </SubscribeForm>
            </div>
          </div>
        </div>

        <div className="flex flex-col items-center justify-between gap-1.5 border-t border-white/20 py-3 text-center text-xs leading-5 text-slate-200 sm:flex-row sm:text-left">
          <p>© {year} Daily Brief. All rights reserved.</p>
          <p>Powered by <span className="font-semibold text-white">Daily Brief</span></p>
        </div>
      </div>
    </div>
  </footer>;
}
