"use client";


import { useState } from "react";
import { useNewsletterSubscription } from "@/components/newsletter/SubscribeForm";
import { ARTICLE_CATEGORIES as categories } from "@/lib/article-fields";
import Link from "next/link";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faNewspaper,
  faEnvelope,
  faCheck,
  faArrowRight,
  faBolt,
  faGlobe,
  faBookmark,
  faCalendarDays,
  faClock,
} from "@fortawesome/free-solid-svg-icons";

function Subscribe() {
  const [selectedCategories, setSelectedCategories] = useState(categories);
  const [frequency, setFrequency] = useState("Daily");
  const { email, setEmail, message, isSuccess, loading, subscribe } = useNewsletterSubscription({
    categories: selectedCategories,
    frequency,
  });

  const toggleCategory = (category) => {
    setSelectedCategories((previous) =>
      previous.includes(category)
        ? previous.filter((item) => item !== category)
        : [...previous, category]
    );
  };

  return (
    <div className="min-h-screen bg-[#F4F8FC] text-[#304867]">
      {/* Header */}
      <header className="bg-white border-b border-[#DCE6F1]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-[76px] flex items-center justify-end">
           <Link
            href="/"
            className="text-xs sm:text-sm font-semibold text-[#304867] hover:text-[#E7192D] transition"
          >
            <span className="hidden sm:inline">Back to </span>
            News Portal
            <FontAwesomeIcon icon={faArrowRight} className="ml-2" />
          </Link>
        </div>
      </header>

      {/* Hero */}
      <section className="bg-[#071B3B] text-white relative overflow-hidden">
        <div className="absolute -right-20 -top-20 w-72 h-72 rounded-full border-[35px] border-white/5" />
        <div className="absolute -left-20 -bottom-36 w-80 h-80 rounded-full border-[35px] border-white/5" />

        <div className="relative max-w-5xl mx-auto px-5 py-16 sm:py-20 text-center">
          <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-[#F04B5C]">
            <FontAwesomeIcon icon={faEnvelope} />
            The Daily Brief Newsletter
          </span>

          <h1
            className="text-3xl sm:text-5xl lg:text-6xl font-bold leading-tight mt-5"
            style={{ fontFamily: "Georgia, serif" }}
          >
            The world, in
            <br />
            <span className="text-[#F04B5C]">your inbox.</span>
          </h1>

          <p className="max-w-2xl mx-auto mt-6 text-sm sm:text-base text-blue-100 leading-7">
            Start your day informed. Get the latest headlines, important
            developments, and stories that matter, delivered straight to you.
          </p>

          <a
            href="#newsletter-form"
            className="inline-flex items-center gap-3 mt-8 bg-[#E7192D] hover:bg-[#C91427] text-white px-7 py-3.5 rounded-md font-semibold text-sm transition"
          >
            Subscribe to Newsletter
            <FontAwesomeIcon icon={faArrowRight} />
          </a>

          <p className="text-xs text-blue-200 mt-4">
            Free to join · Choose your interests · Unsubscribe anytime
          </p>
        </div>
      </section>

      {/* Newsletter benefits */}
      <section className="max-w-6xl mx-auto px-5 py-12 sm:py-16">
        <div className="text-center mb-10">
          <p className="text-[#E7192D] text-xs font-bold uppercase tracking-[0.2em]">
            Why Join Us?
          </p>

          <h2
            className="text-2xl sm:text-3xl font-bold text-[#071B3B] mt-3"
            style={{ fontFamily: "Georgia, serif" }}
          >
            A smarter way to stay informed
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-7">
          <div className="bg-white border border-[#DCE6F1] rounded-xl p-6 text-center">
            <div className="w-14 h-14 mx-auto rounded-full bg-red-50 flex items-center justify-center">
              <FontAwesomeIcon
                icon={faBolt}
                className="text-[#E7192D] text-xl"
              />
            </div>
            <h3 className="text-lg font-bold text-[#071B3B] mt-4">
              Important Headlines
            </h3>
            <p className="text-sm text-[#7185A2] leading-6 mt-2">
              Catch up on significant stories without spending hours searching
              across different sources.
            </p>
          </div>

          <div className="bg-white border border-[#DCE6F1] rounded-xl p-6 text-center">
            <div className="w-14 h-14 mx-auto rounded-full bg-red-50 flex items-center justify-center">
              <FontAwesomeIcon
                icon={faBookmark}
                className="text-[#E7192D] text-xl"
              />
            </div>
            <h3 className="text-lg font-bold text-[#071B3B] mt-4">
              Your Interests
            </h3>
            <p className="text-sm text-[#7185A2] leading-6 mt-2">
              Choose your favourite categories and receive news that matches
              what you want to read.
            </p>
          </div>

          <div className="bg-white border border-[#DCE6F1] rounded-xl p-6 text-center">
            <div className="w-14 h-14 mx-auto rounded-full bg-red-50 flex items-center justify-center">
              <FontAwesomeIcon
                icon={faGlobe}
                className="text-[#E7192D] text-xl"
              />
            </div>
            <h3 className="text-lg font-bold text-[#071B3B] mt-4">
              A Wider Perspective
            </h3>
            <p className="text-sm text-[#7185A2] leading-6 mt-2">
              Explore stories across politics, business, technology, world
              affairs, culture, and sports.
            </p>
          </div>
        </div>
      </section>

      {/* Newsletter form */}
      <section
        className="bg-white border-y border-[#DCE6F1]"
      >
        <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-8">
            <div className="rounded-xl border border-[#DCE6F1] bg-white p-4 sm:p-6">
              <span className="mb-3 inline-grid size-12 place-items-center rounded-xl bg-red-50 text-xl text-[#E7192D]">
                <FontAwesomeIcon icon={faEnvelope} aria-hidden="true" />
              </span>
              <p className="text-[#E7192D] text-xs font-bold uppercase tracking-[0.2em]">
                Stay in the Loop
              </p>

              <h2
                className="mt-2 text-2xl font-bold leading-tight text-[#071B3B] sm:text-3xl"
                style={{ fontFamily: "Georgia, serif" }}
              >
                Good journalism.
                <br />
                Delivered to you.
              </h2>

              <p className="mt-3 text-sm leading-6 text-[#456080]">
                Sign up for the Daily Brief newsletter and receive curated
                updates on the topics you care about. Choose how often you
                would like to hear from us.
              </p>

              <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
                {[
                  "News updates delivered by email",
                  "Select your preferred news categories",
                  "Choose daily or weekly delivery",
                  "Unsubscribe whenever you like",
                ].map((item) => (
                  <div key={item} className="flex items-start gap-3">
                    <span className="w-5 h-5 shrink-0 rounded-full bg-red-50 flex items-center justify-center mt-0.5">
                      <FontAwesomeIcon
                        icon={faCheck}
                        className="text-[#E7192D] text-[10px]"
                      />
                    </span>
                    <p className="text-sm text-[#456080]">{item}</p>
                  </div>
                ))}
              </div>
            </div>

            <section id="newsletter-form" aria-labelledby="newsletter-heading" tabIndex={-1}
              className="min-w-0 scroll-mt-3 rounded-xl border border-[#DCE6F1] bg-[#F4F8FC] p-4 shadow-sm focus-visible:outline-2 focus-visible:outline-[#174A8B] sm:p-6">
              <h3
                id="newsletter-heading"
                className="text-2xl font-bold text-[#071B3B]"
                style={{ fontFamily: "Georgia, serif" }}
              >
                Join our newsletter
              </h3>

              <p className="mb-4 mt-2 text-sm text-[#456080]">
                Fill in your details to personalise your news updates.
              </p>

              <form onSubmit={subscribe} aria-describedby="newsletter-consent" className="space-y-6">
                <div>
                  <label
                    htmlFor="newsletter-email"
                    className="block text-sm font-semibold text-[#071B3B] mb-2"
                  >
                    Email Address <span className="text-[#E7192D]">*</span>
                  </label>

                  <div className="relative">
                    <FontAwesomeIcon
                      icon={faEnvelope}
                      className="absolute left-4 top-1/2 -translate-y-1/2 text-[#7185A2]"
                    />
                    <input
                      id="newsletter-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      autoComplete="email"
                      required
                      className="w-full pl-11 pr-4 py-3 bg-white border border-[#DCE6F1] rounded-md text-sm text-[#071B3B] outline-none focus:border-[#E7192D] focus:ring-1 focus:ring-[#E7192D]"
                    />
                  </div>
                </div>

                <fieldset>
                  <legend className="text-sm font-semibold text-[#071B3B] mb-3">
                    Choose Your News Interests
                  </legend>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {categories.map((category) => {
                      const checked = selectedCategories.includes(category);

                      return (
                        <label
                          key={category}
                          className={`flex items-center gap-2.5 p-3 rounded-md border cursor-pointer transition ${
                            checked
                              ? "border-[#E7192D] bg-red-50"
                              : "border-[#DCE6F1] bg-white hover:border-[#9AACC3]"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleCategory(category)}
                            className="accent-[#E7192D] w-4 h-4"
                          />
                          <span className="text-xs sm:text-sm font-medium text-[#304867]">
                            {category}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>

                <fieldset>
                  <legend className="text-sm font-semibold text-[#071B3B] mb-3">
                    How Often?
                  </legend>

                  <div className="grid grid-cols-2 gap-3">
                    {["Daily", "Weekly"].map((item) => (
                      <label
                        key={item}
                        className={`flex items-center gap-3 p-3 rounded-md border cursor-pointer transition ${
                          frequency === item
                            ? "border-[#E7192D] bg-red-50"
                            : "border-[#DCE6F1] bg-white hover:border-[#9AACC3]"
                        }`}
                      >
                        <input
                          type="radio"
                          name="frequency"
                          value={item}
                          checked={frequency === item}
                          onChange={() => setFrequency(item)}
                          className="accent-[#E7192D] w-4 h-4"
                        />
                        <span className="text-sm font-medium text-[#304867]">
                          {item}
                        </span>
                      </label>
                    ))}
                  </div>
                </fieldset>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full flex items-center justify-center gap-3 bg-[#E7192D] hover:bg-[#C91427] disabled:opacity-60 text-white py-3.5 rounded-md font-semibold text-sm transition"
                >
                  {loading ? "Submitting..." : "Subscribe to Newsletter"}
                  {!loading && <FontAwesomeIcon icon={faArrowRight} />}
                </button>

                {message && (
                  <div
                    role="status"
                    className={`p-3 rounded-md text-sm ${
                      isSuccess
                        ? "bg-green-50 text-green-800 border border-green-200"
                        : "bg-red-50 text-red-700 border border-red-200"
                    }`}
                  >
                    {message}
                  </div>
                )}

                <p id="newsletter-consent" className="text-xs text-center text-[#7185A2] leading-5">
                  By subscribing, you agree to receive newsletter emails after confirming your address with
                  Daily Brief. You can unsubscribe at any time.
                </p>
              </form>
            </section>
          </div>
        </div>
      </section>


      {/* Footer */}
      <footer className="bg-white border-t border-[#DCE6F1]">
        <div className="max-w-7xl mx-auto px-5 py-6 flex flex-col sm:flex-row items-center justify-end gap-3">
          <div className="flex items-center gap-5 text-xs font-medium text-[#456080]">
            <Link href="/" className="hover:text-[#E7192D]">
              Home
            </Link>
            <Link href="/about" className="hover:text-[#E7192D]">
              About Us
            </Link>
           <a href="#newsletter-form" className="hover:text-[#E7192D] transition"> Newsletter </a>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default Subscribe;
