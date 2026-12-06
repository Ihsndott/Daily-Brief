import { createHmac, randomUUID } from "node:crypto";

export const RATE_LIMIT_MESSAGE = "Too many requests. Please wait a moment and try again.";
export class SharedLimitError extends Error {
  constructor(status, code, message, retryAfter) {
    super(message);
    Object.assign(this, { status, code, retryAfter });
  }
}
export function sharedLimitResponse(error) {
  if (!(error instanceof SharedLimitError)) return null;
  return Response.json({ code: error.code, message: error.message }, { status: error.status, headers: {
    "Cache-Control": "no-store", ...(error.retryAfter && { "Retry-After": String(error.retryAfter) }),
  } });
}

const expired = { $lte: [{ $ifNull: ["$expiresAt", new Date(0)] }, "$$NOW"] };
const expiry = milliseconds => ({ $add: ["$$NOW", milliseconds] });
const unavailable = () => new SharedLimitError(503, "limits_unavailable", "Request protection is temporarily unavailable. Please try again.");

export async function reserveGeminiRequest(limiter, raw = "20") {
  if (!/^\d{1,4}$/.test(raw) || Number(raw) < 1) throw unavailable();
  return limiter.consume("gemini-outbound", "global", Number(raw), 60_000);
}

export function createSharedRateLimit({ collection, ready, secret, now = Date.now }) {
  function key(prefix, namespace, identity) {
    if (!secret()) throw unavailable();
    return prefix + createHmac("sha256", secret()).update(JSON.stringify([namespace, identity])).digest("hex");
  }

  async function update(key, pipeline) {
    try {
      await ready();
      // Two concurrent first writes can race on _id. The loser retries against the existing row.
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          return await collection.findOneAndUpdate({ _id: key }, pipeline, {
            upsert: true, returnDocument: "after", maxTimeMS: 3500,
          });
        } catch (error) {
          if (error?.code !== 11000 || attempt === 2) throw error;
        }
      }
    } catch { throw unavailable(); }
  }

  async function consume(namespace, identity, maximum, windowMs) {
    const id = key("r:", namespace, identity);
    const result = await update(id, [{ $set: {
      count: { $cond: [expired, 1, { $min: [maximum + 1, { $add: ["$count", 1] }] }] },
      expiresAt: { $cond: [expired, expiry(windowMs), "$expiresAt"] },
    } }]);
    if (!result || !Number.isInteger(result.count) || !(result.expiresAt instanceof Date)) throw unavailable();
    if (result.count > maximum) throw new SharedLimitError(429, "rate_limited", RATE_LIMIT_MESSAGE,
      Math.max(1, Math.min(Math.ceil(windowMs / 1000), Math.ceil((result.expiresAt.getTime() - now()) / 1000))));
    return async () => {
      try {
        await collection.updateOne({ _id: id, expiresAt: result.expiresAt, count: { $gt: 0 } },
          { $inc: { count: -1 } }, { maxTimeMS: 3500 });
      } catch { /* A failed refund retains the conservative limit. */ }
    };
  }

  async function acquire(namespace, identities, leaseMs = 45_000) {
    const owner = randomUUID();
    const held = [];
    const release = async () => {
      // A delayed release cannot delete another owner's newer lease.
      await Promise.allSettled(held.map(async _id => collection.deleteOne({ _id, owner }, { maxTimeMS: 3500 })));
    };
    try {
      for (const identity of new Set(identities)) {
        const id = key("l:", namespace, identity);
        const result = await update(id, [{ $set: {
          owner: { $cond: [expired, owner, "$owner"] },
          expiresAt: { $cond: [expired, expiry(leaseMs), "$expiresAt"] },
        } }]);
        if (!result) throw unavailable();
        if (result.owner !== owner) throw new SharedLimitError(409, "request_in_progress",
          "A NewsSense request is already running for this account or article.");
        held.push(id);
      }
      return release;
    } catch (error) {
      await release();
      throw error;
    }
  }

  async function guard(namespace, identity, maximum, total, lockIdentities) {
    const release = await acquire(namespace, lockIdentities);
    try {
      await consume(namespace, identity, maximum, 60_000);
      await consume(namespace, "global", total, 60_000);
      return release;
    } catch (error) {
      await release();
      throw error;
    }
  }
  return { consume, acquire, guard };
}

// Handler unit tests can use an isolated in-memory clock. Routes always supply MongoDB.
export function createToolProtection(shared, namespace, maximum, total, conflictCode, now) {
  const counts = new Map();
  const active = new Set();
  let ends = 0;
  let requests = 0;
  return async (identity, articleId) => {
    const keys = [`account:${identity}`, ...(articleId ? [`article:${articleId}`] : [])];
    const blocked = () => new SharedLimitError(409, conflictCode, "A NewsSense request is already running for this account or article.");
    if (shared) {
      try { return await shared.guard(namespace, identity, maximum, total, keys); }
      catch (error) { if (error.code === "request_in_progress") throw blocked(); throw error; }
    }
    const time = now();
    if (time >= ends) {
      ends = time + 60_000;
      counts.clear();
      requests = 0;
    }
    const count = counts.get(identity) || 0;
    if (count >= maximum || requests >= total) throw new SharedLimitError(429, "rate_limited", RATE_LIMIT_MESSAGE, Math.ceil((ends - time) / 1000));
    if (keys.some(key => active.has(key))) throw blocked();
    counts.set(identity, count + 1);
    requests++;
    keys.forEach(key => active.add(key));
    return () => keys.forEach(key => active.delete(key));
  };
}
