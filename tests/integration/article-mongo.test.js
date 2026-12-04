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

test("isolated MongoDB persists editorial and newsletter workflows across Next.js processes", { timeout: 120000 }, async () => {
  assert.ok(process.env.TEST_MONGOD_PATH, "Set TEST_MONGOD_PATH to the local mongod executable");
  const temp = await realpath(tmpdir());
  const directory = await mkdtemp(join(temp, "daily-brief-mongo-"));
  const dbPort = await freePort();
  const appPort = await freePort();
  const uri = `mongodb://${loopback}:${dbPort}/daily_brief_stage3_test`;
  const base = `http://${loopback}:${appPort}`;
  const mongo = start(process.env.TEST_MONGOD_PATH, ["--dbpath", directory, "--bind_ip", loopback, "--port", String(dbPort)]);
  const client = new mongoose.mongo.MongoClient(uri, { serverSelectionTimeoutMS: 400 });
  const capture = join(directory, "newsletter-spool.jsonl");
  const env = { ...process.env, NODE_ENV: "production", MONGO_URI: uri, JWT_SECRET: randomBytes(32).toString("hex"), FRONTEND_URL: base,
    EMAIL_USER: "isolated-sender@example.test", EMAIL_PASSWORD: "unused-test-only", NEWSLETTER_TOKEN_SECRET: randomBytes(32).toString("hex"), TEST_NEWSLETTER_CAPTURE: capture,
  };
  let app;

  async function launch() {
    app = start(process.execPath, ["--import", "./tests/fixtures/capture-newsletter-smtp.js", "node_modules/next/dist/bin/next", "start", "--hostname", loopback, "--port", String(appPort)], env);
    await waitFor(app, async () => (await fetch(`${base}/login`)).ok);
  }

  async function call(path, { method = "GET", data, token, key } = {}) {
    return fetch(`${base}${path}`, {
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
    await waitFor(mongo, async () => {
      const socket = createConnection({ host: loopback, port: dbPort });
      try { await once(socket, "connect"); return true; }
      finally { socket.destroy(); }
    });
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
    assert.match(await (await call("/technology")).text(), /No published technology articles yet/);
    const login = await call("/api/auth/login", { method: "POST", data: { email, password } });
    assert.equal(login.status, 200);
    const { token } = await login.json();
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
    const action = (name, updatedAt, feedback) => call(`${path}/${name}`, {
      method: "POST", token: adminToken, data: { expectedUpdatedAt: updatedAt, ...(feedback && { feedback }) },
    });
    const firstVersion = (await submitted.json()).article.updatedAt;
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
    assert.equal((await action("publish", approval.article.updatedAt)).status, 200);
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
    const publicArticle = await call(path).then(response => response.json());
    assert.equal(publicArticle.article.status, "published");
    assert.equal(publicArticle.article.title, "Verified article after revision");
    assert.equal(publicArticle.article.reviewedBy, undefined);
    assert.equal(publicArticle.article.adminFeedback, undefined);
    assert.equal(publicArticle.article.authorName, "Isolated Writer");
    assert.equal((await call(readingPath)).status, 200);
    const stored = await client.db().collection("articles").findOne({ _id: new mongoose.Types.ObjectId(article.id) });
    assert.equal(stored.status, "published");
    assert.equal(String(stored.reviewedBy), String(admin.insertedId));
    for (const field of ["submittedAt", "reviewedAt", "publishedAt"]) assert.ok(stored[field] instanceof Date);
    assert.equal(stored.content, articleInput.content);

    const reader = "newsletter-reader@example.test", rejected = "rejected-newsletter@example.test";
    const subscribe = address => call("/api/newsletter/subscribe", { method: "POST", data: { email: address, consent: true } });
    const subscriptions = await Promise.all([subscribe(reader), subscribe(reader.toUpperCase()), subscribe(rejected)]);
    assert.deepEqual(subscriptions.map(response => response.status), [202, 202, 202]);
    const subscribers = client.db().collection("subscribers");
    assert.equal(await subscribers.countDocuments(), 2);
    const readMail = async () => (await readFile(capture, "utf8")).trim().split("\n").map(line => JSON.parse(line));
    const firstMail = await readMail();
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
  } finally {
    await stop(app);
    await client.close();
    await stop(mongo);
    const resolved = await realpath(directory);
    assert.equal(dirname(resolved), temp);
    assert.equal(resolved, directory);
    await rm(resolved, { recursive: true, force: true, maxRetries: 3 });
  }
});
