import Link from "next/link";
export default function NotFound() {
  return <main className="bg-[#F4F8FC] px-4 py-10 text-[#071B3B] sm:py-16">
    <section className="mx-auto max-w-lg rounded-xl border border-[#DCE6F1] bg-white p-6 text-center sm:p-8">
      <h1 className="text-3xl font-bold" style={{ fontFamily: "Georgia, serif" }}>Page not found</h1>
      <p className="mt-3 text-sm leading-6 text-[#304867]">This page may have moved or is no longer available.</p>
      <Link href="/" className="mt-5 inline-flex min-h-11 items-center rounded-md bg-[#071B3B] px-4 text-sm font-semibold text-white hover:bg-[#102B55] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#071B3B]">Return to Daily Brief</Link>
    </section>
  </main>;
}
