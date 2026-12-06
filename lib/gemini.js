import "server-only";
import { GoogleGenAI } from "@google/genai";
import { createGeminiGenerator, GeminiError, GEMINI_TIMEOUT_MS } from "./gemini-generation.js";
import { sharedLimits } from "./rate-limit-server";
import { reserveGeminiRequest } from "./shared-rate-limit";

export const generateGemini = createGeminiGenerator({
  getModel: () => process.env.GEMINI_MODEL,
  requestGeneration: async request => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) throw new GeminiError("missing_key");
    const client = new GoogleGenAI({
      apiKey,
      vertexai: false,
      httpOptions: {
        baseUrl: "https://generativelanguage.googleapis.com",
        timeout: GEMINI_TIMEOUT_MS,
        retryOptions: { attempts: 1 },
      },
    });
    const refund = await reserveGeminiRequest(sharedLimits, process.env.GEMINI_REQUESTS_PER_MINUTE);
    if (request.config.abortSignal.aborted) {
      await refund();
      request.config.abortSignal.throwIfAborted();
    }
    return client.models.generateContent(request);
  },
});
