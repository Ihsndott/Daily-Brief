export const ARTICLE_CATEGORIES = ["Politics", "Business", "Technology", "World", "Culture", "Sports"];
export const ARTICLE_STATUSES = ["draft", "pending_review", "changes_requested", "approved", "published", "rejected"];
export const EDITABLE_STATUSES = ["draft", "changes_requested"];
export const EDITORIAL_FEEDBACK = { min: 10, max: 2000 };
export const ARTICLE_LIMITS = {
  title: { min: 5, max: 200 }, summary: { min: 10, max: 500 },
  content: { min: 50, max: 100000 }, slug: { min: 1, max: 220 },
  featuredImage: { min: 0, max: 2048 }, imageAttribution: { min: 0, max: 500 },
};

export function validWebUrl(value) {
  if (typeof value !== "string" || /[\\\s\u0000-\u001f]/.test(value)) return false;
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password;
  } catch { return false; }
}

export function validImage(value) {
  if (value === "") return true;
  if (typeof value !== "string" || /[\\\s\u0000-\u001f]/.test(value)) return false;
  return (value.startsWith("/") && !value.startsWith("//")) || validWebUrl(value);
}
