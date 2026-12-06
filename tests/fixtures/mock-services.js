// Explicit Node --import preload for the isolated browser-test server only.
// The application never imports this file. No real MongoDB or SMTP connections.
import fs from "node:fs";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import nodemailer from "nodemailer";
import User from "../../models/User.js";
import Subscriber from "../../models/Subscriber.js";
import Campaign from "../../models/NewsletterCampaign.js";
import ArticleAnalysis from "../../models/ArticleAnalysis.js";
import RateLimit from "../../models/RateLimit.js";
import { rateLimitCollection } from "./rate-limit-collection.js";
import { analysisModelFixture } from "./analysis-store.js";
import { createNewsletterStores } from "./newsletter-store.js";
import "./article-store.js";

process.env.JWT_SECRET = "browser-test-only-jwt-secret";
process.env.NEWSLETTER_TOKEN_SECRET = "browser-test-only-newsletter-secret";
process.env.MONGO_URI = "mongodb://unused-test-adapter/daily-brief-test";
process.env.FRONTEND_URL = "http://127.0.0.1:3001";
process.env.EMAIL_USER = "sender@example.test";
process.env.EMAIL_PASSWORD = "test-only-not-an-email-password";
delete process.env.SMTP_EMAIL;
const password = await bcrypt.hash("Browser-test-password-123", 12);
const users = [
  { _id: "111111111111111111111111", name: "Test Admin", email: "admin@example.test", password, role: "Admin", isActive: true, isApproved: true },
  { _id: "222222222222222222222222", name: "Test Writer", email: "writer@example.test", password, role: "Journalist", isActive: true, isApproved: true },
  { _id: "333333333333333333333333", name: "Second Test Writer", email: "other-writer@example.test", password, role: "Journalist", isActive: true, isApproved: true },
];
mongoose.connect = async () => {
  if (process.env.TEST_PUBLIC_NEWS_DB_ERROR === "1") throw new Error("SYNTHETIC_PRIVATE_DATABASE_ERROR");
  return mongoose;
};
User.findById = async id => users.find(user => user._id === String(id));
User.findOne = query => {
  const user = users.find(user => Object.entries(query).every(([key, value]) => user[key] === value));
  return { then: (resolve, reject) => Promise.resolve(user).then(resolve, reject), select: async () => user };
};
User.find = query => ({ select: () => ({
  sort: async () => users.filter(user => user.role === query.role),
  lean: async () => users.filter(user => query._id?.$in.includes(user._id)).map(({ _id, name }) => ({ _id, name })),
}) });
User.create = async data => {
  if (users.some(user => user.email === data.email)) throw Object.assign(new Error("Duplicate"), { code: 11000 });
  const user = { _id: new mongoose.Types.ObjectId().toString(), ...data, createdAt: new Date() };
  users.push(user); return user;
};
User.deleteOne = async query => {
  const index = users.findIndex(user => user._id === query._id && user.isApproved === query.isApproved);
  if (index >= 0) users.splice(index, 1);
};
User.findOneAndUpdate = async (query, update) => {
  const user = users.find(user => user.role === query.role && user.isApproved === query.isApproved && user.invitationTokenHash === query.invitationTokenHash && user.invitationExpiresAt > query.invitationExpiresAt.$gt);
  if (!user) return null;
  Object.assign(user, update.$set);
  for (const key of Object.keys(update.$unset)) delete user[key];
  return user;
};
const stores = createNewsletterStores();
Object.assign(Subscriber, stores.subscribers.model);
Object.assign(Campaign, stores.campaigns.model);
Object.assign(ArticleAnalysis, analysisModelFixture());
RateLimit.init = async () => RateLimit;
Object.assign(RateLimit.collection, rateLimitCollection());
fs.writeFileSync(".tmp-browser-newsletter.jsonl", "");
nodemailer.createTransport = options => ({ sendMail: async mail => {
  if (options.disableFileAccess) fs.appendFileSync(".tmp-browser-newsletter.jsonl", `${JSON.stringify(mail)}\n`);
  else fs.writeFileSync(".tmp-browser-mail.json", JSON.stringify(mail));
  return { messageId: "test-only", accepted: [mail.to], rejected: [] };
} });
