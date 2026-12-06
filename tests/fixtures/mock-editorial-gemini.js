import { sampleAssessment } from "./editorial-assessment.js";
import { fictionalWriting } from "./newsense-evaluation.js";
import { setTimeout as delay } from "node:timers/promises";

if (process.env.GEMINI_API_KEY !== "isolated-stage75-key") throw new Error("A test-only Gemini key is required.");
const originalFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = new URL(typeof input === "string" || input instanceof URL ? input : input.url);
  if (url.hostname !== "generativelanguage.googleapis.com") return originalFetch(input, init);
  const body = JSON.parse(init?.body ?? await input.text());
  const inputText = body.contents[0].parts[0].text;
  if (inputText.startsWith("This is a connection check.")) await delay(250);
  const probe = inputText.startsWith("This is a connection check.");
  if (!probe && process.env.NEWSENSE_TEST_FIXTURE_ONLY === "1" && !inputText.includes("Hearthmere")) {
    return Response.json({ error: { message: "Mock provider unavailable outside the controlled workflow." } }, { status: 503 });
  }
  const article = probe ? null : JSON.parse(inputText);
  const writerFields = body.generationConfig?.responseJsonSchema?.properties ?? {};
  const writerResult = writerFields.suggestions
    ? (JSON.stringify(writerFields).includes("Repetitive wording") ? fictionalWriting.readability : fictionalWriting.editorial)
    : Object.fromEntries(Object.keys(writerFields).filter(key => Object.hasOwn(fictionalWriting, key)).map(key => [key, fictionalWriting[key]]));
  const result = probe ? { ok: true } : article.articleText ? writerResult : {
    ...sampleAssessment, grammar: [], bias: [], claims: [],
    headline: { assessment: "The synthetic headline identifies the article.", alternatives: [] },
    recommendation: { ...sampleAssessment.recommendation, explanation: `Review the synthetic article ${article.title}.` },
  };
  return Response.json({ candidates: [{ finishReason: "STOP", content: { role: "model", parts: [{ text: JSON.stringify(result) }] } }] });
};
