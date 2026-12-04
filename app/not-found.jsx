import Link from "next/link";
export default function NotFound() {
  return <main className="px-5 py-20 text-center text-[#071B3B]"><h1 className="text-3xl font-bold">Page not found</h1><Link href="/" className="mt-6 inline-block text-[#E7192D]">Return to Daily Brief</Link></main>;
}
