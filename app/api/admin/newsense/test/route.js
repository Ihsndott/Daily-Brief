import { sharedLimits } from "@/lib/rate-limit-server";
import { generateGemini } from "@/lib/gemini";
import { createNewsSenseTest } from "@/lib/newsense-api";
import { api } from "@/lib/server";

export const runtime = "nodejs";
export const maxDuration = 30;
export const POST = createNewsSenseTest({ authenticateToken: api.authenticateToken, sharedLimits, generate: generateGemini });
