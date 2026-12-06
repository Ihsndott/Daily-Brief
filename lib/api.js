import crypto from "node:crypto";
import { SESSION_SECONDS } from "./session-policy.js";
import { boundedJson, RequestBodyError } from "./bounded-json.js";
import { sharedLimitResponse } from "./shared-rate-limit.js";

export class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const json = (data, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
const digest = token => crypto.createHash("sha256").update(token).digest("hex");
// Match the normal bcrypt cost for unknown accounts without using a real user's hash.
const dummyPasswordHash = "$2b$12$F.dzrfrWFCGyC1aVzIExDeHWvKW8Q2I0vUXNEjU8Ao1f4fV1PkZaa";
const emailFormat = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

// Explicit dependencies allow tests to exercise the real handlers with fake
// database/email adapters; tests never import or connect to production services.
export function createApi({ User, connectDB, bcrypt, jwt, sendMail, env, sharedLimits }) {
  async function readBody(request, fields) {
    if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
      throw new ApiError(415, "Send a JSON request body.");
    }
    const body = await boundedJson(request, 8192);
    if (!body || typeof body !== "object" || Array.isArray(body) || Object.keys(body).some(key => !fields.includes(key))) {
      throw new ApiError(400, "Invalid JSON request body");
    }
    return body;
  }

  async function authenticateToken(token) {
    if (!token) throw new ApiError(401, "Access denied. Please log in.");
    let decoded;
    try { decoded = jwt.verify(token, env.JWT_SECRET, { algorithms: ["HS256"] }); }
    catch (error) {
      const failure = new ApiError(401, "Invalid or expired token.");
      if (error?.name === "TokenExpiredError") failure.code = "session_expired";
      throw failure;
    }
    if (!decoded || typeof decoded !== "object" || !/^[a-f\d]{24}$/i.test(decoded.userId || "")) throw new ApiError(401, "Invalid authentication token.");
    await connectDB();
    const user = await User.findById(decoded.userId);
    if (!user || !user.isActive) throw new ApiError(401, "User account not found or inactive.");
    if (user.role !== decoded.role || !["Admin", "Journalist"].includes(user.role)) throw new ApiError(401, "Invalid authentication token.");
    if (user.role === "Journalist" && !user.isApproved) throw new ApiError(403, "Your journalist account is not approved.");
    return user;
  }

  async function authenticate(request, role) {
    const header = request.headers.get("authorization");
    if (!header?.startsWith("Bearer ")) throw new ApiError(401, "Access denied. Please log in.");
    const user = await authenticateToken(header.slice(7));
    if (role && user.role !== role) throw new ApiError(403, "Admin access required");
    return user;
  }

  function endpoint(handler, failureMessage) {
    return async request => {
      let stage;
      try { return await handler(request, value => { stage = value; }); }
      catch (error) {
        const limited = sharedLimitResponse(error);
        if (limited) return limited;
        if (error instanceof ApiError || error instanceof RequestBodyError) return json({ message: error.message }, error.status);
        if (stage) {
          const code = ["ETIMEOUT", "ENOTFOUND", "ENODATA", "ECONNREFUSED", "ESERVFAIL", "ERR_INVALID_ARG_TYPE", "ERR_DNS_SET_SERVERS_FAILED", 13, 18]
            .includes(error?.code) ? error.code : "unknown";
          const type = ["TypeError", "MongoServerSelectionError", "MongoServerError", "MongoParseError", "MongooseError"]
            .includes(error?.name) ? error.name : "Error";
          const operation = ["querySrv", "queryTxt"].includes(error?.syscall) ? `, ${error.syscall}` : "";
          console.error(`Login failed during ${stage} (${type}, ${code}${operation})`);
        }
        return json({ message: failureMessage }, 500);
      }
    };
  }

  const login = endpoint(async (request, setStage) => {
    const site = request.headers.get("sec-fetch-site");
    if (site && site !== "same-origin") throw new ApiError(403, "Invalid request origin");
    setStage("request parsing");
    const { email, password } = await readBody(request, ["email", "password"]);
    if (typeof email !== "string" || email.length > 254 || !emailFormat.test(email.trim()) ||
        typeof password !== "string" || !password || password.length > 1024) return json({ message: "A valid email and password are required" }, 400);
    const normalized = email.trim().toLowerCase();
    await sharedLimits?.consume("login", "global", 120, 60_000);
    const refund = await sharedLimits?.consume("login-account", normalized, 10, 900_000);
    setStage("database connection");
    await connectDB();
    setStage("user lookup");
    const user = await User.findOne({ email: normalized }).select("+password");
    setStage("password verification");
    const matches = await bcrypt.compare(password, user?.isActive ? user.password : dummyPasswordHash);
    if (!user?.isActive || !matches) return json({ message: "Invalid email or password" }, 401);
    if (user.role === "Journalist" && !user.isApproved) return json({ message: "Your account has not been approved yet" }, 403);
    setStage("JWT signing");
    const token = jwt.sign({ userId: user._id, role: user.role }, env.JWT_SECRET, { expiresIn: SESSION_SECONDS, algorithm: "HS256" });
    await refund?.();
    setStage("session response");
    const response = json({ message: "Login successful", token, user: { id: user._id, name: user.name, email: user.email, role: user.role } });
    // Keep the original bearer response/storage contract and add an HttpOnly
    // session for server-side dashboard guards; no private UI is sent first.
    response.headers.append("Set-Cookie", `dailyBriefSession=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_SECONDS}${env.NODE_ENV === "production" ? "; Secure" : ""}`);
    return response;
  }, "Server error during login");

  const listJournalists = endpoint(async request => {
    await authenticate(request, "Admin");
    const journalists = await User.find({ role: "Journalist" }).select("name email role isApproved isActive createdAt").sort({ createdAt: -1 });
    return json({ journalists: journalists.map(user => ({
      id: user._id, name: user.name, email: user.email, role: user.role,
      isActive: user.isActive,
      invitationStatus: user.isApproved && user.isActive ? "Active" : user.isApproved ? "Inactive" : "Invitation Pending",
      createdAt: user.createdAt,
    })) });
  }, "Could not retrieve journalists");

  const invite = endpoint(async request => {
    const admin = await authenticate(request, "Admin");
    const { name, email } = await readBody(request, ["name", "email"]);
    if (typeof name !== "string" || !name.trim() || name.length > 120 || typeof email !== "string" ||
        email.length > 254 || !emailFormat.test(email.trim())) return json({ message: "Name and a valid email are required" }, 400);
    await sharedLimits?.consume("invite", "global", 20, 900_000);
    await sharedLimits?.consume("invite-account", String(admin._id), 8, 900_000);
    const normalizedEmail = email.trim().toLowerCase();
    if (await User.findOne({ email: normalizedEmail })) return json({ message: "An account with this email already exists" }, 409);
    const setupUrl = new URL("/set-password", env.FRONTEND_URL);
    const invitationToken = crypto.randomBytes(32).toString("hex");
    setupUrl.searchParams.set("token", invitationToken);
    let createdUser;
    try {
      createdUser = await User.create({
        name: name.trim(), email: normalizedEmail,
        password: await bcrypt.hash(crypto.randomBytes(48).toString("hex"), 12),
        role: "Journalist", isApproved: false, isActive: true,
        invitationTokenHash: digest(invitationToken),
        invitationExpiresAt: new Date(Date.now() + 30 * 60 * 1000),
      });
      await sendMail({
        from: `"Daily Brief" <${env.SMTP_EMAIL || env.EMAIL_USER}>`, to: normalizedEmail,
        subject: "Your Daily Brief Journalist Invitation",
        text: [`Hello ${name.trim()},`, "", "You have been invited to join Daily Brief as a journalist.", "", "Use the link below to set your password:", setupUrl.toString(), "", "This link expires in 30 minutes and can only be used once.", "If you did not expect this invitation, you can ignore this email."].join("\n"),
      });
      return json({ message: "Journalist invitation sent successfully", journalist: { id: createdUser._id, name: createdUser.name, email: createdUser.email, role: createdUser.role, invitationStatus: "Pending" } }, 201);
    } catch (error) {
      if (createdUser) {
        try { await User.deleteOne({ _id: createdUser._id, isApproved: false }); } catch { /* A failed cleanup must not expose credentials. */ }
      }
      if (error.code === 11000) return json({ message: "An account with this email already exists" }, 409);
      throw error;
    }
  }, "Could not send the journalist invitation");

  const setPassword = endpoint(async request => {
    const { token, password } = await readBody(request, ["token", "password"]);
    if (typeof token !== "string" || !token || token.length > 128 || typeof password !== "string" || password.length < 12 || password.length > 128) return json({ message: "Provide a valid invitation token and a password of 12–128 characters" }, 400);
    await sharedLimits?.consume("password-setup", "global", 30, 60_000);
    await connectDB();
    // Atomic conditional update makes the token single-use even if two requests
    // arrive together. Fields/collection and bcrypt cost match the original.
    const user = await User.findOneAndUpdate({ role: "Journalist", isApproved: false, invitationTokenHash: digest(token), invitationExpiresAt: { $gt: new Date() } }, {
      $set: { password: await bcrypt.hash(password, 12), isApproved: true },
      $unset: { invitationTokenHash: "", invitationExpiresAt: "" },
    }, { new: true, runValidators: true });
    if (!user) return json({ message: "Invitation link is invalid, expired, or already used" }, 400);
    return json({ message: "Password set successfully. You can now log in." });
  }, "Could not set the journalist password");

  const session = endpoint(async request => {
    const user = await authenticate(request);
    return json({ user: { id: user._id, name: user.name, email: user.email, role: user.role } });
  }, "Could not verify the current session");

  return { login, listJournalists, invite, setPassword, session, authenticateToken };
}
