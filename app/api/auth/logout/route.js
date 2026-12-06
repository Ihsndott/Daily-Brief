export async function POST(request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return Response.json({ message: "Invalid request origin" }, { status: 403 });
  const origin = request.headers.get("origin");
  // Next's internal request URL can use localhost while the browser uses
  // 127.0.0.1 or a reverse-proxy host. Validate against the incoming Host.
  const host = request.headers.get("host") || new URL(request.url).host;
  if (origin) {
    try {
      if (new URL(origin).host !== host) return Response.json({ message: "Invalid request origin" }, { status: 403 });
    } catch { return Response.json({ message: "Invalid request origin" }, { status: 403 }); }
  }
  return Response.json({ message: "Logged out" }, { headers: {
    "Cache-Control": "no-store",
    "Set-Cookie": `dailyBriefSession=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${process.env.NODE_ENV === "production" ? "; Secure" : ""}`,
  } });
}
