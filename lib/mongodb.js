import mongoose from "mongoose";
import dns from "node:dns";

const cache = globalThis.dailyBriefMongo || (globalThis.dailyBriefMongo = { connection: null, promise: null });

export default async function connectDB() {
  if (cache.connection) return cache.connection;
  const uri = process.env.MONGO_URI;
  if (!uri) throw new Error("MONGO_URI is not configured");
  if (!cache.promise) {
    // The Windows resolver refused SRV/TXT queries. Only SRV URIs need this override.
    if (uri.startsWith("mongodb+srv://")) dns.setServers(["8.8.8.8", "8.8.4.4"]);
    cache.promise = mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  }
  const pending = cache.promise;
  try {
    cache.connection = await pending;
    return cache.connection;
  } catch (error) {
    if (cache.promise === pending) cache.promise = null;
    throw error;
  }
}
