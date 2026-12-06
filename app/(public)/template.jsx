import { headers } from "next/headers";
import BreakingnewsTicker from "@/components/news/BreakingnewsTicker";
import PublicHeader from "@/components/layout/PublicHeader";

export default async function NewsTemplate({ children }) {
  const requestHeaders = await headers();
  const category = requestHeaders.get("x-daily-brief-category");
  return <>
    <PublicHeader><BreakingnewsTicker category={category} /></PublicHeader>
    {children}
  </>;
}
