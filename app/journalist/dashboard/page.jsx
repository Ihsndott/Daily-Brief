import JournalistDashboard from "@/components/journalist/JournalistDashboard";
export default function JournalistDashboardPage() {
  return <JournalistDashboard year={new Date().toLocaleDateString("en-US", { year: "numeric", timeZone: "Asia/Colombo" })} />;
}
