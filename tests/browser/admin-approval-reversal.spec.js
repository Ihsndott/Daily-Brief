import { test, expect } from "@playwright/test";
import { reviewBody, reviewSummary, sampleAssessment } from "../fixtures/editorial-assessment.js";

const password = "Browser-test-password-123";
const title = "Approval reversal browser fixture";
const feedback = "Keep the original editorial feedback.";
const success = "Article approval revoked successfully. The article has been returned to Pending Review.";

async function login(request, email) {
  const response = await request.post("/api/auth/login", { data: { email, password } });
  expect(response.status()).toBe(200);
  return { Authorization: `Bearer ${(await response.json()).token}` };
}

test("admin can cancel or reverse approval and rerun both NewsSense tools", async ({ page }) => {
  test.setTimeout(90_000);
  await page.route("https://fonts.googleapis.com/**", route => route.abort());
  await page.route("https://fonts.gstatic.com/**", route => route.abort());
  const writer = await login(page.request, "other-writer@example.test");
  const admin = await login(page.request, "admin@example.test");
  const draft = await page.request.post("/api/articles", { headers: writer, data: {
    title, summary: reviewSummary, content: `<p>${reviewBody}</p>`, category: "Politics",
  } });
  expect(draft.status()).toBe(201);
  const { article: { id } } = await draft.json();
  const submitted = await page.request.post(`/api/articles/${id}/submit`, { headers: writer });
  expect(submitted.status()).toBe(200);
  const { article: pending } = await submitted.json();
  const approved = await page.request.post(`/api/articles/${id}/approve`, { headers: admin, data: {
    feedback, expectedUpdatedAt: pending.updatedAt,
  } });
  expect(approved.status()).toBe(200);
  const { article: initial } = await approved.json();
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/login");
  await page.evaluate(token => sessionStorage.setItem("adminToken", token), admin.Authorization.slice(7));
  await page.goto("/admin/dashboard");
  const metrics = page.getByRole("region", { name: "Article statistics" });
  const metric = label => metrics.getByRole("heading", { name: label, exact: true }).locator("..").locator("p");
  await expect(metric("Approved Articles")).toHaveText(/^\d+$/);
  const approvedCount = Number(await metric("Approved Articles").textContent());
  const pendingCount = Number(await metric("Pending Review").textContent());
  await page.getByRole("button", { name: `View ${title}`, exact: true }).click();
  const review = page.getByRole("region", { name: "Article review" });
  const panel = page.getByRole("complementary", { name: "NewsSense AI" });
  const openDialog = () => review.getByRole("button", { name: "Revoke Approval", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Revoke Article Approval?" });
  let writes = 0;
  page.on("request", request => { if (request.url().endsWith("/revoke-approval")) writes++; });
  await expect(review.getByRole("button", { name: "Publish", exact: true })).toBeVisible();
  await openDialog();
  await expect(dialog).toContainText("Are you sure you want to revoke approval for this article? The article will return to Pending Review for further editorial assessment.");
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  expect(writes).toBe(0);
  await openDialog();
  const reversed = page.waitForResponse(response => response.url().endsWith("/revoke-approval"));
  await dialog.getByRole("button", { name: "Revoke Approval" }).click();
  const response = await reversed;
  expect(response.status()).toBe(200);
  expect(response.request().postDataJSON()).toEqual({ expectedUpdatedAt: initial.updatedAt });
  await expect(page.getByText(success, { exact: true })).toBeVisible();
  await expect(review.getByText(feedback, { exact: true })).toBeVisible();
  await expect(review.getByRole("button", { name: "Publish", exact: true })).toHaveCount(0);
  await expect(panel).toBeVisible();
  await review.getByRole("button", { name: "Back to articles" }).click();
  await expect(metric("Approved Articles")).toHaveText(String(approvedCount - 1));
  await expect(metric("Pending Review")).toHaveText(String(pendingCount + 1));
  await page.getByRole("button", { name: `Review ${title}`, exact: true }).click();
  await page.setViewportSize({ width: 1440, height: 900 });

  await page.route("**/api/admin/newsense/analyze", route => {
    const { expectedUpdatedAt } = route.request().postDataJSON();
    return route.fulfill({ json: { articleId: id, updatedAt: expectedUpdatedAt, completedAt: new Date().toISOString(),
      analysis: { ...sampleAssessment, overallScore: 78 } } });
  });
  await page.route("**/api/admin/newsense/duplicates", route => {
    const { expectedUpdatedAt } = route.request().postDataJSON();
    return route.fulfill({ json: { articleId: id, updatedAt: expectedUpdatedAt, completedAt: new Date().toISOString(),
      classification: "none", matches: [], semantic: { status: "no_candidates", checked: 0 },
      scope: { checked: 0, skipped: 0, matched: 0, limitedCategories: [], perCategoryLimit: 12 } } });
  });
  await panel.getByRole("button", { name: "Analyze Article", exact: true }).click();
  await expect(panel.getByLabel("78 out of 100")).toBeVisible();
  await panel.getByRole("button", { name: "Check for Duplicates" }).click();
  await expect(panel.getByText("No Significant Matches Found")).toBeVisible();
  await review.getByRole("button", { name: "Approve", exact: true }).click();
  await openDialog();
  await dialog.getByRole("button", { name: "Revoke Approval" }).click();
  await expect(review.getByRole("button", { name: "Request Changes" })).toBeEnabled();
  await expect(review.getByRole("button", { name: "Reject" })).toBeEnabled();
  await expect(review.getByRole("button", { name: "Approve", exact: true })).toBeEnabled();
  await expect(panel.getByText(/this analysis was generated for a previous article version/i)).toBeVisible();
  await expect(panel.getByText(/duplicate results are outdated/i)).toBeVisible();
  await panel.getByRole("button", { name: "Reanalyze Article" }).click();
  await panel.getByRole("button", { name: "Recheck Duplicates", exact: true }).click();
  await expect(panel.getByLabel("78 out of 100")).toBeVisible();
  await expect(panel.getByText("No Significant Matches Found")).toBeVisible();
  await expect(panel.getByText(/is outdated|results are outdated/i)).toHaveCount(0);
  await review.getByRole("textbox", { name: "Editorial feedback" }).fill("Isolated test fixture cleanup.");
  await review.getByRole("button", { name: "Reject" }).click();
  await expect(page.getByText("Article rejected.", { exact: true })).toBeVisible();
});
