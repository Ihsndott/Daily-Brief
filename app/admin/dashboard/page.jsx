import AdminDashboard from "@/components/admin/AdminDashboard";
export default function AdminDashboardPage() {
  const now = new Date();
  const timeZone = "Asia/Colombo";
  return <AdminDashboard today={now.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone })} currentTime={now.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", timeZone })} year={now.toLocaleDateString("en-US", { year: "numeric", timeZone })} />;
}
