import { articleText, sanitizeArticleContent } from "./article-content.js";
import { validImage, validWebUrl } from "./article-fields.js";
import { articlePath } from "./public-articles.js";
import { ApiError } from "./api.js";
import { newsletterSecret } from "./newsletter-validation.js";

const html = value => String(value).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
const linkButton = (url, label) => `<a href="${html(url)}" style="display:inline-block;padding:11px 18px;background:#b91528;color:white;text-decoration:none;border-radius:4px;font-weight:bold">${html(label)}</a>`;
const frame = body => `<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0;background:#edf3f9;font:16px Arial,sans-serif;color:#071b3b"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center"><table role="presentation" width="100%" style="max-width:600px;background:white" cellspacing="0" cellpadding="0"><tr><td style="padding:22px;background:#071b3b;color:white;font-size:22px;font-weight:bold">DAILY <span style="color:#ff6676">BRIEF</span></td></tr><tr><td style="padding:24px;line-height:1.6">${body}</td></tr><tr><td style="padding:20px;color:#456080;background:#edf3f9;font-size:13px">Daily Brief editorial newsletter · Sri Lanka</td></tr></table></td></tr></table></body></html>`;

export function mailSettings(env) {
  const value = env.FRONTEND_URL?.trim();
  const site = validWebUrl(value) ? new URL(value) : null;
  const loopback = site && ["localhost", "127.0.0.1", "[::1]"].includes(site.hostname);
  if (!site || (site.protocol !== "https:" && !loopback) || !env.EMAIL_USER || !env.EMAIL_PASSWORD || !newsletterSecret(env)) {
    throw new ApiError(503, "Newsletter email is temporarily unavailable.");
  }
  return { origin: site.origin, from: { name: "Daily Brief", address: env.EMAIL_USER } };
}

export function confirmationEmail({ from, origin, to, token }) {
  const url = `${origin}/newsletter/confirm#token=${token}`;
  return {
    from, to, subject: "Confirm your Daily Brief subscription",
    text: `Welcome to Daily Brief. Confirm to receive curated news updates: ${url}\n\nThis link expires in 24 hours. If you did not subscribe, ignore this email.`,
    html: frame(`<h1>Welcome to Daily Brief</h1><p>Confirm your email address to receive curated Daily Brief news updates.</p><p>${linkButton(url, "Confirm Subscription")}</p><p>This link expires in 24 hours. If you did not subscribe, you can ignore this email.</p>`),
  };
}

export function campaignEmail({ from, origin, to, campaign, articles, token }) {
  const subscriptionUrl = `${origin}/newsletter/unsubscribe${token ? `#token=${token}` : ""}`;
  const subject = token ? campaign.subject : `[Test] ${campaign.subject}`;
  const intro = sanitizeArticleContent(campaign.content, { httpsOnly: true });
  const stories = articles.map(article => {
    const url = new URL(articlePath(article.slug), origin).href;
    const src = article.featuredImage && validImage(article.featuredImage) ? new URL(article.featuredImage, origin) : null;
    const image = src && src.protocol === "https:" ? `<img alt="" width="550" src="${html(src.href)}" style="display:block;width:100%;max-width:550px;height:auto;border:0">` : "";
    return { text: `${article.title}\n${article.summary}\nRead more: ${url}`, html: `<div style="border-top:1px solid #dce6f1;margin-top:20px;padding-top:16px">${image}<h2>${html(article.title)}</h2><p>${html(article.summary)}</p><a href="${html(url)}" style="color:#174a8b">Read More</a></div>` };
  });
  return {
    from, to, subject,
    text: [subject, articleText(intro), ...stories.map(story => story.text), `Visit Daily Brief: ${origin}`, token ? `Unsubscribe: ${subscriptionUrl}` : "Test message. No subscriber was contacted."].join("\n\n"),
    html: frame(`<h1>${html(subject)}</h1><div style="white-space:pre-line">${intro}</div>${stories.map(story => story.html).join("")}<p>${linkButton(origin, "Visit Website")}</p>${token ? `<p><a href="${html(subscriptionUrl)}" style="color:#456080">Unsubscribe</a></p>` : "<p>Test message. No subscriber was contacted.</p>"}`),
    ...(token && { headers: { "List-Unsubscribe": `<${subscriptionUrl}>` } }),
  };
}
