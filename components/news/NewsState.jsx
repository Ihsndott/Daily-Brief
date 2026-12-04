export default function NewsState({ children, loading = false }) {
  return <p role={loading ? "status" : undefined} className="rounded-lg border border-[#E0E8F2] bg-white p-5 text-sm text-[#456080]">{children}</p>;
}
