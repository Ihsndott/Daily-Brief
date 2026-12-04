"use client";

import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faFacebookF,
  faXTwitter,
  faInstagram,
  faYoutube,
} from "@fortawesome/free-brands-svg-icons";
import {
  faEnvelope,
  faLocationDot,
  faPhone,
  faArrowRight,
  faNewspaper
} from "@fortawesome/free-solid-svg-icons";
import Link from "next/link";
import SubscribeForm from "@/components/newsletter/SubscribeForm";

function Footer({ year }) {
  return (
    <footer className="bg-[#071B3B] text-white mt-10">

      {/* Main Footer */}
      <div className="px-5 md:px-8 lg:px-12 py-12">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10">

          {/* Brand */}
          <div>
            <Link href="/" className="inline-flex items-center gap-3 mb-5">
              <span className="text-3xl font-extrabold tracking-tight">
                <FontAwesomeIcon icon={faNewspaper} className="text-xl md:text-3xl text-[#E51C2A] mr-2"/>
                 DAILY{" "}
                <span className="text-[#E7192D]">BRIEF</span>
              </span>
            </Link>

            <p className="text-sm text-gray-300 leading-7">
              Breaking News. Clear Perspectives. Stay informed with trusted
              reporting, thoughtful analysis, and the latest updates from
              Sri Lanka and around the world.
            </p>

            {/* Social Media */}
            <div className="flex items-center gap-3 mt-6">
              <a
                aria-label="Facebook"
                className="w-9 h-9 flex items-center justify-center rounded-full border border-slate-500 hover:bg-[#E7192D] hover:border-[#E7192D] transition"
              >
                <FontAwesomeIcon icon={faFacebookF} />
              </a>

              <a
                aria-label="X"
                className="w-9 h-9 flex items-center justify-center rounded-full border border-slate-500 hover:bg-[#E7192D] hover:border-[#E7192D] transition"
              >
                <FontAwesomeIcon icon={faXTwitter} />
              </a>

              <a
                aria-label="Instagram"
                className="w-9 h-9 flex items-center justify-center rounded-full border border-slate-500 hover:bg-[#E7192D] hover:border-[#E7192D] transition"
              >
                <FontAwesomeIcon icon={faInstagram} />
              </a>

              <a
                aria-label="YouTube"
                className="w-9 h-9 flex items-center justify-center rounded-full border border-slate-500 hover:bg-[#E7192D] hover:border-[#E7192D] transition"
              >
                <FontAwesomeIcon icon={faYoutube} />
              </a>
            </div>
          </div>

          {/* Quick Links */}
          <div>
            <h3 className="text-lg font-bold mb-5">
              Quick Links
              <span className="block w-10 h-1 bg-[#E7192D] mt-2 rounded-full" />
            </h3>

            <ul className="space-y-3 text-sm text-gray-300">
              <li>
                <Link href="/" className="hover:text-[#E7192D] transition">
                  Home
                </Link>
              </li>
              <li>
                <Link href="/about" className="hover:text-[#E7192D] transition">
                  About Us
                </Link>
              </li>
              <li>
                <Link href="/contact" className="hover:text-[#E7192D] transition">
                  Contact Us
                </Link>
              </li>
              <li>
                <Link href="/login" className="hover:text-[#E7192D] transition">
                  Journalist Login
                </Link>
              </li>
              <li>
                <Link href="/subscribe" className="hover:text-[#E7192D] transition">
                  Subscribe
                </Link>
              </li>
            </ul>
          </div>

          {/* Categories */}
          <div>
            <h3 className="text-lg font-bold mb-5">
              News Categories
              <span className="block w-10 h-1 bg-[#E7192D] mt-2 rounded-full" />
            </h3>

            <ul className="space-y-3 text-sm text-gray-300">
              <li>
                <Link href="/politics" className="hover:text-[#E7192D] transition">
                  Politics
                </Link>
              </li>
              <li>
                <Link href="/business" className="hover:text-[#E7192D] transition">
                  Business
                </Link>
              </li>
              <li>
                <Link href="/technology" className="hover:text-[#E7192D] transition">
                  Technology
                </Link>
              </li>
              <li>
                <Link href="/world" className="hover:text-[#E7192D] transition">
                  World
                </Link>
              </li>
              <li>
                <Link href="/culture" className="hover:text-[#E7192D] transition">
                  Culture
                </Link>
              </li>
              <li>
                <Link href="/sports" className="hover:text-[#E7192D] transition">
                  Sports
                </Link>
              </li>
            </ul>
          </div>

          {/* Contact & Newsletter */}
          <div>
            <h3 className="text-lg font-bold mb-5">
              Stay Connected
              <span className="block w-10 h-1 bg-[#E7192D] mt-2 rounded-full" />
            </h3>

            <div className="space-y-4 text-sm text-gray-300">
              <p className="flex items-start gap-3">
                <FontAwesomeIcon
                  icon={faEnvelope}
                  className="text-[#E7192D] mt-1"
                />
                <span>info@dailybrief.lk</span>
              </p>

              <p className="flex items-start gap-3">
                <FontAwesomeIcon
                  icon={faPhone}
                  className="text-[#E7192D] mt-1"
                />
                <span>+94 XX XXX XXXX</span>
              </p>

              <p className="flex items-start gap-3">
                <FontAwesomeIcon
                  icon={faLocationDot}
                  className="text-[#E7192D] mt-1"
                />
                <span>Sri Lanka</span>
              </p>
            </div>

            <h4 className="font-semibold mt-6 mb-2">
              Get daily news updates
            </h4>

            <SubscribeForm formClassName="flex items-center gap-2"
              inputClassName="min-w-0 w-full px-3 py-2.5 rounded-md bg-white text-[#071B3B] text-xs outline-none focus:ring-2 focus:ring-[#E7192D]"
              buttonClassName="shrink-0 w-10 h-10 flex items-center justify-center rounded-md bg-[#E7192D] hover:bg-red-700 transition" compact>
              <FontAwesomeIcon icon={faArrowRight} aria-hidden="true" />
            </SubscribeForm>
          </div>

        </div>
      </div>

      {/* Bottom Bar */}
      <div className="border-t border-slate-700">
        <div className="px-5 md:px-8 lg:px-12 py-5 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-gray-400">

          <p className="text-center md:text-left">
            © {year} Daily Brief. All rights reserved.
          </p>

          <div className="flex flex-wrap justify-center gap-5">
            <Link href="/privacy-policy" className="hover:text-white transition">
              Privacy Policy
            </Link>
            <Link href="/terms" className="hover:text-white transition">
              Terms & Conditions
            </Link>
            <Link href="/editorial-policy" className="hover:text-white transition">
              Editorial Policy
            </Link>
          </div>

          <p>
            Powered by <span className="text-white font-semibold">Daily Brief</span>
          </p>

        </div>
      </div>

    </footer>
  );
}

export default Footer;
