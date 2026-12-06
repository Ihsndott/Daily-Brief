import assert from "node:assert/strict";
import { test } from "node:test";
import RateLimit from "../models/RateLimit.js";
import { createSharedRateLimit, reserveGeminiRequest, sharedLimitResponse, RATE_LIMIT_MESSAGE } from "../lib/shared-rate-limit.js";
import { createNewsSenseTest } from "../lib/newsense-api.js";
import { createApi } from "../lib/api.js";
import { boundedJson } from "../lib/bounded-json.js";
import { rateLimitCollection } from "./fixtures/rate-limit-collection.js";

test("independent limiters share atomic counters, expiry, and opaque identities", async () => {
  let time = 10_000;
  const now = () => time;
  const collection = rateLimitCollection(now);
  const make = () => createSharedRateLimit({ collection, ready: async () => {}, secret: () => "unit-only-secret", now });
  const one = make(), two = make();
  const identity = "private@example.test";
  const outcomes = await Promise.allSettled(Array.from({ length: 25 }, (_, index) =>
    (index % 2 ? one : two).consume("login-account", identity, 6, 60_000)));
  assert.equal(outcomes.filter(result => result.status === "fulfilled").length, 6);
  const denied = sharedLimitResponse(outcomes.find(result => result.status === "rejected").reason);
  assert.equal(denied.status, 429);
  assert.equal(denied.headers.get("retry-after"), "60");
  assert.equal((await denied.json()).message, RATE_LIMIT_MESSAGE);
  assert.equal(collection.rows.size, 1);
  assert.doesNotMatch(JSON.stringify([...collection.rows.values()]), /private@example|unit-only-secret/);
  time += 60_000;
  await make().consume("login-account", identity, 6, 60_000);
  assert.equal(collection.rows.size, 1);
  assert.ok(RateLimit.schema.indexes().some(([fields, options]) => fields.expiresAt === 1 && options.expireAfterSeconds === 0));
});

test("expired leases recover without letting an earlier release remove the new lease", async () => {
  let time = 500;
  const collection = rateLimitCollection(() => time);
  const first = createSharedRateLimit({ collection, ready: async () => {}, secret: () => "test" });
  const second = createSharedRateLimit({ collection, ready: async () => {}, secret: () => "test" });
  const oldRelease = await first.acquire("editorial", ["article", "admin"], 100);
  await assert.rejects(second.acquire("editorial", ["other-admin", "article"], 100), { status: 409 });
  assert.equal(collection.rows.size, 2);
  time += 100;
  const release = await second.acquire("editorial", ["article", "admin"], 100);
  await oldRelease();
  await assert.rejects(first.acquire("editorial", ["article"]), { status: 409 });
  await release();
  assert.equal(collection.rows.size, 0);
});

test("protected handlers fail closed and unauthorized calls consume no budget", async () => {
  let used = 0;
  const broken = createSharedRateLimit({ collection: {}, ready: async () => { used++; throw new Error("private backend error"); }, secret: () => "test" });
  const connection = createNewsSenseTest({ authenticateToken: async token => ({ role: token, _id: "id" }),
    sharedLimits: broken, generate: async () => assert.fail("must never call Gemini") });
  const request = role => new Request("http://localhost", { method: "POST", headers: role ? { Authorization: `Bearer ${role}` } : {} });
  assert.equal((await connection(request())).status, 401);
  assert.equal((await connection(request("Journalist"))).status, 403);
  assert.equal(used, 0);
  const unavailable = await connection(request("Admin"));
  assert.equal(unavailable.status, 503);
  assert.doesNotMatch(await unavailable.text(), /private backend error/);
});

test("all callers use one configurable outbound budget and invalid configuration fails safely", async () => {
  const collection = rateLimitCollection();
  const make = () => createSharedRateLimit({ collection, ready: async () => {}, secret: () => "test" });
  await reserveGeminiRequest(make(), "2");
  await reserveGeminiRequest(make(), "2");
  await assert.rejects(reserveGeminiRequest(make(), "2"), { status: 429 });
  await assert.rejects(reserveGeminiRequest(make(), "invalid-project-quota"), { status: 503 });
  assert.equal(collection.rows.size, 1);
});

test("bounded JSON rejects oversized declared and chunked bodies", async () => {
  const stream = new ReadableStream({ start(controller) {
    controller.enqueue(new Uint8Array(2048));
    controller.close();
  } });
  await assert.rejects(boundedJson(new Request("http://localhost", {
    method: "POST", headers: { "Content-Length": "2048" }, body: "{}",
  }), 1024), { status: 413 });
  await assert.rejects(boundedJson(new Request("http://localhost", { method: "POST", body: stream, duplex: "half" }), 1024), { status: 413 });
  assert.deepEqual(await boundedJson(new Request("http://localhost", { method: "POST", body: '{"ok":true}' }), 1024), { ok: true });
});

test("login shares one normalized account limit and stops before bcrypt when throttled", async () => {
  const collection = rateLimitCollection();
  const sharedLimits = createSharedRateLimit({ collection, ready: async () => {}, secret: () => "test" });
  let comparisons = 0;
  const make = () => createApi({
    User: { findOne: () => ({ select: async () => null }) }, connectDB: async () => {},
    bcrypt: { compare: async () => { comparisons++; return false; } }, sharedLimits,
  });
  const first = make(), second = make();
  const request = (email, headers) => new Request("http://localhost/login", {
    method: "POST", headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify({ email, password: "fake-password" }),
  });
  for (let index = 0; index < 10; index++) {
    const response = await (index % 2 ? first : second).login(request(index % 2 ? "Reader@example.test" : " reader@example.test "));
    assert.equal(response.status, 401);
    assert.equal((await response.json()).message, "Invalid email or password");
  }
  const blocked = await second.login(request("reader@example.test", { "X-Forwarded-For": "192.0.2.123" }));
  assert.equal(blocked.status, 429);
  assert.equal(comparisons, 10);
  assert.equal((await first.login(request("reader@example.test", { "Sec-Fetch-Site": "cross-site" }))).status, 403);
});
