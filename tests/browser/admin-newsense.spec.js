import { captureWorkspace } from "../fixtures/capture-workspace-ui.js";
import { expect, test } from "@playwright/test";
import { reviewBody, reviewSummary, reviewTitle, sampleAssessment } from "../fixtures/editorial-assessment.js";

const password = "Browser-test-password-123";
async function signIn(request, email) {
  const response = await request.post("/api/auth/login", { data: { email, password } });
  expect(response.status()).toBe(200);
  return { Authorization: `Bearer ${(await response.json()).token}` };
}

async function createArticle(request, headers, title, submit = true) {
  const response = await request.post("/api/articles", { headers, data: {
    title, summary: reviewSummary, content: `<p>${reviewBody}</p>`, category: "Politics",
  } });
  expect(response.status()).toBe(201);
  const { article } = await response.json();
  if (!submit) return article;
  const submitted = await request.post(`/api/articles/${article.id}/submit`, { headers });
  expect(submitted.status()).toBe(200);
  return (await submitted.json()).article;
}

test("admin NewsSense renders only requested analysis, copies advisory feedback, and handles stale articles", async ({ page }) => {
  test.setTimeout(90_000);
  await page.route("https://fonts.googleapis.com/**", route => route.abort());
  await page.route("https://fonts.gstatic.com/**", route => route.abort());
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { value: { writeText: async text => { window.copiedEditorialFeedback = text; } } });
  });
  const writer = await signIn(page.request, "other-writer@example.test");
  const first = await createArticle(page.request, writer, `${reviewTitle} after the transport committee hears testimony about accessibility and the timetable for the proposed route`);
  const second = await createArticle(page.request, writer, "Second transit review for NewsSense");
  const admin = await signIn(page.request, "admin@example.test");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/login");
  await page.evaluate(token => sessionStorage.setItem("adminToken", token), admin.Authorization.slice(7));
  await page.goto("/admin/dashboard");

  let calls = 0;
  const literal = "<img src=x onerror=alert(1)>";
  let hold;
  let release;
  let fail = true;
  await page.route("**/api/admin/newsense/analyze", async route => {
    calls++;
    const { articleId, expectedUpdatedAt } = route.request().postDataJSON();
    const chosen = [first, second].find(article => article.id === articleId);
    expect(route.request().postDataJSON()).toEqual({ articleId: chosen.id, expectedUpdatedAt: chosen.updatedAt });
    if (hold) {
      const gate = new Promise(resolve => { release = resolve; });
      hold();
      await gate;
      await route.fulfill({ json: { articleId, updatedAt: expectedUpdatedAt, completedAt: new Date().toISOString(),
        analysis: { ...sampleAssessment, overallScore: 78 } } }).catch(() => {});
      return;
    }
    if (fail) {
      fail = false;
      await route.fulfill({ status: 504, json: { message: "NewsSense took too long." } });
    } else {
      await route.fulfill({ json: { articleId, updatedAt: expectedUpdatedAt, completedAt: new Date().toISOString(),
        analysis: { ...sampleAssessment, overallScore: 78, headline: { ...sampleAssessment.headline, assessment: literal } } } });
    }
  });

  await page.getByRole("button", { name: `Review ${first.title}`, exact: true }).click();
  const preview = page.getByRole("region", { name: "Article review" });
  const panel = page.getByRole("complementary", { name: "NewsSense AI" });
  await expect(panel.getByText("NewsSense AI provides editorial assistance, not independent fact-checking.", { exact: false })).toBeVisible();
  await expect(panel).toBeVisible();
  expect(calls).toBe(0);
  for (const [width, beside] of [[1920, true], [1440, true], [1280, false], [1024, false], [768, false], [430, false], [390, false], [375, false], [320, false]]) {
    await page.setViewportSize({ width, height: 900 });
    const left = await preview.boundingBox();
    const right = await panel.boundingBox();
    if (beside) {
      expect(right.x).toBeGreaterThan(left.x + left.width);
      expect(right.y).toBeCloseTo(left.y, 0);
      expect(left.width / (left.width + right.width)).toBeCloseTo(0.65, 2);
    } else {
      expect(right.y).toBeGreaterThan(left.y + left.height);
      await panel.getByRole("button", { name: "Show assistant" }).press("Enter");
      await expect(panel.getByRole("button", { name: "Analyze Article", exact: true })).toBeVisible();
      await panel.getByRole("button", { name: "Hide assistant" }).click();
      await expect(panel.getByRole("button", { name: "Analyze Article", exact: true })).toBeHidden();
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await expect(page.locator("[data-public-header]")).toHaveCount(0);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await panel.getByRole("button", { name: "Analyze Article", exact: true }).click();
  await expect(panel.getByRole("alert")).toContainText("too long");
  await expect(preview.getByRole("button", { name: "Approve" })).toBeEnabled();
  await panel.getByRole("button", { name: "Retry" }).click();
  await expect(panel.getByLabel("78 out of 100")).toBeVisible();
  await expect(panel.getByText(/does not measure factual accuracy or credibility/i)).toBeVisible();
  await expect(panel.locator("time")).toBeVisible();
  for (const section of ["Detailed Assessment Scores", "Grammar and Readability", "Bias and Neutrality", "Claims Requiring Verification", "Headline Analysis", "Editorial Recommendation"]) {
    await panel.getByRole("heading", { name: section, exact: true }).click();
  }
  await expect(panel.getByRole("progressbar")).toHaveCount(4);
  await expect(panel.getByText("High priority")).toBeVisible();
  await expect(panel.getByText(literal, { exact: true })).toBeVisible();
  await expect(panel.locator("img")).toHaveCount(0);
  await panel.getByRole("button", { name: "Copy Editorial Feedback" }).click();
  await expect(panel.getByText("Draft feedback copied for your review.")).toBeVisible();
  expect(await page.evaluate(() => window.copiedEditorialFeedback)).toContain("Confirm the time period");
  await expect(preview.getByRole("textbox", { name: "Editorial feedback" })).toHaveValue("");
  await captureWorkspace(panel, "admin-newsense");
  const after = await page.request.get(`/api/articles/${first.id}`, { headers: admin });
  expect((await after.json()).article).toMatchObject({ title: first.title, content: first.content, status: "pending_review", updatedAt: first.updatedAt });

  await preview.getByRole("button", { name: "Approve", exact: true }).click();
  await expect(panel.getByText(/this analysis was generated for a previous article version/i)).toBeVisible();
  await expect(panel.getByRole("button", { name: "Copy Editorial Feedback" })).toBeDisabled();
  await expect(preview.getByRole("button", { name: "Publish" })).toBeVisible();
  await panel.getByRole("button", { name: "Clear Analysis" }).click();
  await expect(panel.getByRole("region", { name: "Editorial analysis results" })
    .getByText("Only articles pending review can be analyzed.", { exact: true })).toBeVisible();

  await preview.getByRole("button", { name: "Back to articles" }).click();
  await page.getByRole("button", { name: `Review ${second.title}`, exact: true }).click();
  await expect(panel.getByText(/editorial analysis will appear/i)).toBeVisible();
  await expect(panel.getByLabel("78 out of 100")).toHaveCount(0);
  const started = new Promise(resolve => { hold = resolve; });
  await panel.getByRole("button", { name: "Analyze Article", exact: true }).click();
  await started;
  await expect(panel.getByText(/NewsSense AI is analyzing/)).toBeVisible();
  await expect(panel.getByRole("button", { name: "Analyze Article", exact: true })).toBeDisabled();
  await preview.getByRole("button", { name: "Back to articles" }).click();
  hold = null;
  release();
  await page.getByRole("button", { name: `Review ${second.title}`, exact: true }).click();
  await expect(panel.getByText(/editorial analysis will appear/i)).toBeVisible();
  expect(calls).toBe(3);
  // Leave the shared isolated store without extra pending submissions.
  const rejected = await page.request.post(`/api/articles/${second.id}/reject`, { headers: admin, data: {
    expectedUpdatedAt: second.updatedAt, feedback: "Isolated test article cleanup.",
  } });
  expect(rejected.status()).toBe(200);
});

test("compiled admin NewsSense route protects stored articles and provider outages leave them unchanged", async ({ request }) => {
  const writer = await signIn(request, "other-writer@example.test");
  const admin = await signIn(request, "admin@example.test");
  const draft = await createArticle(request, writer, "Admin route verification fixture", false);
  const analyze = (headers, data = { articleId: draft.id }) => request.post("/api/admin/newsense/analyze", { headers, data });
  expect((await analyze({})).status()).toBe(401);
  expect((await analyze(writer)).status()).toBe(403);
  expect((await analyze(admin, { articleId: "invalid" })).status()).toBe(400);
  expect((await analyze(admin, { articleId: "f".repeat(24) })).status()).toBe(404);
  expect((await analyze(admin)).status()).toBe(409);
  const response = await request.post(`/api/articles/${draft.id}/submit`, { headers: writer });
  expect(response.status()).toBe(200);
  const { article } = await response.json();
  expect((await analyze(admin, { articleId: draft.id, expectedUpdatedAt: draft.updatedAt })).status()).toBe(409);
  const unavailable = await analyze(admin, { articleId: draft.id, expectedUpdatedAt: article.updatedAt });
  expect(unavailable.status()).toBe(503);
  expect(await unavailable.json()).toEqual({ message: "NewsSense is temporarily unavailable. You can continue reviewing the article manually." });
  const unchanged = await request.get(`/api/articles/${draft.id}`, { headers: admin });
  expect((await unchanged.json()).article).toMatchObject({ status: article.status, title: article.title, content: article.content, updatedAt: article.updatedAt });
  expect((await request.post(`/api/articles/${draft.id}/reject`, { headers: admin, data: {
    expectedUpdatedAt: article.updatedAt, feedback: "Isolated test article cleanup.",
  } })).status()).toBe(200);
});
