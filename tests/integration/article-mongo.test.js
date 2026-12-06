import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, readFile, realpath, rm } from "node:fs/promises";
import { createConnection, createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import test from "node:test";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import ArticleAnalysis from "../../models/ArticleAnalysis.js";
import RateLimit from "../../models/RateLimit.js";

const loopback = "127.0.0.1";
const email = "stage3-writer@example.test";
const password = "Isolated-stage3-test-password";

async function freePort() {
  const socket = createServer().listen(0, loopback);
  await once(socket, "listening");
  const { port } = socket.address();
  await new Promise((resolve, reject) => socket.close(error => error ? reject(error) : resolve()));
  return port;
}

function start(executable, args, env) {
  const child = spawn(executable, args, { env, stdio: "ignore", windowsHide: true });
  child.on("error", error => { child.startError = error; });
  return child;
}

async function stop(child) {
  if (!child?.pid || child.exitCode !== null || child.signalCode !== null) return;
  const stopped = once(child, "exit");
  child.kill();
  await stopped;
}

async function waitFor(child, probe) {
  let lastError;
  for (let attempt = 0; attempt < 80; attempt++) {
    if (child.startError) throw child.startError;
    if (child.exitCode !== null) throw new Error(`Test process exited with code ${child.exitCode}`);
    try { if (await probe()) return; }
    catch (error) { lastError = error; }
    await delay(250);
  }
  throw new Error("Isolated test service did not become ready", { cause: lastError });
}

test("isolated MongoDB persists accounts, editorial and newsletter workflows and recovers from an outage", { timeout: 240000 }, async () => {
  assert.ok(process.env.TEST_MONGOD_PATH, "Set TEST_MONGOD_PATH to the local mongod executable");
  const temp = await realpath(tmpdir());
  const directory = await mkdtemp(join(temp, "daily-brief-mongo-"));
  const dbPort = await freePort();
  const appPort = await freePort();
  const uri = `mongodb://${loopback}:${dbPort}/daily_brief_stage3_test`;
  const base = `http://${loopback}:${appPort}`;
  const launchMongo = () => start(process.env.TEST_MONGOD_PATH, ["--dbpath", directory, "--bind_ip", loopback, "--port", String(dbPort)]);
  let mongo = launchMongo();
  const client = new mongoose.mongo.MongoClient(uri, { serverSelectionTimeoutMS: 400 });
  const capture = join(directory, "newsletter-spool.jsonl");
  const env = { ...process.env, NODE_ENV: "production", MONGO_URI: uri, JWT_SECRET: randomBytes(32).toString("hex"), FRONTEND_URL: base,
    EMAIL_USER: "isolated-sender@example.test", EMAIL_PASSWORD: "unused-test-only", NEWSLETTER_TOKEN_SECRET: randomBytes(32).toString("hex"), TEST_NEWSLETTER_CAPTURE: capture,
    GEMINI_API_KEY: "isolated-stage75-key", GEMINI_MODEL: "gemini-3.5-flash-lite", GEMINI_REQUESTS_PER_MINUTE: "4",
  };
  let app;
  let peer;

  async function waitForMongo() {
    await waitFor(mongo, async () => {
      const socket = createConnection({ host: loopback, port: dbPort });
      try { await once(socket, "connect"); return true; }
      finally { socket.destroy(); }
    });
  }

  async function launch(port = appPort) {
    const processUnderTest = start(process.execPath, ["--import", "./tests/fixtures/capture-newsletter-smtp.js", "--import", "./tests/fixtures/mock-editorial-gemini.js",
      "node_modules/next/dist/bin/next", "start", "--hostname", loopback, "--port", String(port)], env);
    if (port === appPort) app = processUnderTest;
    else peer = processUnderTest;
    await waitFor(processUnderTest, async () => (await fetch(`http://${loopback}:${port}/login`)).ok);
  }

  async function call(path, { method = "GET", data, token, key, target = base } = {}) {
    return fetch(`${target}${path}`, {
      method, signal: AbortSignal.timeout(15000),
      headers: {
        ...(data && { "Content-Type": "application/json" }),
        ...(token && { Authorization: `Bearer ${token}` }),
        ...(key && { "Idempotency-Key": key }),
      },
      body: data && JSON.stringify(data),
    });
  }

  try {
    await waitForMongo();
    await client.connect();
    const hash = await bcrypt.hash(password, 4);
    await client.db().collection("users").insertOne({
      name: "Isolated Writer", email, password: hash,
      role: "Journalist", isActive: true, isApproved: true,
    });
    const adminEmail = "isolated-editor@example.test";
    const admin = await client.db().collection("users").insertOne({
      name: "Isolated Editor", email: adminEmail, password: hash,
      role: "Admin", isActive: true, isApproved: true,
    });
    await launch();
    assert.match(await (await call("/")).text(), /No published articles yet/);
    for (const category of ["politics", "business", "technology", "world", "culture", "sports"]) {
      assert.ok((await (await call(`/${category}`)).text()).includes(`No published ${category} articles yet.`));
    }
    const login = await call("/api/auth/login", { method: "POST", data: { email, password } });
    assert.equal(login.status, 200);
    const { token } = await login.json();
    assert.equal((await call("/api/auth/login", { method: "POST", data: { email, password: "x".repeat(8500) } })).status, 413);
    assert.equal((await call("/api/articles", { method: "POST", token, data: { content: "x".repeat(660000) } })).status, 413);
    assert.equal((await call("/api/articles", { method: "PUT", token })).status, 405);
    const malformed = await fetch(`${base}/api/articles`, {
      method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: '{"title":',
    });
    assert.equal(malformed.status, 400);
    assert.equal((await call("/api/articles/not-an-object-id", { token })).status, 400);
    const articleInput = {
      title: "A temporary MongoDB persistence check", category: "Technology",
      summary: "This article is isolated in a temporary local MongoDB instance.",
      content: "<p>This <strong>short report</strong> exists solely to verify the database-backed editorial workflow.</p>",
    };
    const options = { method: "POST", data: articleInput, token, key: randomBytes(16).toString("hex") };
    const pair = await Promise.all([call("/api/articles", options), call("/api/articles", options)]);
    assert.deepEqual(pair.map(result => result.status).sort(), [200, 201]);
    const [{ article }, replay] = await Promise.all(pair.map(response => response.json()));
    assert.equal(article.id, replay.article.id);
    assert.equal(await client.db().collection("articles").countDocuments(), 1);
    const path = `/api/articles/${article.id}`;
    assert.equal((await call(path)).status, 404);
    const title = "Updated article saved in MongoDB";
    assert.equal((await call(path, { method: "PATCH", token, data: { title } })).status, 200);
    await stop(app);
    await launch();
    const loaded = await call(path, { token });
    assert.equal(loaded.status, 200);
    assert.equal((await loaded.json()).article.title, title);
    const submitted = await call(`${path}/submit`, { method: "POST", token });
    assert.equal(submitted.status, 200);
    assert.equal((await call(path, { method: "DELETE", token })).status, 409);
    const loginAdmin = await call("/api/auth/login", { method: "POST", data: { email: adminEmail, password } });
    assert.equal(loginAdmin.status, 200);
    const adminToken = (await loginAdmin.json()).token;
    const users = client.db().collection("users");
    const readMail = async () => (await readFile(capture, "utf8")).trim().split("\n").map(line => JSON.parse(line));
    const invite = (email, token = adminToken) => call("/api/journalists/invite", {
      method: "POST", token, data: { name: "Isolated invited journalist", email },
    });
    const invitedEmail = "stage81-invite@example.test";
    const expiredEmail = "stage81-expired-invite@example.test";
    const setup = token => call("/api/journalists/set-password", { method: "POST", data: { token, password } });
    const inviteToken = async email => {
      const message = (await readMail()).find(mail => mail.to === email && mail.subject === "Your Daily Brief Journalist Invitation");
      const url = new URL(message.text.split("\n").find(line => line.startsWith("http")));
      assert.equal(url.origin, base);
      assert.equal(url.pathname, "/set-password");
      return url.searchParams.get("token");
    };
    assert.equal((await invite(invitedEmail, token)).status, 403);
    assert.equal((await invite(invitedEmail)).status, 201);
    assert.equal((await invite(invitedEmail.toUpperCase())).status, 409);
    assert.equal((await invite("rejected-invite@example.test")).status, 500);
    assert.equal(await users.countDocuments({ email: "rejected-invite@example.test" }), 0);
    assert.equal((await invite(expiredEmail)).status, 201);
    const invitation = await inviteToken(invitedEmail);
    const pendingUser = await users.findOne({ email: invitedEmail });
    assert.equal(pendingUser.isApproved, false);
    assert.notEqual(pendingUser.invitationTokenHash, invitation);
    assert.ok(pendingUser.invitationExpiresAt > new Date());
    assert.ok((await users.indexes()).some(index => index.key.email === 1 && index.unique));
    await users.updateOne({ email: expiredEmail }, { $set: { invitationExpiresAt: new Date(0) } });
    assert.equal((await setup(await inviteToken(expiredEmail))).status, 400);
    assert.equal((await setup(randomBytes(32).toString("hex"))).status, 400);
    assert.deepEqual((await Promise.all([setup(invitation), setup(invitation)])).map(response => response.status).sort(), [200, 400]);
    const account = await users.findOne({ email: invitedEmail });
    assert.equal(account.isApproved, true);
    assert.equal(account.invitationTokenHash, undefined);
    assert.equal(account.invitationExpiresAt, undefined);
    const visibleUser = (await (await call("/api/journalists", { token: adminToken })).json()).journalists.find(user => user.email === invitedEmail);
    assert.equal(visibleUser.invitationStatus, "Active");
    assert.equal(visibleUser.password, undefined);
    const action = (name, updatedAt, feedback) => call(`${path}/${name}`, {
      method: "POST", token: adminToken, data: { expectedUpdatedAt: updatedAt, ...(feedback && { feedback }) },
    });
    const firstVersion = (await submitted.json()).article.updatedAt;
    const peerPort = await freePort();
    await launch(peerPort);
    const peerOrigin = `http://${loopback}:${peerPort}`;
    const probe = target => call("/api/admin/newsense/test", { method: "POST", token: adminToken, target });
    const probes = await Promise.all([probe(base), probe(peerOrigin)]);
    assert.deepEqual(probes.map(response => response.status).sort(), [200, 409]);
    assert.equal((await probe(peerOrigin)).status, 200);
    assert.equal((await probe(base)).status, 200);
    await stop(peer);
    await launch(peerPort);
    const shared = await probe(peerOrigin);
    assert.equal(shared.status, 429);
    assert.ok(Number(shared.headers.get("Retry-After")) > 0);
    await stop(peer);
    const limits = client.db().collection(RateLimit.collection.name);
    assert.ok((await limits.indexes()).some(index => index.key.expiresAt === 1 && index.expireAfterSeconds === 0));
    const exampleCounter = await limits.findOne({ count: { $exists: true } });
    console.log(`Isolated MongoDB rate counter: ${mongoose.mongo.BSON.calculateObjectSize(exampleCounter)} BSON bytes`);
    const analysisPath = `/api/admin/newsense/analysis/${article.id}`;
    const analysisOptions = { method: "POST", token: adminToken, data: { articleId: article.id, expectedUpdatedAt: firstVersion } };
    const savedPosts = await Promise.all(["analyze", "duplicates"].map(endpoint => call(`/api/admin/newsense/${endpoint}`, analysisOptions)));
    for (const response of savedPosts) {
      assert.equal(response.status, 200);
      const saved = await response.json();
      assert.equal(saved.saved, true, JSON.stringify({ saveReason: saved.saveReason }));
    }
    const exhausted = await call("/api/journalist/newsense/analyze", { method: "POST", token, data: {
      action: "suggest-headlines", text: "A synthetic text describing the public transit committee and its annual transport report.",
    } });
    assert.equal(exhausted.status, 429);
    assert.ok(Number(exhausted.headers.get("Retry-After")) > 0);
    assert.equal((await call(analysisPath, { token })).status, 403);
    assert.equal((await call(analysisPath)).status, 401);
    const analysisCollection = client.db().collection(ArticleAnalysis.collection.name);
    assert.equal(await analysisCollection.countDocuments(), 1);
    const storedAnalysis = await analysisCollection.findOne();
    assert.ok(storedAnalysis.editorialAssessment && storedAnalysis.duplicateDetection);
    console.log(`Isolated MongoDB example analysis document: ${mongoose.mongo.BSON.calculateObjectSize(storedAnalysis)} BSON bytes`);
    const initialAssessment = await call(analysisPath, { token: adminToken }).then(response => response.json());
    assert.equal(initialAssessment.editorialAssessment.outdated, false);
    assert.equal(initialAssessment.duplicateDetection.outdated, false);
    assert.equal((await action("publish", firstVersion)).status, 409);
    const returned = await action("request-changes", firstVersion, "Verify the source before resubmitting.");
    assert.equal(returned.status, 200);
    const returnedDetail = await call(path, { token }).then(response => response.json());
    assert.equal(returnedDetail.article.adminFeedback, "Verify the source before resubmitting.");
    assert.equal((await call(path, { method: "PATCH", token, data: { title: "Verified article after revision" } })).status, 200);
    const resubmitted = await call(`${path}/submit`, { method: "POST", token }).then(response => response.json());
    assert.equal((await action("approve", firstVersion)).status, 409);
    const approved = await Promise.all([
      action("approve", resubmitted.article.updatedAt),
      action("approve", resubmitted.article.updatedAt),
    ]);
    assert.deepEqual(approved.map(response => response.status).sort(), [200, 409]);
    const approval = await approved.find(response => response.status === 200).json();
    assert.equal(approval.article.reviewedBy, String(admin.insertedId));
    assert.equal((await call(path)).status, 404);
    const readingPath = `/news/${article.slug}`;
    assert.equal((await call(readingPath)).status, 404);
    assert.doesNotMatch(await (await call("/")).text(), /Verified article after revision/);
    const reversal = await action("revoke-approval", approval.article.updatedAt);
    assert.equal(reversal.status, 200);
    const reopened = await call(analysisPath, { token: adminToken }).then(response => response.json());
    assert.equal(reopened.editorialAssessment.outdated, true);
    assert.equal(reopened.duplicateDetection.outdated, true);
    const reapproval = await action("approve", (await reversal.json()).article.updatedAt);
    assert.equal(reapproval.status, 200);
    assert.equal((await action("publish", (await reapproval.json()).article.updatedAt)).status, 200);
    assert.match(await (await call("/")).text(), /Verified article after revision/);
    assert.match(await (await call("/technology")).text(), /Verified article after revision/);
    assert.doesNotMatch(await (await call("/business")).text(), /Verified article after revision/);
    const reading = await call(readingPath);
    assert.equal(reading.status, 200);
    const rendered = await reading.text();
    assert.match(rendered, /Isolated Writer/);
    assert.match(rendered, /<strong>short report<\/strong>/);
    assert.doesNotMatch(rendered, /Verify the source before resubmitting|stage3-writer@example\.test/);
    assert.ok((await (await call("/sitemap.xml")).text()).includes(`${base}${readingPath}`));
    await stop(app);
    await launch();
    const restoredAnalysis = await call(analysisPath, { token: adminToken }).then(response => response.json());
    assert.deepEqual(restoredAnalysis.editorialAssessment.analysis, initialAssessment.editorialAssessment.analysis);
    assert.equal(restoredAnalysis.editorialAssessment.outdated, true);
    assert.equal(restoredAnalysis.duplicateDetection.outdated, true);
    const publicArticle = await call(path).then(response => response.json());
    assert.equal(publicArticle.article.status, "published");
    assert.equal(publicArticle.article.title, "Verified article after revision");
    assert.equal(publicArticle.article.reviewedBy, undefined);
    assert.equal(publicArticle.article.adminFeedback, undefined);
    assert.equal(publicArticle.article.editorialAssessment, undefined);
    assert.equal(publicArticle.article.duplicateDetection, undefined);
    assert.equal(publicArticle.article.authorName, "Isolated Writer");
    assert.equal((await call(readingPath)).status, 200);
    const stored = await client.db().collection("articles").findOne({ _id: new mongoose.Types.ObjectId(article.id) });
    assert.equal(stored.status, "published");
    assert.equal(String(stored.author), String((await users.findOne({ email }))._id));
    const activationLogin = await call("/api/auth/login", { method: "POST", data: { email: invitedEmail, password } });
    assert.equal(activationLogin.status, 200);
    assert.equal((await activationLogin.json()).user.role, "Journalist");
    assert.equal(String(stored.reviewedBy), String(admin.insertedId));
    for (const field of ["submittedAt", "reviewedAt", "publishedAt"]) assert.ok(stored[field] instanceof Date);
    assert.equal(stored.content, articleInput.content);

    const followup = await call("/api/articles", { method: "POST", token, data: { ...articleInput, title: "Temporary cleanup candidate" } });
    assert.equal(followup.status, 201);
    const { article: candidate } = await followup.json();
    const candidatePath = `/api/articles/${candidate.id}`;
    const candidatePending = await call(`${candidatePath}/submit`, { method: "POST", token }).then(response => response.json());
    const savedDuplicate = await call("/api/admin/newsense/duplicates", { method: "POST", token: adminToken, data: {
      articleId: candidate.id, expectedUpdatedAt: candidatePending.article.updatedAt,
    } }).then(response => response.json());
    assert.equal(savedDuplicate.classification, "exact");
    assert.equal(savedDuplicate.saved, true);
    const candidateAnalysisPath = `/api/admin/newsense/analysis/${candidate.id}`;
    assert.equal((await call(candidateAnalysisPath, { token: adminToken }).then(response => response.json())).duplicateDetection.outdated, false);
    assert.equal((await call(path, { method: "PATCH", token: adminToken, data: { summary: "Updated reporting about the isolated MongoDB workflow." } })).status, 200);
    assert.equal((await call(candidateAnalysisPath, { token: adminToken }).then(response => response.json())).duplicateDetection.outdated, true);
    const changedCandidate = await call(candidatePath, { method: "PATCH", token: adminToken, data: {
      title: "Verified article after revision reports",
      content: "<p>A separate synthetic account considers discussions of transit projects at the public meeting.</p>",
    } }).then(response => response.json());
    const localFallback = await call("/api/admin/newsense/duplicates", { method: "POST", token: adminToken, data: {
      articleId: candidate.id, expectedUpdatedAt: changedCandidate.article.updatedAt,
    } }).then(response => response.json());
    assert.ok(localFallback.matches.length);
    assert.equal(localFallback.semantic.reason, "rate_limited");
    assert.equal(localFallback.saved, false);
    assert.equal((await call(candidateAnalysisPath, { token: adminToken }).then(response => response.json())).duplicateDetection.classification, "exact");
    assert.equal((await call(`${candidatePath}/request-changes`, { method: "POST", token: adminToken, data: {
      expectedUpdatedAt: changedCandidate.article.updatedAt, feedback: "Remove the duplicate test fixture.",
    } })).status, 200);
    assert.equal((await call(candidatePath, { method: "DELETE", token })).status, 200);
    assert.equal(await analysisCollection.countDocuments({ articleId: new mongoose.Types.ObjectId(candidate.id) }), 0);

    const reader = "newsletter-reader@example.test", rejected = "rejected-newsletter@example.test";
    const subscribe = address => call("/api/newsletter/subscribe", { method: "POST", data: { email: address, consent: true } });
    const subscriptions = await Promise.all([subscribe(reader), subscribe(reader.toUpperCase()), subscribe(rejected)]);
    assert.deepEqual(subscriptions.map(response => response.status), [202, 202, 202]);
    const subscribers = client.db().collection("subscribers");
    assert.equal(await subscribers.countDocuments(), 2);
    const firstMail = (await readMail()).filter(message => message.subject === "Confirm your Daily Brief subscription");
    assert.equal(firstMail.length, 2);
    const tokenFrom = (mail, action) => new URL(mail.text.match(new RegExp(`http[^\\s]+/newsletter/${action}#token=[A-Za-z0-9_-]+`))[0]).hash.slice(7);
    for (const mail of firstMail) {
      const confirmation = tokenFrom(mail, "confirm");
      const before = await subscribers.findOne({ email: mail.to });
      assert.equal(before.status, "pending");
      assert.notEqual(before.confirmationTokenHash, confirmation);
      const confirmed = await call("/api/newsletter/confirm", { method: "POST", data: { token: confirmation } });
      assert.equal(confirmed.status, 200);
    }
    await stop(app);
    await launch();
    const overview = await call("/api/admin/newsletter/stats", { token: adminToken }).then(response => response.json());
    assert.equal(overview.active, 2);
    const subject = "Isolated newsletter campaign";
    const created = await call("/api/admin/newsletter/campaigns", { method: "POST", token: adminToken, data: {
      subject, content: "<p>Read our verified newsletter edition.</p>", selectedArticles: [article.id],
    } });
    assert.equal(created.status, 201);
    const draft = (await created.json()).campaign;
    const send = () => call(`/api/admin/newsletter/campaigns/${draft.id}/send`, {
      method: "POST", token: adminToken, data: { confirm: true, expectedUpdatedAt: draft.updatedAt },
    });
    const first = await send();
    assert.equal(first.status, 200);
    assert.equal((await first.json()).hasMore, true);
    await stop(app);
    await launch();
    const second = await send();
    assert.equal(second.status, 200);
    const finished = (await second.json()).campaign;
    assert.equal(finished.status, "partially_failed");
    assert.equal(finished.successCount, 1);
    assert.equal(finished.failureCount, 1);
    assert.equal((await send()).status, 409);
    const captured = (await readMail()).filter(message => message.subject === subject);
    assert.deepEqual(captured.map(message => message.to).sort(), [reader, rejected].sort());
    const mail = captured.find(message => message.to === reader);
    assert.match(mail.text, /Verified article after revision/);
    const removal = tokenFrom(mail, "unsubscribe");
    assert.equal((await call(`/newsletter/unsubscribe#token=${removal}`)).status, 200);
    assert.equal((await subscribers.findOne({ email: reader })).status, "active");
    assert.equal((await call("/api/newsletter/unsubscribe", { method: "POST", data: { token: removal } })).status, 200);
    assert.equal((await subscribers.findOne({ email: reader })).status, "unsubscribed");
    const storedCampaign = await client.db().collection("newslettercampaigns").findOne({ _id: new mongoose.Types.ObjectId(draft.id) });
    assert.equal(storedCampaign.status, "partially_failed");
    assert.ok((await subscribers.indexes()).some(index => index.key.email === 1 && index.unique));
    // Advance only the isolated reader's cooldown, then check the new opt-in.
    await subscribers.updateOne({ email: reader }, { $set: { confirmationSentAt: new Date(0) } });
    assert.equal((await subscribe(reader)).status, 202);
    assert.equal(await subscribers.countDocuments({ email: reader }), 1);
    const resent = (await readMail()).findLast(mail => mail.to === reader && mail.subject === "Confirm your Daily Brief subscription");
    const freshToken = tokenFrom(resent, "confirm");
    assert.equal((await subscribers.findOne({ email: reader })).status, "pending");
    await subscribers.updateOne({ email: reader }, { $set: { confirmationTokenExpiresAt: new Date(0) } });
    assert.equal((await call("/api/newsletter/confirm", { method: "POST", data: { token: freshToken } })).status, 410);
    assert.equal((await subscribers.findOne({ email: reader })).status, "pending");

    await subscribers.insertMany(Array.from({ length: 11 }, (_, index) => ({
      email: `pagination-${index}@example.test`, status: "pending", subscribedAt: new Date(Date.now() - index),
    })));
    const nextSubscribers = await call("/api/admin/newsletter/subscribers?status=pending&q=pagination&page=2", { token: adminToken });
    assert.equal(nextSubscribers.status, 200);
    const nextPage = await nextSubscribers.json();
    assert.equal(nextPage.pagination.totalPages, 2);
    assert.equal(nextPage.subscribers.length, 1);
    assert.equal((await (await call("/api/admin/newsletter/subscribers?q=not-present", { token: adminToken })).json()).subscribers.length, 0);

    await stop(peer);
    await stop(app);
    await stop(mongo);
    await launch();
    const unavailable = await call("/technology");
    const unavailableHtml = await unavailable.text();
    assert.match(unavailableHtml, /News is temporarily unavailable/);
    assert.doesNotMatch(unavailableHtml, /ECONNREFUSED|mongodb:\/\/|MongoServerSelectionError/);

    mongo = launchMongo();
    await waitForMongo();
    await waitFor(app, async () => {
      const recovered = await call(readingPath);
      return recovered.ok && (await recovered.text()).includes("Verified article after revision");
    });
    assert.equal((await subscribers.findOne({ email: reader })).status, "pending");
  } finally {
    await stop(peer);
    await stop(app);
    await client.close();
    await stop(mongo);
    const resolved = await realpath(directory);
    assert.equal(dirname(resolved), temp);
    assert.equal(resolved, directory);
    await rm(resolved, { recursive: true, force: true, maxRetries: 3 });
  }
});
