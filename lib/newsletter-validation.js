import { createHash, createHmac, randomBytes } from "node:crypto";
import { ApiError } from "./api.js";
import { ARTICLE_CATEGORIES } from "./article-fields.js";
import { validObjectId } from "./article-validation.js";
import { articleText, sanitizeArticleContent } from "./article-content.js";
import { NEWSLETTER_FREQUENCIES, normalizeNewsletterEmail } from "./newsletter-fields.js";

export const newToken = () => randomBytes(32).toString("base64url");
export const digestToken = token => createHash("sha256").update(token).digest("hex");
export const validToken = value => typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);
export const newsletterSecret = env => env.NEWSLETTER_TOKEN_SECRET || env.JWT_SECRET;
export const unsubscribeToken = (secret, id, nonce) => createHmac("sha256", secret)
  .update(`daily-brief/newsletter/unsubscribe/v1:${id}:${nonce}`).digest("base64url");
const maximumBodyBytes = 20_000;

export async function newsletterBody(request, fields) {
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    throw new ApiError(415, "Send a JSON request body.");
  }
  if (Number(request.headers.get("content-length")) > maximumBodyBytes) throw new ApiError(413, "The request is too large.");
  const reader = request.body?.getReader();
  if (!reader) throw new ApiError(400, "Provide a request body.");
  let size = 0;
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let text = "";
  let value;
  try {
    for (;;) {
      const item = await reader.read();
      if (item.done) break;
      size += item.value.byteLength;
      if (size > maximumBodyBytes) {
        void reader.cancel().catch(() => {});
        throw new ApiError(413, "The request is too large.");
      }
      text += decoder.decode(item.value, { stream: true });
    }
    value = JSON.parse(text + decoder.decode());
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(400, "Invalid JSON request body.");
  } finally { reader.releaseLock(); }
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).some(key => !fields.includes(key))) {
    throw new ApiError(400, "The request contains unsupported fields.");
  }
  return value;
}

export function newsletterEmail(value) {
  const email = normalizeNewsletterEmail(value);
  if (!email) throw new ApiError(400, "Enter a valid email address.");
  return email;
}

export function subscriptionFields(input) {
  const email = newsletterEmail(input.email);
  const categories = input.categories === undefined ? ARTICLE_CATEGORIES : input.categories;
  const frequency = input.frequency === undefined ? "Daily" : input.frequency;
  if (!Array.isArray(categories) || !categories.length || categories.length > ARTICLE_CATEGORIES.length ||
      !categories.every(category => ARTICLE_CATEGORIES.includes(category))) throw new ApiError(400, "Choose at least one valid category.");
  if (!NEWSLETTER_FREQUENCIES.includes(frequency)) throw new ApiError(400, "Choose Daily or Weekly.");
  if (input.consent !== true) throw new ApiError(400, "Confirm that you want to receive newsletter emails.");
  return { email, categories: [...new Set(categories)], frequency };
}

export function campaignFields(input) {
  if (typeof input.subject !== "string" || /[\u0000-\u001f\u007f]/.test(input.subject) || !input.subject.trim() || input.subject.trim().length > 150) {
    throw new ApiError(400, "Enter a subject of 1–150 characters on one line.");
  }
  if (typeof input.content !== "string" || input.content.length > 12000) throw new ApiError(400, "The introduction must be text of at most 12,000 characters.");
  const content = sanitizeArticleContent(input.content, { httpsOnly: true });
  if (!articleText(content) || content.length > 12000) throw new ApiError(400, "Enter a newsletter introduction of at most 12,000 characters.");
  const selectedArticles = input.selectedArticles === undefined ? [] : input.selectedArticles;
  if (!Array.isArray(selectedArticles) || selectedArticles.length > 12 || !selectedArticles.every(validObjectId)) {
    throw new ApiError(400, "Choose up to 12 published articles.");
  }
  return { subject: input.subject.trim(), content, selectedArticles: [...new Set(selectedArticles.map(id => id.toLowerCase()))] };
}

export function newsletterVersion(value) {
  const date = new Date(typeof value === "string" ? value : NaN);
  if (!Number.isFinite(date.getTime()) || date.toISOString() !== value) throw new ApiError(400, "Reload the newsletter draft to get its current version.");
  return date;
}
