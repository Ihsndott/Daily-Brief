import assert from "node:assert/strict";
import fs from "node:fs";
import crypto from "node:crypto";

const origin = process.env.SMOKE_BASE_URL || "http://127.0.0.1:3000";
const hash = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
let checks = 0;
for (const path of ["/", "/politics", "/business", "/technology", "/world", "/culture", "/sports", "/login", "/subscribe", "/set-password"]) {
  const response = await fetch(origin + path);
  assert.equal(response.status, 200, path);
  assert.match(await response.text(), /Daily Brief/);
  checks++;
}
for (const path of ["/admin/dashboard", "/journalist/dashboard"]) {
  const response = await fetch(origin + path, { redirect: "manual" });
  assert.equal(response.status, 307, path);
  assert.equal(new URL(response.headers.get("location"), origin).pathname, "/login");
  checks++;
}
for (const [old, canonical] of [["Politics", "politics"], ["Business", "business"], ["Technology", "technology"], ["World", "world"], ["Culture", "culture"], ["Sports", "sports"], ["Subscribe", "subscribe"], ["JournalistLogin", "login"], ["journalist-login", "login"]]) {
  const response = await fetch(`${origin}/${old}?from=legacy`, { redirect: "manual" });
  assert.equal(response.status, 308);
  const url = new URL(response.headers.get("location"), origin);
  assert.equal(url.origin, origin);
  assert.equal(url.pathname, `/${canonical}`);
  assert.equal(url.search, "?from=legacy");
  checks++;
}
for (const path of fs.readdirSync("public", { recursive: true }).filter(path => fs.statSync(`public/${path}`).isFile())) {
  const response = await fetch(`${origin}/${path.replaceAll("\\", "/")}`);
  assert.equal(response.status, 200, path);
  assert.equal(hash(Buffer.from(await response.arrayBuffer())), hash(fs.readFileSync(`public/${path}`)), path);
  checks++;
}
assert.equal((await fetch(origin + "/api/journalists")).status, 401); checks++;
assert.equal((await fetch(origin + "/api/auth/session")).status, 401); checks++;
assert.equal((await fetch(origin + "/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })).status, 400); checks++;
assert.equal((await fetch(origin + "/does-not-exist")).status, 404); checks++;
console.log(`${checks} HTTP checks passed: public pages, legacy URLs, dashboard guards, API validation and byte-identical assets. No database writes or emails.`);
