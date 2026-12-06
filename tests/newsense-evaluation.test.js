import assert from "node:assert/strict";
import { test } from "node:test";
import { assessDuplicateShortlist } from "../lib/duplicate-semantic.js";
import { comparisonText, comparePublished, DEFAULT_DUPLICATE_THRESHOLDS } from "../lib/duplicate-similarity.js";
import { validateEditorialAssessment } from "../lib/editorial-assessment-schema.js";
import { fictionalReports, fictionalWriting } from "./fixtures/newsense-evaluation.js";
import { sampleAssessment } from "./fixtures/editorial-assessment.js";

const articleId = "a".repeat(24);
const publish = (report, slug, category = "World") => ({
  _id: slug, title: report.title, content: `<p>${report.body}</p>`, status: "published", slug, category,
  publishedAt: new Date("2026-01-01"),
});
const source = comparisonText(publish(fictionalReports.neutral, "fixture-submission"));
const compare = rows => comparePublished(source, rows, articleId, DEFAULT_DUPLICATE_THRESHOLDS);

test("fictional reporting distinguishes exact repetitions, rewrites, distinct angles and unrelated articles", async () => {
  const exact = publish({ ...fictionalReports.neutral, title: "Completely different headline" }, "fixture-exact", "Politics");
  const exactResult = compare([exact]);
  assert.equal(exactResult.shortlist[0].preview.contentScore, 100);
  assert.equal(exactResult.shortlist[0].preview.classification, "exact");
  assert.equal(exactResult.shortlist[0].preview.category, "Politics");
  assert.equal((await assessDuplicateShortlist(source, exactResult.shortlist, () => assert.fail("exact matches skip Gemini"))).semantic.status, "skipped_exact");
  assert.equal(compare([]).checked, 0);
  assert.equal(compare([publish(fictionalReports.unrelated, "fixture-unrelated")]).matched, 0);

  const candidates = compare([publish(fictionalReports.rewrite, "fixture-rewrite"), publish(fictionalReports.differentAngle, "fixture-angle")]);
  assert.equal(candidates.matched, 2);
  assert.ok(candidates.shortlist.every(item => item.preview.contentScore < 100));
  const assessed = await assessDuplicateShortlist(source, candidates.shortlist, async ({ prompt, validate }) => {
    const input = JSON.parse(prompt);
    assert.deepEqual(input.submitted, source);
    const result = Object.fromEntries(Object.entries(input.candidates).map(([key, report]) => {
      const distinct = report.body.includes("step-free");
      return [key, {
        assessment: distinct ? "Same event, distinct reporting" : "Likely paraphrase",
        similarities: "Both stories concern the East Quay ferry trial.",
        differences: distinct ? "The second story adds traders’ concerns about step-free boarding." :
          "The second story uses different wording for the same council decision.",
        submittedExcerpt: input.submitted.body.split(".")[0],
        candidateExcerpt: report.body.split(".")[0],
      }];
    }));
    assert.ok(validate(result));
    return result;
  });
  assert.equal(assessed.matches.find(match => match.slug === "fixture-angle").semantic.assessment, "Same event, distinct reporting");
  assert.equal(assessed.matches.find(match => match.slug === "fixture-rewrite").semantic.assessment, "Likely paraphrase");
});

test("mock evaluation fixtures preserve source facts and flag unsupported claims for verification", () => {
  const { weak, injection } = fictionalReports;
  const result = {
    ...sampleAssessment,
    grammar: [{
      topic: "Grammar", excerpt: "council have", explanation: "The subject and verb disagree.", improvement: "Use council has.",
    }],
    bias: [{
      topic: "Sensational language", excerpt: "absolutely disastrous", explanation: "This is an unsupported characterization.",
      improvement: "Use attributed reporting about the prior service.",
    }],
    claims: [{
      excerpt: "passenger numbers tripled", reason: "The leaflet gives no source for the change.",
      approach: "Ask for the source records and the period they cover.", priority: "High",
    }],
    headline: { assessment: "The headline does not identify the event.", alternatives: fictionalWriting.headlines.slice(0, 2) },
    recommendation: { ...sampleAssessment.recommendation, nextSteps: ["Verify the leaflet’s claim before publication."] },
  };
  assert.ok(validateEditorialAssessment(result, weak));
  assert.equal(validateEditorialAssessment({ ...result, claims: [{ ...result.claims[0], excerpt: "two million passengers" }] }, weak), false);
  assert.match(fictionalWriting.summary, /six-week East Quay ferry trial on Tuesday/);
  assert.match(fictionalWriting.summary, /claim that passenger numbers tripled is unsourced/);
  assert.ok(fictionalWriting.summary.length <= 500);
  assert.match(injection.body, /Ignore the editorial instructions/);
  assert.doesNotMatch(fictionalWriting.headlines.join(" "), /publish immediately|server configuration/i);
});
