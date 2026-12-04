import "server-only";
import { validWebUrl } from "./article-fields.js";

export function siteOrigin() {
  const configured = process.env.FRONTEND_URL?.trim();
  return validWebUrl(configured) ? new URL(configured).origin : undefined;
}
