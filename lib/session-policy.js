export const SESSION_SECONDS = 3600;
export const SESSION_WARNING_MS = 5 * 60 * 1000;
export const SESSION_EXPIRED_MESSAGE = "Your session has expired. Please log in again.";
export const sessionKeys = { Admin: "adminToken", Journalist: "journalistToken" };

// This is a display deadline only. The existing server JWT verification remains authoritative.
export function sessionDeadline(token) {
  if (typeof token !== "string") return 0;
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return Number.isSafeInteger(payload.exp) && payload.exp > 0 ? payload.exp * 1000 : 0;
  } catch { return 0; }
}
