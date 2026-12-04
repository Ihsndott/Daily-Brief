import SubscriptionAction from "@/components/newsletter/SubscriptionAction";
export const metadata = { title: "Confirm Subscription | Daily Brief", robots: { index: false, follow: false }, referrer: "no-referrer" };
export default function ConfirmSubscription() {
  return <SubscriptionAction action="confirm" />;
}
