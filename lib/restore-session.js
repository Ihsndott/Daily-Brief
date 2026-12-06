import { ApiError } from "./api.js";

const json = (data, status) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

export function createSessionRestore({ readCookie, authenticateToken }) {
  return async function restore(request) {
    const host = request.headers.get("host") || new URL(request.url).host;
    const origin = request.headers.get("origin");
    const site = request.headers.get("sec-fetch-site");
    // A same-origin browser POST with a custom header is required. No CORS response is provided.
    try {
      if (!origin || new URL(origin).host !== host || (site && site !== "same-origin") ||
          request.headers.get("x-daily-brief-session") !== "restore") {
        return json({ message: "Invalid session request." }, 403);
      }
    } catch { return json({ message: "Invalid session request." }, 403); }
    try {
      const token = await readCookie();
      const user = await authenticateToken(token);
      return json({ token, role: user.role }, 200);
    } catch (error) {
      if (error instanceof ApiError) return json({ message: "Please sign in again." }, error.status);
      return json({ message: "Unable to verify your session. Please try again." }, 503);
    }
  };
}
