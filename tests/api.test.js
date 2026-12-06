import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { createApi } from "../lib/api.js";
import { createSessionRestore } from "../lib/restore-session.js";
import { sessionDeadline } from "../lib/session-policy.js";

const secret = "test-only-secret-never-use-in-production";
const adminId = "111111111111111111111111";
const journalistId = "222222222222222222222222";
const password = "A-safe-test-password-123";
const storedPassword = await bcrypt.hash(password, 12);
const hash = value => crypto.createHash("sha256").update(value).digest("hex");
const tokenFor = (id = adminId, role = "Admin", options = {}) => jwt.sign({ userId: id, role }, secret, { expiresIn: 3600, ...options });
function request(body, token, method = "POST") {
  return new Request("http://localhost:3000/api/test", { method, headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(method !== "GET" ? { body: JSON.stringify(body) } : {}) });
}

function fixture() {
  const users = [
    { _id: adminId, name: "Test Admin", email: "admin@example.test", role: "Admin", password: storedPassword, isActive: true, isApproved: true },
    { _id: journalistId, name: "Test Journalist", email: "writer@example.test", role: "Journalist", password: storedPassword, isActive: true, isApproved: true },
  ];
  const sent = [];
  const state = { dbCalls: 0, failEmail: false, failCreate: false };
  const find = query => users.find(user => Object.entries(query).every(([key, value]) => user[key] === value));
  const User = {
    findById: async id => users.find(user => user._id === id),
    findOne: query => {
      const result = find(query);
      return { then: (resolve, reject) => Promise.resolve(result).then(resolve, reject), select: async () => result };
    },
    find: query => ({ select: () => ({ sort: async () => users.filter(user => user.role === query.role) }) }),
    create: async data => {
      if (state.failCreate) throw Object.assign(new Error("Duplicate"), { code: 11000 });
      const user = { _id: "333333333333333333333333", ...data, createdAt: new Date() };
      users.push(user); return user;
    },
    deleteOne: async query => { const i = users.findIndex(user => user._id === query._id && user.isApproved === query.isApproved); if (i >= 0) users.splice(i, 1); },
    findOneAndUpdate: async (query, update) => {
      const user = users.find(user => user.role === query.role && user.isApproved === query.isApproved && user.invitationTokenHash === query.invitationTokenHash && user.invitationExpiresAt > query.invitationExpiresAt.$gt);
      if (!user) return null;
      Object.assign(user, update.$set);
      for (const key of Object.keys(update.$unset)) delete user[key];
      return user;
    },
  };
  const api = createApi({ User, bcrypt, jwt, connectDB: async () => { state.dbCalls++; }, sendMail: async mail => { if (state.failEmail) throw Error("Email failed"); sent.push(mail); }, env: { JWT_SECRET: secret, FRONTEND_URL: "http://localhost:3000", EMAIL_USER: "sender@example.test", NODE_ENV: "production" } });
  return { api, users, sent, state };
}

test("both roles receive a one-hour JWT and matching secure cookie", async () => {
  const { api } = fixture();
  for (const [email, role] of [[" ADMIN@example.test ", "Admin"], ["writer@example.test", "Journalist"]]) {
    const response = await api.login(request({ email, password }));
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.user.role, role);
    assert.equal(data.user.password, undefined);
    const payload = jwt.verify(data.token, secret);
    assert.equal(payload.exp - payload.iat, 3600);
    assert.equal(sessionDeadline(data.token), payload.exp * 1000);
    assert.match(response.headers.get("set-cookie"), /^dailyBriefSession=[^;]+; Path=\/; HttpOnly; SameSite=Lax; Max-Age=3600; Secure$/);
    assert.doesNotThrow(() => jwt.verify(data.token, secret, { clockTimestamp: payload.exp - 1 }));
    assert.throws(() => jwt.verify(data.token, secret, { clockTimestamp: payload.exp }), { name: "TokenExpiredError" });
  }
});

test("tab restore requires a same-origin POST and returns the existing verified token without renewing the cookie", async () => {
  const { api } = fixture();
  let token = tokenFor();
  let cookieReads = 0;
  const restore = createSessionRestore({ readCookie: async () => { cookieReads++; return token; }, authenticateToken: api.authenticateToken });
  const headers = { Origin: "http://localhost:3000", "Sec-Fetch-Site": "same-origin", "X-Daily-Brief-Session": "restore" };
  const call = overrides => restore(new Request("http://localhost:3000/api/auth/session", { method: "POST", headers: { ...headers, ...overrides } }));
  for (const overrides of [{ Origin: "https://other.invalid" }, { Origin: "null" }, { "Sec-Fetch-Site": "same-site" }, { "X-Daily-Brief-Session": "" }]) {
    assert.equal((await call(overrides)).status, 403);
  }
  assert.equal(cookieReads, 0);
  for (const [id, role] of [[adminId, "Admin"], [journalistId, "Journalist"]]) {
    token = tokenFor(id, role);
    const response = await call({});
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal(response.headers.get("set-cookie"), null);
    assert.deepEqual(await response.json(), { token, role });
  }
  token = tokenFor(adminId, "Admin", { expiresIn: -1 });
  assert.equal((await call({})).status, 401);
  token = undefined;
  assert.equal((await call({})).status, 401);
});

test("login validates input and denies invalid, inactive and unapproved accounts", async () => {
  const { api, users } = fixture();
  assert.equal((await api.login(request({ email: {}, password }))).status, 400);
  assert.equal((await api.login(request({ email: "admin@example.test", password: "wrong" }))).status, 401);
  users[0].isActive = false;
  assert.equal((await api.login(request({ email: "admin@example.test", password }))).status, 401);
  users[1].isApproved = false;
  assert.equal((await api.login(request({ email: "writer@example.test", password }))).status, 403);
});

test("protected API rejects absent, tampered, expired, changed-role and inactive tokens", async () => {
  const { api, users, state } = fixture();
  for (const token of [undefined, "invalid", tokenFor(adminId, "Admin", { expiresIn: -1 }), tokenFor("bad-id")]) assert.equal((await api.listJournalists(request(null, token, "GET"))).status, 401);
  assert.equal(state.dbCalls, 0);
  assert.equal((await api.listJournalists(request(null, tokenFor(journalistId, "Journalist"), "GET"))).status, 403);
  users[0].isActive = false;
  assert.equal((await api.listJournalists(request(null, tokenFor(), "GET"))).status, 401);
  users[0].isActive = true; users[0].role = "Journalist";
  assert.equal((await api.listJournalists(request(null, tokenFor(), "GET"))).status, 401);
  users[0].isApproved = false;
  assert.equal((await api.session(request(null, tokenFor(adminId, "Journalist"), "GET"))).status, 403);
});

test("admin list preserves statuses and excludes credentials", async () => {
  const { api, users } = fixture();
  const response = await api.listJournalists(request(null, tokenFor(), "GET"));
  assert.equal(response.status, 200);
  const { journalists } = await response.json();
  assert.equal(journalists[0].invitationStatus, "Active");
  assert.equal(journalists[0].password, undefined);
  users[1].isActive = false;
  assert.equal((await (await api.listJournalists(request(null, tokenFor(), "GET"))).json()).journalists[0].invitationStatus, "Inactive");
  users[1].isApproved = false;
  assert.equal((await (await api.listJournalists(request(null, tokenFor(), "GET"))).json()).journalists[0].invitationStatus, "Invitation Pending");
});

test("invitation stores a hash, sends only through fake mail adapter and expires after 30 minutes", async () => {
  const { api, users, sent } = fixture();
  const start = Date.now();
  const response = await api.invite(request({ name: " New Writer ", email: " NEW@example.test " }, tokenFor()));
  assert.equal(response.status, 201);
  const user = users.at(-1);
  const url = new URL(sent[0].text.split("\n").find(line => line.startsWith("http")));
  assert.equal(url.pathname, "/set-password");
  assert.equal(user.invitationTokenHash, hash(url.searchParams.get("token")));
  assert.notEqual(user.invitationTokenHash, url.searchParams.get("token"));
  assert.equal(user.isApproved, false);
  assert.equal(user.email, "new@example.test");
  assert.match(user.password, /^\$2[aby]\$12\$/);
  assert.ok(user.invitationExpiresAt.getTime() >= start + 30 * 60 * 1000);
  assert.match(sent[0].from, /sender@example.test/);
  assert.equal((await response.json()).journalist.invitationTokenHash, undefined);
});

test("invitation authorization, duplicate/race handling, validation and email-failure rollback", async () => {
  const { api, state, users } = fixture();
  const body = { name: "Writer", email: "new@example.test" };
  assert.equal((await api.invite(request(body))).status, 401);
  assert.equal((await api.invite(request(body, tokenFor(journalistId, "Journalist")))).status, 403);
  assert.equal((await api.invite(request({ name: "", email: "new@example.test" }, tokenFor()))).status, 400);
  assert.equal((await api.invite(request({ ...body, email: "admin@example.test" }, tokenFor()))).status, 409);
  state.failCreate = true;
  assert.equal((await api.invite(request(body, tokenFor()))).status, 409);
  state.failCreate = false; state.failEmail = true;
  assert.equal((await api.invite(request(body, tokenFor()))).status, 500);
  assert.equal(users.length, 2);
});

test("password setup rejects invalid/expired tokens, enforces length and consumes token atomically", async () => {
  const { api, users } = fixture();
  const token = "safe-test-invitation-token";
  const writer = users[1];
  writer.isApproved = false;
  writer.invitationTokenHash = hash(token);
  writer.invitationExpiresAt = new Date(Date.now() - 1000);
  assert.equal((await api.setPassword(request({ token, password: "short" }))).status, 400);
  assert.equal((await api.setPassword(request({ token, password: "x".repeat(129) }))).status, 400);
  assert.equal((await api.setPassword(request({ token, password }))).status, 400);
  writer.invitationExpiresAt = new Date(Date.now() + 30000);
  assert.equal((await api.setPassword(request({ token: "wrong", password }))).status, 400);
  const results = await Promise.all([api.setPassword(request({ token, password })), api.setPassword(request({ token, password }))]);
  assert.deepEqual(results.map(response => response.status).sort(), [200, 400]);
  assert.equal(writer.isApproved, true);
  assert.equal(writer.invitationTokenHash, undefined);
  assert.equal(writer.invitationExpiresAt, undefined);
  assert.ok(await bcrypt.compare(password, writer.password));
  assert.equal((await api.setPassword(request({ token, password }))).status, 400);
});

test("malformed JSON is a controlled 400 and internal failures do not leak secrets", async () => {
  const { api } = fixture();
  assert.equal((await api.login(new Request("http://localhost/api/auth/login", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: "{",
  }))).status, 400);
  assert.equal((await api.login(new Request("http://localhost/api/auth/login", { method: "POST", body: "{}" }))).status, 415);
  assert.equal((await api.login(request(null))).status, 400);
  const failingApi = createApi({ User: {}, bcrypt, jwt, connectDB: async () => { throw Error("secret-database-URI"); }, env: {} });
  const response = await failingApi.login(request({ email: "a@example.test", password }));
  assert.equal(response.status, 500);
  assert.doesNotMatch(await response.text(), /secret-database-URI/);
});
