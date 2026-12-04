import { Suspense } from "react";
import CategoryNews from "@/components/news/CategoryNews";
import NewsState from "@/components/news/NewsState";

export default function Culture({ searchParams }) {
  return (
    <main>
      <section className="bg-[#F4F8FC] px-4 pt-6 md:px-8 md:pt-8 lg:px-12">
        {/* Page Heading */}
        <div className="mb-6">
          <p className="text-[#E7192D] text-xs md:text-sm font-bold mb-2">
            <span className="inline-block w-7 h-[3px] bg-[#E7192D] rounded mr-2 align-middle" />
            LATEST CULTURE NEWS
          </p>

          <h1
            className="text-4xl md:text-5xl font-bold text-[#071B3B] leading-tight"
            style={{ fontFamily: "'Georgia', serif" }}
          >
            Culture
          </h1>

          <p className="text-[#304867] text-sm md:text-base leading-7 mt-3 max-w-2xl">
            Discover stories about arts, literature, film, music, heritage,
            traditions and the creative people shaping culture in Sri Lanka
            and around the world.
          </p>
        </div>
      </section>
      <Suspense fallback={<div className="px-4 py-6 md:px-8 lg:px-12"><NewsState loading>Loading Culture news...</NewsState></div>}>
        <CategoryNews category="Culture" searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
