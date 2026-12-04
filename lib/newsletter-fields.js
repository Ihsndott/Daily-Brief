export const SUBSCRIBER_STATUSES = ["pending", "active", "unsubscribed"];
export const NEWSLETTER_FREQUENCIES = ["Daily", "Weekly"];
export const CAMPAIGN_STATUSES = ["draft", "sending", "sent", "partially_failed", "failed"];
export const NEWSLETTER_AUDIENCE_LIMIT = 25;

export function normalizeNewsletterEmail(value) {
  if (typeof value !== "string" || /[\r\n\u0000-\u001f\u007f]/.test(value)) return null;
  const email = value.trim().toLowerCase();
  const [local, domain, extra] = email.split("@");
  if (extra !== undefined || !local || local.length > 64 || email.length > 254 ||
      !/^[a-z0-9!#$%&'*+\/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+\/=?^_`{|}~-]+)*$/i.test(local) ||
      !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(domain || "")) return null;
  return email;
}
