import { ApiError } from "./api.js";
import { RATE_LIMIT_MESSAGE, SharedLimitError, sharedLimitResponse } from "./shared-rate-limit.js";
import { validObjectId } from "./article-validation.js";
import { SUBSCRIBER_STATUSES, CAMPAIGN_STATUSES, NEWSLETTER_AUDIENCE_LIMIT } from "./newsletter-fields.js";
import { campaignFields, digestToken, newToken, newsletterBody, newsletterEmail, newsletterSecret, newsletterVersion, subscriptionFields, unsubscribeToken, validToken } from "./newsletter-validation.js";
import { campaignEmail, confirmationEmail, mailSettings } from "./newsletter-mail.js";
import { sanitizeArticleContent } from "./article-content.js";

const minute = 60_000;
const day = 24 * 60 * minute;
const leaseDuration = 60_000;
const deferred = { message: "If this address is eligible, a confirmation email will arrive shortly. You can try again in a minute." };
const subscriberFields = "email status categories frequency subscribedAt confirmedAt unsubscribedAt";
const composeFields = ["subject", "content", "selectedArticles"];
const json = (data, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
const subscriberView = row => ({
  id: String(row._id), email: row.email, status: row.status, subscribedAt: row.subscribedAt,
  confirmedAt: row.confirmedAt, unsubscribedAt: row.unsubscribedAt,
});
const campaignView = row => ({
  id: String(row._id), subject: row.subject, content: sanitizeArticleContent(row.content, { httpsOnly: true }), selectedArticles: row.selectedArticles.map(String),
  status: row.status, createdAt: row.createdAt, updatedAt: row.updatedAt, sentAt: row.sentAt,
  recipientCount: row.recipientCount, successCount: row.successCount, failureCount: row.failureCount,
  skippedCount: row.deliveries.filter(item => item.status === "skipped").length,
  uncertainCount: row.deliveries.filter(item => item.status === "uncertain").length,
});

export function createNewsletterApi({ Subscriber, Campaign, publicArticles, connectDB, authenticateToken, sendMail, env, sharedLimits, now = Date.now, mailTimeout = 15000, confirmationTimeout = 6500 }) {
  // Fixed keys and a bounded admin map avoid storing IP headers or arbitrary input.
  const limits = new Map();
  async function limit(key, maximum, window) {
    if (sharedLimits) return sharedLimits.consume("newsletter", key, maximum, window);
    const time = now();
    for (const [id, bucket] of limits) if (bucket.ends <= time) limits.delete(id);
    const bucket = limits.get(key) || { count: 0, ends: time + window };
    if (bucket.count >= maximum || (!limits.has(key) && limits.size >= 256)) {
      throw new SharedLimitError(429, "rate_limited", RATE_LIMIT_MESSAGE, Math.max(1, Math.ceil((bucket.ends - time) / 1000)));
    }
    bucket.count++;
    limits.set(key, bucket);
  }
  const endpoint = handler => async (request, context) => {
    try { return await handler(request, context); }
    catch (error) {
      const limited = sharedLimitResponse(error);
      if (limited) return limited;
      if (error instanceof ApiError) return json({ message: error.message }, error.status);
      console.error("Newsletter request failed.");
      return json({ message: "The newsletter request could not be completed. Please try again." }, 500);
    }
  };
  async function admin(request) {
    const header = request.headers.get("authorization");
    if (!header?.startsWith("Bearer ") || !header.slice(7)) throw new ApiError(401, "Please sign in.");
    const user = await authenticateToken(header.slice(7));
    if (user.role !== "Admin") throw new ApiError(403, "Admin access required.");
    return user;
  }
  async function idFrom(context) {
    const { id } = await context.params;
    if (!validObjectId(id)) throw new ApiError(400, "Invalid record ID.");
    return id.toLowerCase();
  }
  async function deliver(message, timeout = mailTimeout) {
    let timer;
    try {
      const result = await Promise.race([
        Promise.resolve().then(() => sendMail(message)),
        new Promise(resolve => { timer = setTimeout(() => resolve(null), timeout); }),
      ]);
      if (result?.accepted?.length) return "accepted";
      return result?.rejected?.length ? "failed" : "uncertain";
    } catch (error) {
      return error?.responseCode >= 400 && error.responseCode <= 599 ? "failed" : "uncertain";
    } finally { clearTimeout(timer); }
  }

  const subscribe = endpoint(async request => {
    await limit("subscribe", 20, 10 * minute);
    await limit("subscribe-daily", 100, day);
    const values = subscriptionFields(await newsletterBody(request, ["email", "categories", "frequency", "consent"]));
    const settings = mailSettings(env);
    await connectDB();
    await Subscriber.init();
    const time = now();
    const token = newToken();
    let subscriber;
    try {
      subscriber = await Subscriber.findOneAndUpdate({
        email: values.email, status: { $in: ["pending", "unsubscribed"] },
        $or: [{ confirmationSentAt: { $exists: false } }, { confirmationSentAt: { $lte: new Date(time - minute) } }],
      }, {
        $set: { ...values, status: "pending", subscribedAt: new Date(time), confirmationSentAt: new Date(time),
          confirmationTokenHash: digestToken(token), confirmationTokenExpiresAt: new Date(time + day) },
        $unset: { confirmedAt: "", unsubscribedAt: "", unsubscribeNonce: "", unsubscribeTokenHash: "", usedConfirmationHash: "", lastDeliveryAttemptAt: "" },
      }, { new: true, upsert: true, runValidators: true }).select("_id").lean();
    } catch (error) {
      if (error?.code !== 11000) throw error;
      // A matching active/cooling-down subscriber, or a concurrent insert, won the unique email key.
    }
    // Equalize the SMTP portion of the public response for new and existing addresses.
    const [outcome] = await Promise.all([
      subscriber ? deliver(confirmationEmail({ ...settings, to: values.email, token }), confirmationTimeout) : null,
      new Promise(resolve => setTimeout(resolve, confirmationTimeout)),
    ]);
    if (outcome && outcome !== "accepted") console.error("Newsletter confirmation email was not confirmed by SMTP.");
    return json(deferred, 202);
  });

  const confirm = endpoint(async request => {
    await limit("confirm", 60, minute);
    const { token } = await newsletterBody(request, ["token"]);
    if (!validToken(token)) throw new ApiError(400, "This confirmation link is invalid.");
    const hash = digestToken(token);
    await connectDB();
    const pending = await Subscriber.findOne({ confirmationTokenHash: hash, status: "pending" }).select("_id confirmationTokenExpiresAt").lean();
    if (!pending) {
      if (await Subscriber.exists({ usedConfirmationHash: hash })) return json({ message: "This confirmation link has already been used." });
      throw new ApiError(400, "This confirmation link is invalid. Request a new link from the subscription form.");
    }
    const today = new Date(now());
    if (!pending.confirmationTokenExpiresAt || pending.confirmationTokenExpiresAt <= today) {
      throw new ApiError(410, "This confirmation link has expired. Request a new link from the subscription form.");
    }
    const secret = newsletterSecret(env);
    if (!secret) throw new ApiError(503, "Newsletter confirmation is temporarily unavailable.");
    const nonce = newToken();
    const result = await Subscriber.updateOne({
      _id: pending._id, confirmationTokenHash: hash, status: "pending", confirmationTokenExpiresAt: { $gt: today },
    }, {
      $set: { status: "active", confirmedAt: today, usedConfirmationHash: hash, unsubscribeNonce: nonce,
        unsubscribeTokenHash: digestToken(unsubscribeToken(secret, pending._id, nonce)) },
      $unset: { confirmationTokenHash: "", confirmationTokenExpiresAt: "" },
    }, { runValidators: true });
    if (!result.modifiedCount) {
      if (await Subscriber.exists({ usedConfirmationHash: hash })) return json({ message: "This confirmation link has already been used." });
      throw new ApiError(400, "This confirmation link has been replaced. Use the most recent confirmation email.");
    }
    return json({ message: "Your Daily Brief subscription is confirmed." });
  });

  const unsubscribe = endpoint(async request => {
    await limit("unsubscribe", 60, minute);
    const { token } = await newsletterBody(request, ["token"]);
    if (!validToken(token)) throw new ApiError(400, "This unsubscribe link is invalid.");
    await connectDB();
    const hash = digestToken(token);
    const result = await Subscriber.updateOne({ unsubscribeTokenHash: hash, status: "active" }, {
      $set: { status: "unsubscribed", unsubscribedAt: new Date(now()) },
    }, { runValidators: true });
    if (!result.modifiedCount && !(await Subscriber.exists({ unsubscribeTokenHash: hash, status: "unsubscribed" }))) {
      throw new ApiError(400, "This unsubscribe link is invalid or has been replaced.");
    }
    return json({ message: "You are unsubscribed from Daily Brief newsletters." });
  });

  function listFilters(request, statuses, searchField) {
    const params = new URL(request.url).searchParams;
    for (const key of params.keys()) {
      if (!["status", "page", "q"].includes(key) || params.getAll(key).length !== 1) throw new ApiError(400, "Invalid filter.");
    }
    const page = params.get("page") ?? "1";
    const status = params.get("status");
    const search = (params.get("q") || "").trim();
    if (!/^[1-9]\d{0,3}$/.test(page) || (status && !statuses.includes(status)) || search.length > 100) throw new ApiError(400, "Invalid filter or page.");
    const filter = status ? { status } : {};
    if (search) filter[searchField] = { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
    return { page: Number(page), filter };
  }
  const list = (Model, statuses, searchField, sortField, view, key, projection) => endpoint(async request => {
    await admin(request);
    const { page, filter } = listFilters(request, statuses, searchField);
    const limit = 10;
    await connectDB();
    const query = Model.find(filter).sort({ [sortField]: -1, _id: -1 }).skip((page - 1) * limit).limit(limit);
    if (projection) query.select(projection);
    const [rows, total] = await Promise.all([query.lean(), Model.countDocuments(filter)]);
    return json({ [key]: rows.map(view), pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
  });
  const subscribers = list(Subscriber, SUBSCRIBER_STATUSES, "email", "subscribedAt", subscriberView, "subscribers", subscriberFields);
  const campaigns = list(Campaign, CAMPAIGN_STATUSES, "subject", "createdAt", campaignView, "campaigns");
  const stats = endpoint(async request => {
    await admin(request);
    await connectDB();
    const [total, pending, active, unsubscribed, newslettersSent] = await Promise.all([
      Subscriber.countDocuments(), ...SUBSCRIBER_STATUSES.map(status => Subscriber.countDocuments({ status })),
      Campaign.countDocuments({ status: { $in: ["sent", "partially_failed"] }, successCount: { $gt: 0 } }),
    ]);
    return json({ total, pending, active, unsubscribed, newslettersSent });
  });
  const deactivate = endpoint(async (request, context) => {
    await admin(request);
    const id = await idFrom(context);
    await connectDB();
    const row = await Subscriber.findOneAndUpdate({ _id: id, status: { $ne: "unsubscribed" } }, {
      $set: { status: "unsubscribed", unsubscribedAt: new Date(now()) },
      $unset: { confirmationTokenHash: "", confirmationTokenExpiresAt: "" },
    }, { new: true, runValidators: true }).select(subscriberFields).lean();
    if (!row) {
      if (!(await Subscriber.exists({ _id: id }))) throw new ApiError(404, "Subscriber not found.");
      throw new ApiError(409, "This subscriber is already unsubscribed.");
    }
    return json({ subscriber: subscriberView(row), message: "Subscription deactivated." });
  });

  async function selected(ids) {
    const articles = await publicArticles.byIds(ids.map(String));
    if (articles.length !== ids.length) throw new ApiError(400, "One or more selected articles are no longer published.");
    return articles;
  }
  async function campaignById(id) {
    await connectDB();
    const row = await Campaign.findById(id).lean();
    if (!row) throw new ApiError(404, "Newsletter campaign not found.");
    return row;
  }
  const create = endpoint(async request => {
    const user = await admin(request);
    const fields = campaignFields(await newsletterBody(request, composeFields));
    await connectDB();
    await selected(fields.selectedArticles);
    const campaign = await Campaign.create({ ...fields, createdBy: user._id });
    return json({ campaign: campaignView(campaign), message: "Newsletter draft saved." }, 201);
  });
  const detail = endpoint(async (request, context) => {
    await admin(request);
    const row = await campaignById(await idFrom(context));
    const [articles, recipients] = await Promise.all([
      publicArticles.byIds(row.selectedArticles.map(String)),
      row.deliveries.length ? Subscriber.find({ _id: { $in: row.deliveries.map(item => item.subscriber) } }).select("_id email").lean() : [],
    ]);
    const addresses = new Map(recipients.map(recipient => [String(recipient._id), recipient.email]));
    return json({ campaign: campaignView(row), articles,
      deliveries: row.deliveries.map(item => ({ subscriberId: String(item.subscriber), email: addresses.get(String(item.subscriber)),
        status: item.status, attemptedAt: item.attemptedAt, finishedAt: item.finishedAt })) });
  });
  const update = endpoint(async (request, context) => {
    await admin(request);
    const id = await idFrom(context);
    const body = await newsletterBody(request, [...composeFields, "expectedUpdatedAt"]);
    const fields = campaignFields(body);
    const expected = newsletterVersion(body.expectedUpdatedAt);
    await connectDB();
    await selected(fields.selectedArticles);
    const row = await Campaign.findOneAndUpdate({ _id: id, status: "draft", updatedAt: expected }, {
      $set: fields,
    }, { new: true, runValidators: true }).lean();
    if (!row) {
      await campaignById(id);
      throw new ApiError(409, "This draft changed or can no longer be edited. Reload the campaign.");
    }
    return json({ campaign: campaignView(row), message: "Newsletter draft saved." });
  });
  const testEmail = endpoint(async (request, context) => {
    const user = await admin(request);
    const id = await idFrom(context);
    const { email } = await newsletterBody(request, ["email"]);
    const to = newsletterEmail(email);
    await limit(`test:${user._id}`, 3, 60 * minute);
    await limit("test-global", 10, 60 * minute);
    const settings = mailSettings(env);
    const row = await campaignById(id);
    const articles = await selected(row.selectedArticles);
    const result = await deliver(campaignEmail({ ...settings, to, campaign: row, articles }));
    if (result !== "accepted") throw new ApiError(502, result === "uncertain"
      ? "The test email outcome is uncertain. Check the inbox before sending another test."
      : "The mail server rejected the test email.");
    return json({ message: "The mail server accepted the test email." });
  });

  const cadenceFilter = time => ({
    $or: [
      { lastDeliveryAttemptAt: { $exists: false } },
      { frequency: "Daily", lastDeliveryAttemptAt: { $lte: new Date(time - day) } },
      { frequency: "Weekly", lastDeliveryAttemptAt: { $lte: new Date(time - 7 * day) } },
    ],
  });
  const categoryFilter = articles => articles.length ? { categories: { $in: [...new Set(articles.map(article => article.category))] } } : {};
  async function writeLease(id, leaseId, set, release = false) {
    const updated = await Campaign.findOneAndUpdate({ _id: id, status: "sending", leaseId }, {
      $set: set, ...(release && { $unset: { leaseId: "", leaseUntil: "" } }),
    }, { new: true, runValidators: true }).lean();
    if (!updated) throw new ApiError(409, "The send session changed. Reload the campaign.");
    return updated;
  }

  const send = endpoint(async (request, context) => {
    const user = await admin(request);
    await limit(`send-step:${user._id}`, 45, minute);
    const id = await idFrom(context);
    const input = await newsletterBody(request, ["confirm", "expectedUpdatedAt"]);
    if (input.confirm !== true) throw new ApiError(400, "Confirm that you want to send this newsletter.");
    const settings = mailSettings(env);
    const current = await campaignById(id);
    const time = now();
    const leaseId = newToken();
    const lease = { leaseId, leaseUntil: new Date(time + leaseDuration) };
    let campaign;
    if (current.status === "draft") {
      const expected = newsletterVersion(input.expectedUpdatedAt);
      await limit(`start:${user._id}`, 3, 60 * minute);
      await limit("start-global", 5, 60 * minute);
      const articles = await selected(current.selectedArticles);
      const audience = await Subscriber.find({ status: "active", confirmedAt: { $type: "date" }, ...categoryFilter(articles), ...cadenceFilter(time) })
        .select("_id confirmedAt").sort({ _id: 1 }).limit(NEWSLETTER_AUDIENCE_LIMIT + 1).lean();
      if (audience.length > NEWSLETTER_AUDIENCE_LIMIT) throw new ApiError(409, `This workflow supports up to ${NEWSLETTER_AUDIENCE_LIMIT} eligible subscribers per campaign.`);
      if (!audience.length) throw new ApiError(409, "There are no eligible confirmed subscribers for this campaign.");
      campaign = await Campaign.findOneAndUpdate({ _id: id, status: "draft", updatedAt: expected }, {
        $set: { ...lease, status: "sending", recipientCount: audience.length,
          deliveries: audience.map(row => ({ subscriber: row._id, consentAt: row.confirmedAt, status: "queued" })) },
      }, { new: true, runValidators: true }).lean();
    } else if (current.status === "sending") {
      campaign = await Campaign.findOneAndUpdate({ _id: id, status: "sending",
        $or: [{ leaseUntil: { $exists: false } }, { leaseUntil: { $lte: new Date(time) } }],
      }, { $set: lease }, { new: true, runValidators: true }).lean();
    } else throw new ApiError(409, "This campaign has already finished sending.");
    if (!campaign) throw new ApiError(409, "The campaign changed or a send request is already running. Reload before continuing.");

    const deliveries = campaign.deliveries;
    for (const item of deliveries) {
      if (item.status === "sending") Object.assign(item, { status: "uncertain", finishedAt: new Date(now()) });
    }
    const next = deliveries.find(item => item.status === "queued");
    if (next) {
      const articles = await publicArticles.byIds(campaign.selectedArticles.map(String));
      if (articles.length !== campaign.selectedArticles.length) {
        for (const item of deliveries) {
          if (item.status === "queued") Object.assign(item, { status: "failed", finishedAt: new Date(now()) });
        }
      } else {
        // Persist the attempt before SMTP. A crashed worker's attempted recipient is never resent.
        Object.assign(next, { status: "sending", attemptedAt: new Date(now()) });
        await writeLease(id, leaseId, { deliveries });
        const recipient = await Subscriber.findOneAndUpdate({
          _id: next.subscriber, status: "active", confirmedAt: next.consentAt, unsubscribeNonce: { $type: "string" },
          ...categoryFilter(articles), ...cadenceFilter(now()),
        }, { $set: { lastDeliveryAttemptAt: new Date(now()) } }, { new: true }).select("email categories unsubscribeNonce unsubscribeTokenHash").lean();
        let outcome = "skipped";
        if (recipient) {
          const token = unsubscribeToken(newsletterSecret(env), recipient._id, recipient.unsubscribeNonce);
          if (digestToken(token) !== recipient.unsubscribeTokenHash) outcome = "failed";
          else if (now() < campaign.leaseUntil.getTime() - mailTimeout) {
            const matching = articles.filter(article => recipient.categories.includes(article.category));
            outcome = await deliver(campaignEmail({ ...settings, to: recipient.email, campaign, articles: matching, token }));
          } else outcome = "uncertain";
        }
        Object.assign(next, { status: outcome, finishedAt: new Date(now()) });
      }
    }

    const hasMore = deliveries.some(item => item.status === "queued");
    const successCount = deliveries.filter(item => item.status === "accepted").length;
    const failureCount = deliveries.filter(item => ["failed", "uncertain"].includes(item.status)).length;
    const finish = hasMore ? {} : {
      status: successCount ? (failureCount ? "partially_failed" : "sent") : "failed",
      sentAt: new Date(now()),
    };
    const row = await writeLease(id, leaseId, { deliveries, successCount, failureCount, ...finish }, true);
    return json({ campaign: campaignView(row), hasMore, message: hasMore ? "Delivery progress saved." : "Campaign processing finished." });
  });

  return { subscribe, confirm, unsubscribe, subscribers, stats, deactivate, campaigns, create, detail, update, testEmail, send };
}
