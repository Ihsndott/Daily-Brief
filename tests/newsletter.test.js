import assert from "node:assert/strict";
import { test } from "node:test";
import mongoose from "mongoose";
import Subscriber from "../models/Subscriber.js";
import Campaign from "../models/NewsletterCampaign.js";
import { ApiError } from "../lib/api.js";
import { createNewsletterApi } from "../lib/newsletter-api.js";
import { createNewsletterStores } from "./fixtures/newsletter-store.js";

const adminId = "0".repeat(23) + "1";
const article = {
  id: "a".repeat(24), slug: "published-example", title: "Published headline", category: "Politics",
  featuredImage: "/images/politics.jpg", summary: "An editorial summary for the selected article.",
};
const privateId = "b".repeat(24);
const input = { subject: "The Daily Brief", content: "<p>Our <strong>news</strong> roundup.</p>", selectedArticles: [article.id] };
const env = { FRONTEND_URL: "https://news.example.test", EMAIL_USER: "sender@example.test", EMAIL_PASSWORD: "test-only", JWT_SECRET: "test-only" };
const tokenFrom = (mail, action) => new URL(mail.text.match(new RegExp(`https://[^\\s]+/newsletter/${action}#token=[A-Za-z0-9_-]+`))[0]).hash.slice(7);

function fixture() {
  const { subscribers, campaigns } = createNewsletterStores();
  const mail = [];
  const state = { time: Date.now(), reject: new Set(), uncertain: new Set() };
  const api = createNewsletterApi({
    Subscriber: subscribers.model, Campaign: campaigns.model, connectDB: async () => {},
    publicArticles: { byIds: async ids => ids.includes(article.id) ? [article] : [] },
    authenticateToken: async token => {
      if (token === "admin") return { _id: adminId, role: "Admin" };
      if (token === "writer") return { _id: "f".repeat(24), role: "Journalist" };
      throw new ApiError(401, "Invalid session.");
    },
    sendMail: async message => {
      mail.push(message);
      if (state.reject.has(message.to)) throw Object.assign(new Error("private transport data"), { responseCode: 550 });
      if (state.uncertain.has(message.to)) return new Promise(() => {});
      return { accepted: [message.to], rejected: [] };
    },
    env, now: () => state.time, confirmationTimeout: 2, mailTimeout: 5,
  });
  const call = (handler, body, { token, id, query = "" } = {}) => api[handler](new Request(`https://news.example.test/api${query}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { ...(token && { authorization: `Bearer ${token}` }), ...(body !== undefined && { "content-type": "application/json" }) },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  }), { params: Promise.resolve({ id }) });
  async function subscribe(email, preferences = {}) { return call("subscribe", { email, consent: true, ...preferences }); }
  async function activate(email, preferences) {
    assert.equal((await subscribe(email, preferences)).status, 202);
    const confirmation = mail.findLast(message => message.to === email);
    assert.equal((await call("confirm", { token: tokenFrom(confirmation, "confirm") })).status, 200);
  }
  return { api, call, subscribe, activate, subscribers: subscribers.rows, campaigns: campaigns.rows, mail, state };
}

test("newsletter models normalize email, validate statuses and declare unique hash indexes", async () => {
  const subscriber = new Subscriber({ email: "  Reader@Example.Test ", categories: ["Politics"], subscribedAt: new Date() });
  await subscriber.validate();
  assert.equal(subscriber.email, "reader@example.test");
  assert.equal(subscriber.status, "pending");
  await assert.rejects(new Subscriber({ email: "invalid", status: "unknown", subscribedAt: new Date() }).validate());
  assert.ok(Subscriber.schema.indexes().some(([keys, options]) => keys.email === 1 && options.unique));
  assert.ok(Subscriber.schema.indexes().some(([keys, options]) => keys.unsubscribeTokenHash === 1 && options.unique && options.sparse));
  await new Campaign({ ...input, createdBy: adminId }).validate();
  assert.equal(mongoose.connection.readyState, 0);
});

test("double opt-in handles concurrent duplicates, expiry, safe retries, used tokens and admin-only lists", async () => {
  const { call, subscribe, subscribers, mail, state } = fixture();
  const email = "reader@example.test";
  assert.equal((await subscribe("invalid")).status, 400);
  assert.equal((await call("subscribe", { email, consent: false })).status, 400);
  const responses = await Promise.all([subscribe(email), subscribe(" Reader@Example.Test ")]);
  assert.deepEqual(responses.map(result => result.status), [202, 202]);
  assert.deepEqual(await responses[0].json(), await responses[1].json());
  assert.equal(subscribers.length, 1);
  assert.equal(mail.length, 1);
  assert.equal(subscribers[0].status, "pending");
  const first = tokenFrom(mail[0], "confirm");
  assert.ok(!JSON.stringify(subscribers).includes(first));
  assert.equal((await call("confirm", { token: "invalid" })).status, 400);
  state.time += 86400001;
  assert.equal((await call("confirm", { token: first })).status, 410);
  state.reject.add(email);
  assert.equal((await subscribe(email)).status, 202);
  assert.equal((await subscribe(email)).status, 202);
  assert.equal(mail.length, 2);
  state.reject.clear();
  state.time += 60_001;
  assert.equal((await subscribe(email)).status, 202);
  const replacement = tokenFrom(mail.at(-1), "confirm");
  assert.notEqual(replacement, first);
  assert.equal((await call("confirm", { token: first })).status, 400);
  assert.equal((await call("confirm", { token: replacement })).status, 200);
  const used = await call("confirm", { token: replacement });
  assert.match((await used.json()).message, /already been used/);
  assert.equal(subscribers[0].status, "active");
  assert.equal((await subscribe(email)).status, 202);
  assert.equal(mail.length, 3);
  assert.equal((await call("subscribers")).status, 401);
  assert.equal((await call("subscribers", undefined, { token: "writer" })).status, 403);
  const listing = await call("subscribers", undefined, { token: "admin", query: "?q=reader&status=active" });
  const result = await listing.json();
  assert.equal(result.subscribers[0].email, email);
  for (const key of ["unsubscribeTokenHash", "confirmationTokenHash", "unsubscribeNonce"]) assert.equal(result.subscribers[0][key], undefined);
});

test("campaigns sanitize HTML, require published selections and record partial outcomes without duplicates", async () => {
  const { call, activate, subscribe, mail, subscribers, state } = fixture();
  const admin = { token: "admin" };
  await activate("accepted@example.test");
  await activate("rejected@example.test");
  await activate("uncertain@example.test");
  await activate("off-topic@example.test", { categories: ["Culture"] });
  await subscribe("pending@example.test");
  assert.equal((await call("create", input, { token: "writer" })).status, 403);
  assert.equal((await call("create", { ...input, selectedArticles: [privateId] }, admin)).status, 400);
  assert.equal((await call("create", { ...input, subject: "News\r\nBcc: injected@example.test" }, admin)).status, 400);
  const draft = await call("create", { ...input, content: `${input.content}<script>alert(1)</script>` }, admin);
  assert.equal(draft.status, 201);
  const { campaign } = await draft.json();
  const options = { ...admin, id: campaign.id };
  assert.equal(campaign.content, input.content);
  assert.equal((await call("send", { confirm: true }, { id: campaign.id, token: "writer" })).status, 403);
  assert.equal((await call("send", { confirm: false }, options)).status, 400);
  const test = await call("testEmail", { email: "preview@example.test" }, options);
  assert.equal(test.status, 200);
  assert.ok(mail.at(-1).subject.startsWith("[Test]"));
  assert.match(mail.at(-1).html, /<strong>news<\/strong>/);
  assert.match(mail.at(-1).html, /https:\/\/news.example.test\/images\/politics.jpg/);
  state.reject.add("rejected@example.test");
  state.uncertain.add("uncertain@example.test");
  const send = () => call("send", { confirm: true, expectedUpdatedAt: campaign.updatedAt }, options);
  const pair = await Promise.all([send(), send()]);
  assert.deepEqual(pair.map(result => result.status).sort(), [200, 409]);
  assert.equal((await pair.find(result => result.status === 200).json()).hasMore, true);
  assert.equal((await send()).status, 200);
  const completed = await (await send()).json();
  assert.equal(completed.campaign.status, "partially_failed");
  assert.equal(completed.campaign.failureCount, 2);
  assert.equal(completed.campaign.uncertainCount, 1);
  assert.equal(completed.campaign.successCount, 1);
  assert.equal((await send()).status, 409);
  const sent = mail.filter(message => message.subject === input.subject);
  assert.deepEqual(sent.map(message => message.to).sort(), ["accepted@example.test", "rejected@example.test", "uncertain@example.test"]);
  const accepted = sent.find(message => message.to === "accepted@example.test");
  const unsubscribe = tokenFrom(accepted, "unsubscribe");
  assert.ok(accepted.headers["List-Unsubscribe"].includes(unsubscribe));
  assert.ok(!JSON.stringify(subscribers).includes(unsubscribe));
  assert.equal((await call("unsubscribe", { token: "invalid" })).status, 400);
  assert.equal((await call("unsubscribe", { token: unsubscribe })).status, 200);
  assert.equal((await call("unsubscribe", { token: unsubscribe })).status, 200);
  assert.equal(subscribers.find(row => row.email === accepted.to).status, "unsubscribed");
  const next = await (await call("create", input, admin)).json();
  assert.equal((await call("send", { confirm: true, expectedUpdatedAt: next.campaign.updatedAt }, { ...admin, id: next.campaign.id })).status, 409);
  state.time += 60_001;
  await activate(accepted.to);
  assert.equal((await call("unsubscribe", { token: unsubscribe })).status, 400);
});

test("expired leases never resend an uncertain recipient and deactivation is checked before a new delivery", async () => {
  const { call, activate, campaigns, subscribers, mail, state } = fixture();
  await activate("first@example.test");
  await activate("second@example.test");
  await activate("third@example.test");
  const { campaign } = await (await call("create", input, { token: "admin" })).json();
  const options = { token: "admin", id: campaign.id };
  assert.equal((await call("send", { confirm: true, expectedUpdatedAt: campaign.updatedAt }, options)).status, 200);
  const current = campaigns[0];
  current.deliveries[1].status = "sending";
  current.leaseUntil = new Date(state.time - 1);
  const blocked = subscribers.find(row => row._id === current.deliveries[2].subscriber);
  const deactivated = await call("deactivate", {}, { token: "admin", id: blocked._id });
  assert.equal(deactivated.status, 200);
  const { campaign: completed } = await (await call("send", { confirm: true }, options)).json();
  assert.equal(completed.successCount, 1);
  assert.equal(completed.uncertainCount, 1);
  assert.equal(completed.skippedCount, 1);
  assert.equal(mail.filter(message => message.subject === input.subject).length, 1);
});

test("newsletter traffic is bounded, including oversized/chunked JSON and repeated admin tests", async () => {
  const { call, subscribe } = fixture();
  assert.equal((await call("subscribe", { email: "x".repeat(21000), consent: true })).status, 413);
  const statuses = await Promise.all(Array.from({ length: 20 }, () => subscribe("bad")).map(promise => promise.then(response => response.status)));
  assert.ok(statuses.includes(429));
  const { campaign } = await (await call("create", input, { token: "admin" })).json();
  for (let index = 0; index < 3; index++) assert.equal((await call("testEmail", { email: "preview@example.test" }, { token: "admin", id: campaign.id })).status, 200);
  assert.equal((await call("testEmail", { email: "preview@example.test" }, { token: "admin", id: campaign.id })).status, 429);
});
