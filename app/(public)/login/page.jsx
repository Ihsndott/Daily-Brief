import Login from "@/components/auth/Login";
export default async function LoginPage({ searchParams }) {
  return <Login expired={(await searchParams).expired === "1"} />;
}
