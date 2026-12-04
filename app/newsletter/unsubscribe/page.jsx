import SubscriptionAction from "@/components/newsletter/SubscriptionAction";
export const metadata = { title: "Unsubscribe | Daily Brief", robots: { index: false, follow: false }, referrer: "no-referrer" };
export default function UnsubscribeNewsletter() {
  return <SubscriptionAction action="unsubscribe" />;
}
