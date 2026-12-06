import { test, expect } from "@playwright/test";

const password = "Browser-test-password-123";
const body = "Harbour engineers presented the committee with a detailed plan for the new ferry route on Tuesday.";
const matchedTitle = "Harbour engineers present ferry plan";
const reviewTitle = "Committee receives new ferry plan";

async function login(request, email) {
  const response = await request.post("/api/auth/login", { data: { email, password } });
  expect(response.status()).toBe(200);
  return { Authorization: `Bearer ${(await response.json()).token}` };
}
async function submit(request, writer, title, content = body, category = "World") {
  const response = await request.post("/api/articles", { headers: writer, data: { title, content: `<p>${content}</p>`,
    category, summary: "Isolated test story about a public infrastructure proposal." } });
  expect(response.status()).toBe(201);
  const { article } = await response.json();
  const submitted = await request.post(`/api/articles/${article.id}/submit`, { headers: writer });
  expect(submitted.status()).toBe(200);
  return (await submitted.json()).article;
}
async function publish(request, admin, article) {
  const approved = await request.post(`/api/articles/${article.id}/approve`, { headers: admin, data: { expectedUpdatedAt: article.updatedAt } });
  expect(approved.status()).toBe(200);
  const { article: next } = await approved.json();
  const published = await request.post(`/api/articles/${article.id}/publish`, { headers: admin, data: { expectedUpdatedAt: next.updatedAt } });
  expect(published.status()).toBe(200);
  return (await published.json()).article;
}

test("duplicate results are advisory, safe to render, responsive, and scoped to the active submission", async ({ page }) => {
  test.setTimeout(90_000);
  await page.route("https://fonts.googleapis.com/**", route => route.abort());
  await page.route("https://fonts.gstatic.com/**", route => route.abort());
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { value: { writeText: async text => { window.copiedDuplicateDraft = text; } } });
  });
  const writer = await login(page.request, "other-writer@example.test");
  const admin = await login(page.request, "admin@example.test");
  const matched = await publish(page.request, admin, await submit(page.request, writer, matchedTitle, body, "Technology"));
  const article = await submit(page.request, writer, reviewTitle);
  const other = await submit(page.request, writer, "Second pending article for duplicate review");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/login");
  await page.evaluate(token => sessionStorage.setItem("adminToken", token), admin.Authorization.slice(7));
  await page.goto("/admin/dashboard");
  await page.getByRole("button", { name: `Review ${article.title}`, exact: true }).click();
  const panel = page.getByRole("complementary", { name: "NewsSense AI" });
  const duplicates = panel.getByRole("region", { name: "Duplicate Article Detection" });
  await expect(duplicates.getByText("AI similarity assessments are advisory.", { exact: false })).toBeVisible();
  const preview = page.getByRole("region", { name: "Article review" });
  await expect(duplicates.getByText(/results will appear/)).toBeVisible();
  await expect(panel.getByRole("button", { name: "Analyze Article", exact: true })).toBeVisible();

  let calls = 0;
  const literal = "<img src=x onerror=alert(1)> Untrusted model explanation";
  await page.route("**/api/admin/newsense/duplicates", async route => {
    calls++;
    expect(route.request().postDataJSON()).toEqual({ articleId: article.id, expectedUpdatedAt: article.updatedAt });
    if (calls === 1) {
      await route.fulfill({ status: 503, json: { message: "Duplicate check temporarily unavailable." } });
      return;
    }
    if (calls === 2) { await route.continue(); return; }
    await route.fulfill({ json: {
      articleId: article.id, updatedAt: article.updatedAt, completedAt: new Date().toISOString(),
      classification: "moderate", scope: { checked: 12, matched: 1, skipped: 0, perCategoryLimit: 12, limitedCategories: ["Technology"] },
      semantic: { status: "completed", checked: 1 }, matches: [{
        slug: matched.slug, title: matched.title, category: matched.category, publishedAt: matched.publishedAt,
        headlineScore: 75, contentScore: 62, semantic: { assessment: "Same event, distinct reporting", similarities: literal, differences: "The other article reports a different angle." },
      }],
    } });
  });
  expect(calls).toBe(0);
  await duplicates.getByRole("button", { name: "Check for Duplicates" }).click();
  await expect(duplicates.getByRole("alert")).toContainText("temporarily unavailable");
  await duplicates.getByRole("button", { name: "Retry" }).click();
  await expect(duplicates.getByRole("heading", { name: "Exact Duplicate Detected" })).toBeVisible();
  await expect(duplicates.getByText(/skipped because an exact match/)).toBeVisible();
  const link = duplicates.getByRole("link", { name: "View Matching Article" });
  await expect(link).toHaveAttribute("href", `/news/${matched.slug}`);
  const popup = page.waitForEvent("popup");
  await link.click();
  const matchingPage = await popup;
  await expect(matchingPage.getByRole("heading", { name: matched.title, exact: true })).toBeVisible();
  await matchingPage.close();
  await duplicates.getByRole("button", { name: "Recheck Duplicates" }).click();
  await expect(duplicates.getByText(literal, { exact: false })).toBeVisible();
  await expect(duplicates.locator("img")).toHaveCount(0);
  await expect(duplicates.getByText(/Older articles were excluded in Technology/)).toBeVisible();
  await expect(duplicates.getByRole("progressbar")).toHaveCount(2);
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    if (width !== 1440) await panel.getByRole("button", { name: "Show assistant" }).click();
    await expect(duplicates.getByRole("link", { name: "View Matching Article" })).toBeVisible();
    const articleBox = await preview.boundingBox();
    const panelBox = await panel.boundingBox();
    if (width === 1440) expect(panelBox.x).toBeGreaterThan(articleBox.x + articleBox.width);
    else expect(panelBox.y).toBeGreaterThan(articleBox.y + articleBox.height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if (width !== 1440) await panel.getByRole("button", { name: "Hide assistant" }).click();
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await duplicates.getByRole("button", { name: "Copy Duplicate Feedback" }).click();
  await expect(duplicates.getByText("Draft duplicate feedback copied.")).toBeVisible();
  expect(await page.evaluate(() => window.copiedDuplicateDraft)).toContain("Compare the published reporting");
  await expect(preview.getByRole("textbox", { name: "Editorial feedback" })).toHaveValue("");
  const unchanged = await page.request.get(`/api/articles/${article.id}`, { headers: admin });
  expect((await unchanged.json()).article).toMatchObject({ status: "pending_review", updatedAt: article.updatedAt, content: article.content });
  await preview.getByRole("button", { name: "Approve", exact: true }).click();
  await expect(duplicates.getByText(/duplicate results are outdated/)).toBeVisible();
  await expect(duplicates.getByRole("button", { name: "Copy Duplicate Feedback" })).toBeDisabled();
  await duplicates.getByRole("button", { name: "Clear Results" }).click();
  await expect(duplicates.getByText(/only articles pending review/i)).toBeVisible();
  await preview.getByRole("button", { name: "Back to articles" }).click();
  await page.getByRole("button", { name: `Review ${other.title}`, exact: true }).click();
  await expect(duplicates.getByText(/results will appear/)).toBeVisible();
  expect(calls).toBe(3);
});

test("compiled duplicate route bounds cross-category retrieval and falls back when Gemini is unavailable", async ({ request }) => {
  test.setTimeout(60_000);
  const writer = await login(request, "other-writer@example.test");
  const admin = await login(request, "admin@example.test");
  const title = "Hospital board presents the new ward plans";
  const proposed = await submit(request, writer, title, "Hospital board members published a new ward proposal after a detailed annual finance meeting.", "Culture");
  for (let index = 0; index < 13; index++) {
    await publish(request, admin, await submit(request, writer, `${title} ${index}`,
      "The hospital board presented public updates about staffing, wards and the annual budget after consultations.", "Business"));
  }
  const probe = (headers, data = { articleId: proposed.id }) => request.post("/api/admin/newsense/duplicates", { headers, data });
  expect((await probe({})).status()).toBe(401);
  expect((await probe(writer)).status()).toBe(403);
  expect((await probe(admin, { articleId: "bad" })).status()).toBe(400);
  const response = await probe(admin, { articleId: proposed.id, expectedUpdatedAt: proposed.updatedAt });
  expect(response.status()).toBe(200);
  const result = await response.json();
  expect(result.scope.limitedCategories).toContain("Business");
  expect(result.scope.perCategoryLimit).toBe(12);
  expect(result.matches).toHaveLength(3);
  expect(result.matches.every(match => match.category === "Business")).toBe(true);
  expect(result.semantic).toEqual({ status: "unavailable", checked: 0 });
  expect(result.matches.every(match => match.contentScore < 100)).toBe(true);
});
