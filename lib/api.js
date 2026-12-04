import crypto from "node:crypto";

export class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const json = (data, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
const digest = token => crypto.createHash("sha256").update(token).digest("hex");

// Explicit dependencies allow tests to exercise the real handlers with fake
// database/email adapters; tests never import or connect to production services.
export function createApi({ User, connectDB, bcrypt, jwt, sendMail, env }) {
  async function readBody(request) {
    try {
      const body = await request.json();
      if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error();
      return body;
    } catch { throw new ApiError(400, "Invalid JSON request body"); }
  }

  async function authenticateToken(token) {
    if (!token) throw new ApiError(401, "Access denied. Please log in.");
    let decoded;
    try { decoded = jwt.verify(token, env.JWT_SECRET, { algorithms: ["HS256"] }); }
    catch { throw new ApiError(401, "Invalid or expired token."); }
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
        if (error instanceof ApiError) return json({ message: error.message }, error.status);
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
    setStage("request parsing");
    const { email, password } = await readBody(request);
    if (typeof email !== "string" || !email.trim() || typeof password !== "string" || !password) return json({ message: "Email and password are required" }, 400);
    setStage("database connection");
    await connectDB();
    setStage("user lookup");
    const user = await User.findOne({ email: email.trim().toLowerCase() }).select("+password");
    setStage("password verification");
    if (!user || !user.isActive || !(await bcrypt.compare(password, user.password))) return json({ message: "Invalid email or password" }, 401);
    if (user.role === "Journalist" && !user.isApproved) return json({ message: "Your account has not been approved yet" }, 403);
    setStage("JWT signing");
    const token = jwt.sign({ userId: user._id, role: user.role }, env.JWT_SECRET, { expiresIn: "2h", algorithm: "HS256" });
    setStage("session response");
    const response = json({ message: "Login successful", token, user: { id: user._id, name: user.name, email: user.email, role: user.role } });
    // Keep the original bearer response/storage contract and add an HttpOnly
    // session for server-side dashboard guards; no private UI is sent first.
    response.headers.append("Set-Cookie", `dailyBriefSession=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=7200${env.NODE_ENV === "production" ? "; Secure" : ""}`);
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
    await authenticate(request, "Admin");
    const { name, email } = await readBody(request);
    if (typeof name !== "string" || !name.trim() || typeof email !== "string" || !email.trim()) return json({ message: "Name and email are required" }, 400);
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
    const { token, password } = await readBody(request);
    if (typeof token !== "string" || !token || typeof password !== "string" || password.length < 12 || password.length > 128) return json({ message: "Provide a valid invitation token and a password of 12–128 characters" }, 400);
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
