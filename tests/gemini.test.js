import assert from "node:assert/strict";
import { test } from "node:test";
import { ApiError as SdkError } from "@google/genai";
import { ApiError } from "../lib/api.js";
import { DEFAULT_GEMINI_MODEL, GeminiError, createGeminiGenerator } from "../lib/gemini-generation.js";
import { createNewsSenseTest } from "../lib/newsense-api.js";

const answer = (text, finishReason = "STOP") => ({
  candidates: [{ finishReason, content: { parts: [{ thought: true, text: "internal reasoning" }, { text }] } }],
});
const schema = { type: "object", properties: { ok: { type: "boolean" } }, required: ["ok"] };
const validate = output => output?.ok === true;
const prompt = "Synthetic connection fixture";

test("Gemini generation uses the default and configured models with bounded text and structured JSON", async () => {
  const calls = [];
  const generate = createGeminiGenerator({
    getModel: () => " ",
    requestGeneration: options => {
      calls.push(options);
      return answer(options.config.responseMimeType ? '{"ok":true}' : "  Synthetic response  ");
    },
  });
  assert.equal(await generate({ prompt }), "Synthetic response");
  assert.deepEqual(await generate({ prompt, schema, validate, maxOutputTokens: 64 }), { ok: true });
  assert.equal(calls[0].model, DEFAULT_GEMINI_MODEL);
  assert.equal(calls[0].config.responseMimeType, undefined);
  assert.equal(calls[1].config.responseMimeType, "application/json");
  assert.deepEqual(calls[1].config.responseJsonSchema, schema);
  assert.equal(calls[1].config.maxOutputTokens, 64);
  const configured = createGeminiGenerator({ getModel: () => " gemini-example ", requestGeneration: ({ model }) => answer(model) });
  assert.equal(await configured({ prompt }), "gemini-example");
});

test("invalid Gemini options fail before the SDK runs", async () => {
  const fail = () => assert.fail("SDK should not be called");
  const generate = createGeminiGenerator({ getModel: () => undefined, requestGeneration: fail });
  const cyclic = {}; cyclic.self = cyclic;
  for (const input of [null, {}, { prompt: " " }, { prompt: "x".repeat(16_001) }, { prompt, maxOutputTokens: 2050 },
    { prompt, schema }, { prompt, validate }, { prompt, schema: {}, validate }, { prompt, schema: cyclic, validate }]) {
    await assert.rejects(generate(input), { code: "invalid_input" });
  }
  const wrongModel = createGeminiGenerator({ getModel: () => "https://other.example.test/", requestGeneration: fail });
  await assert.rejects(wrongModel({ prompt }), { code: "model_unavailable" });
});

test("Gemini rejects invalid, blocked, truncated and shape-mismatched output", async () => {
  for (const response of [answer("invalid"), answer('{"ok":false}'), answer('{"ok":true}', "MAX_TOKENS"),
    { ...answer('{"ok":true}'), promptFeedback: { blockReason: "SAFETY" } }, answer("")]) {
    const generate = createGeminiGenerator({ getModel: () => undefined, requestGeneration: () => response });
    await assert.rejects(generate({ prompt, schema, validate }), { code: "invalid_response" });
  }
});

test("Gemini errors are classified without exposing provider payloads", async () => {
  const credential = JSON.stringify({ error: { message: "private fixture diagnostic", details: [{ reason: "API_KEY_INVALID" }] } });
  for (const [error, code] of [
    [new GeminiError("missing_key"), "missing_key"], [new SdkError({ status: 400, message: credential }), "invalid_credentials"],
    ...[[400, "request_rejected"], [401, "invalid_credentials"], [403, "invalid_credentials"], [404, "model_unavailable"],
      [429, "rate_limited"], [503, "service_unavailable"], [504, "timeout"]]
      .map(([status, tag]) => [new SdkError({ status, message: "private fixture diagnostic" }), tag]),
    [new Error("private fixture diagnostic"), "service_unavailable"],
  ]) {
    const generate = createGeminiGenerator({ getModel: () => undefined, requestGeneration: async () => { throw error; } });
    await assert.rejects(generate({ prompt }), failure => {
      assert.equal(failure.code, code);
      assert.equal(failure.cause, undefined);
      assert.doesNotMatch(failure.message, /private fixture diagnostic/);
      return true;
    });
  }
});

test("Gemini enforces its deadline and aborts a stalled SDK request", async () => {
  let signal;
  const generate = createGeminiGenerator({
    getModel: () => undefined, timeoutMs: 5,
    requestGeneration: ({ config }) => { signal = config.abortSignal; return new Promise(() => {}); },
  });
  await assert.rejects(generate({ prompt }), { code: "timeout" });
  assert.equal(signal.aborted, true);
});

const request = (token, body) => new Request("http://localhost/api/admin/newsense/test", {
  method: "POST", headers: token ? { Authorization: `Bearer ${token}` } : {}, body,
});
const auth = async token => {
  if (token === "expired") throw new ApiError(401, "private authentication diagnostic");
  if (token === "database-down") throw new Error("private database diagnostic");
  return { _id: token, role: token === "writer" ? "Journalist" : "Admin" };
};

test("NewsSense requires an admin and accepts only a no-body, synthetic probe", async () => {
  const calls = [];
  const endpoint = createNewsSenseTest({
    authenticateToken: auth,
    generate: options => { calls.push(options); return { ok: true, hidden: "provider response remains private" }; },
  });
  for (const [token, body, status] of [[undefined, undefined, 401], ["expired", undefined, 401],
    ["database-down", undefined, 503], ["writer", undefined, 403], ["admin", "private input rejected", 400]]) {
    const response = await endpoint(request(token, body));
    assert.equal(response.status, status);
    assert.doesNotMatch(await response.text(), /private/);
  }
  assert.equal(calls.length, 0);
  const response = await endpoint(request("admin"));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  assert.deepEqual(await response.json(), { ok: true, message: "Gemini connection verified." });
  assert.match(calls[0].prompt, /connection check/);
  assert.equal(calls[0].validate({ ok: true, extra: 1 }), false);
  const emptyStream = new ReadableStream({ start(controller) { controller.close(); } });
  assert.equal((await endpoint(new Request("http://localhost/api/admin/newsense/test", {
    method: "POST", headers: { Authorization: "Bearer admin" }, body: emptyStream, duplex: "half",
  }))).status, 200);
});

test("NewsSense enforces per-admin and process limits and resets its window", async () => {
  let time = 100;
  const endpoint = createNewsSenseTest({ authenticateToken: auth, generate: async () => {}, now: () => time });
  for (let admin = 0; admin < 4; admin++) {
    for (let attempt = 0; attempt < 3; attempt++) {
      assert.equal((await endpoint(request(`admin-${admin}`))).status, 200);
    }
    assert.equal((await endpoint(request(`admin-${admin}`))).status, 429);
  }
  const limited = await endpoint(request("another-admin"));
  assert.equal(limited.status, 429);
  assert.equal(limited.headers.get("Retry-After"), "60");
  time += 60_000;
  assert.equal((await endpoint(request("another-admin"))).status, 200);
});

test("NewsSense maps configuration and provider failures to sanitized responses", async () => {
  for (const [code, status] of [["missing_key", 503], ["invalid_credentials", 503], ["model_unavailable", 503],
    ["rate_limited", 429], ["timeout", 504], ["invalid_response", 502]]) {
    const endpoint = createNewsSenseTest({
      authenticateToken: auth, generate: async () => { throw new GeminiError(code); },
    });
    const response = await endpoint(request("admin"));
    assert.equal(response.status, status);
    assert.equal((await response.json()).code, code);
  }
});
