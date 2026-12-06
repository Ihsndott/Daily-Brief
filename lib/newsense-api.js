import { ApiError } from "./api.js";
import { GeminiError } from "./gemini-generation.js";
import { createToolProtection, sharedLimitResponse } from "./shared-rate-limit.js";

const probe = {
  prompt: 'This is a connection check. Return the JSON object {"ok":true}.',
  schema: { type: "object", properties: { ok: { type: "boolean" } }, required: ["ok"], additionalProperties: false },
  validate: result => result?.ok === true && Object.keys(result).length === 1,
  maxOutputTokens: 256,
};

const json = (data, status, extra = {}) => Response.json(data, {
  status, headers: { "Cache-Control": "no-store", ...extra },
});

async function hasRequestBody(request) {
  if (Number(request.headers.get("content-length")) > 0) return true;
  if (!request.body) return false;
  // Next.js can present an empty POST as a stream. Read at most one chunk.
  const reader = request.body.getReader();
  let timer;
  try {
    const chunk = await Promise.race([
      reader.read(),
      new Promise(resolve => { timer = setTimeout(() => resolve(null), 1000); }),
    ]);
    return chunk?.done !== true;
  } catch { return true; }
  finally {
    clearTimeout(timer);
    void reader.cancel().catch(() => {});
  }
}

export function createNewsSenseTest({ authenticateToken, generate, sharedLimits, now = Date.now }) {
  const protect = createToolProtection(sharedLimits, "gemini-test", 3, 12, "test_in_progress", now);

  return async function testConnection(request) {
    const bearer = /^Bearer ([^\s]+)$/.exec(request.headers.get("authorization") || "");
    if (!bearer) return json({ message: "Please sign in." }, 401);
    let user;
    try { user = await authenticateToken(bearer[1]); }
    catch (error) {
      if (error instanceof ApiError && [401, 403].includes(error.status)) {
        return json({ message: error.status === 401 ? "Your session is invalid or expired." : "Admin access required." }, error.status);
      }
      return json({ message: "Could not verify your session. Try again later." }, 503);
    }
    if (user?.role !== "Admin") return json({ message: "Admin access required." }, 403);
    if (await hasRequestBody(request)) return json({ message: "This connection test takes no request body." }, 400);

    let release;
    try {
      release = await protect(String(user._id));
      await generate(probe);
      return json({ ok: true, message: "Gemini connection verified." }, 200);
    } catch (error) {
      const limited = sharedLimitResponse(error);
      if (limited) return limited;
      if (error instanceof GeminiError) return json({ code: error.code, message: error.message }, error.status);
      return json({ code: "service_unavailable", message: "Gemini is temporarily unavailable. Try again later." }, 503);
    } finally { await release?.(); }
  };
}
