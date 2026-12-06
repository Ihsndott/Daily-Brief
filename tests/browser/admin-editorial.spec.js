import { test, expect } from "@playwright/test";
import { fictionalReports, fictionalWriting } from "../fixtures/newsense-evaluation.js";

const password = "Browser-test-password-123";
const title = fictionalWriting.headlines[0];
const articleText = fictionalReports.weak.body;
const feedback = "Add a direct quotation from the named source.";

async function login(page, email, destination) {
  const response = await page.request.post("/api/auth/login", { data: { email, password } });
  expect(response.status()).toBe(200);
  const { token, user } = await response.json();
  await page.goto("/login");
  await page.evaluate(({ token, role }) => sessionStorage.setItem(role === "Admin" ? "adminToken" : "journalistToken", token), { token, role: user.role });
  await page.goto(destination);
  await expect(page).toHaveURL(new RegExp(`${destination}$`));
}

test("the NewsSense-assisted editorial workflow returns, reopens, reverses, and publishes a journalist article", async ({ browser, request }) => {
  test.setTimeout(150000);
  const writer = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const admin = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const writing = writer.getByRole("complementary", { name: "NewsSense AI" });
  const assessment = admin.getByRole("region", { name: "Editorial analysis results" });
  const duplicates = admin.getByRole("region", { name: "Duplicate Article Detection" });
  const errors = [];
  for (const page of [writer, admin]) {
    page.on("pageerror", error => errors.push(error.message));
    await page.route("https://fonts.googleapis.com/**", route => route.abort());
    await page.route("https://fonts.gstatic.com/**", route => route.abort());
  }
  try {
    await login(writer, "writer@example.test", "/journalist/dashboard");
    await writer.getByRole("button", { name: "Create New Article" }).click();
    await writer.getByRole("textbox", { name: "Article title" }).fill(fictionalReports.weak.title);
    await writer.getByRole("textbox", { name: "Short summary" }).fill(fictionalReports.weak.summary);
    await writer.getByRole("combobox", { name: "Category" }).selectOption("World");
    await writer.getByRole("textbox", { name: "Featured image URL" }).fill("/images/world.jpg");
    await writer.getByRole("textbox", { name: "Image attribution" }).fill("Daily Brief archive");
    await writer.getByRole("textbox", { name: "Article content" }).fill(articleText);
    await writer.getByRole("button", { name: "Heading 2" }).click();
    await writing.getByRole("button", { name: "Suggest Headlines" }).click();
    writer.once("dialog", dialog => dialog.accept());
    await writing.getByRole("button", { name: "Use Headline" }).first().click();
    await expect(writer.getByRole("textbox", { name: "Article title" })).toHaveValue(title);
    await writer.getByRole("button", { name: "Save Draft" }).click();
    await expect(writer.getByText("Draft saved.", { exact: true })).toBeVisible();
    const draftAnalysis = writer.waitForResponse(response => response.url().endsWith("/api/journalist/newsense/analyze"));
    await writing.getByRole("button", { name: "Suggest Category" }).click();
    const draftResponse = await draftAnalysis;
    expect(draftResponse.status()).toBe(200);
    expect(draftResponse.request().postDataJSON().articleId).toMatch(/^[a-f\d]{24}$/);
    await expect(writing.getByRole("button", { name: "Use Category" })).toBeVisible();
    writer.once("dialog", dialog => dialog.accept());
    await writer.getByRole("button", { name: "Submit for Review" }).click();
    await expect(writer.getByText("Article submitted for review.", { exact: true })).toBeVisible();

    await login(admin, "admin@example.test", "/admin/dashboard");
    const metrics = admin.getByRole("region", { name: "Article statistics" });
    await expect(metrics.getByRole("heading")).toHaveCount(7);
    await expect(metrics.getByRole("heading", { name: "Pending Review" }).locator("..")).toContainText("1");
    const detailResponse = admin.waitForResponse(response => /\/api\/articles\/[a-f\d]{24}$/.test(response.url()));
    await admin.getByRole("button", { name: `Review ${title}`, exact: true }).click();
    const { article: pendingArticle } = await (await detailResponse).json();
    expect(pendingArticle.status).toBe("pending_review");
    expect((await request.get(`/news/${pendingArticle.slug}`)).status()).toBe(404);
    const review = admin.getByRole("region", { name: "Article review" });
    await expect(review.getByRole("heading", { name: title })).toBeVisible();
    await expect(review.getByRole("heading", { name: articleText, level: 2 })).toBeVisible();
    await expect(review.getByText("writer@example.test")).toBeVisible();
    await expect(review.getByText("Daily Brief archive")).toBeVisible();
    await expect.poll(() => review.getByRole("img", { name: "Article featured image" }).evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
    await admin.getByRole("button", { name: "Analyze Article", exact: true }).click();
    await expect(assessment.getByText("Saved Analysis Current.", { exact: true })).toBeVisible();
    await duplicates.getByRole("button", { name: "Check for Duplicates" }).click();
    await expect(duplicates.getByText("Saved Analysis Current.", { exact: true })).toBeVisible();
    await review.getByRole("button", { name: "Request Changes" }).click();
    await expect(review.getByRole("alert")).toContainText("at least 10 characters");
    await review.getByRole("textbox", { name: "Editorial feedback" }).fill(feedback);
    const returnResponse = admin.waitForResponse(response => response.url().endsWith(`/api/articles/${pendingArticle.id}/request-changes`));
    await review.getByRole("button", { name: "Request Changes" }).click();
    const returned = await returnResponse;
    expect(returned.request().postDataJSON()).toEqual({ expectedUpdatedAt: pendingArticle.updatedAt, feedback });
    expect(returned.status()).toBe(200);
    expect((await returned.json()).article).toMatchObject({ id: pendingArticle.id, status: "changes_requested", adminFeedback: feedback });
    await expect(admin.getByText("Changes requested.", { exact: true })).toBeVisible();

    await writer.getByRole("button", { name: "Dashboard", exact: true }).click();
    await expect(writer.getByText(feedback, { exact: true })).toBeVisible();
    await writer.getByRole("button", { name: "Returned for Revision", exact: true }).click();
    await writer.getByRole("button", { name: `Edit ${title}`, exact: true }).click();
    await expect(writer.getByText(feedback, { exact: true })).toBeVisible();
    await writer.getByRole("textbox", { name: "Article content" }).fill(`${articleText} The named source added a statement for this verification.`);
    await writing.getByRole("button", { name: "Generate Summary" }).click();
    writer.once("dialog", dialog => dialog.accept());
    await writing.getByRole("button", { name: "Use Summary" }).click();
    await expect(writer.getByRole("textbox", { name: "Short summary" })).toHaveValue(fictionalWriting.summary);
    writer.once("dialog", dialog => dialog.accept());
    await writer.getByRole("button", { name: "Submit for Review" }).click();
    await expect(writer.getByText("Article submitted for review.", { exact: true })).toBeVisible();

    await admin.getByRole("button", { name: "News Submissions", exact: true }).click();
    await admin.getByRole("searchbox", { name: "Search by title" }).fill(title);
    await admin.getByRole("button", { name: "Search", exact: true }).click();
    await admin.getByRole("combobox", { name: "Journalist" }).selectOption({ label: "Test Writer" });
    await admin.getByRole("combobox", { name: "Category" }).selectOption("World");
    await admin.getByRole("combobox", { name: "Status" }).selectOption("pending_review");
    await expect(admin.locator("tbody tr")).toHaveCount(1);
    await admin.getByRole("button", { name: `Review ${title}`, exact: true }).click();
    await expect(review.getByText(feedback, { exact: true })).toBeVisible();
    await expect(assessment.getByText("Saved Analysis Outdated.")).toBeVisible();
    await expect(duplicates.getByText("Saved Analysis Outdated.")).toBeVisible();
    await admin.getByRole("button", { name: "Reanalyze Article", exact: true }).click();
    await expect(assessment.getByText("Saved Analysis Current.")).toBeVisible();
    await review.getByRole("button", { name: "Approve", exact: true }).click();
    await expect(admin.getByText("Article approved.", { exact: true })).toBeVisible();
    await review.getByRole("button", { name: "Revoke Approval" }).click();
    await admin.getByRole("dialog", { name: "Revoke Article Approval?" }).getByRole("button", { name: "Revoke Approval" }).click();
    await expect(assessment.getByText("Saved Analysis Outdated.")).toBeVisible();
    await review.getByRole("button", { name: "Approve", exact: true }).click();
    await expect(admin.getByText("Article approved.", { exact: true })).toBeVisible();
    const publicList = async () => request.get(`/api/articles?q=${encodeURIComponent(title)}`).then(response => response.json());
    expect((await publicList()).articles).toHaveLength(0);
    admin.once("dialog", dialog => dialog.dismiss());
    await review.getByRole("button", { name: "Publish", exact: true }).click();
    await expect(review.getByRole("button", { name: "Publish", exact: true })).toBeVisible();
    admin.once("dialog", dialog => dialog.accept());
    await review.getByRole("button", { name: "Publish", exact: true }).click();
    await expect(admin.getByText("Article published.", { exact: true })).toBeVisible();
    const [{ id }] = (await publicList()).articles;
    const published = await request.get(`/api/articles/${id}`).then(response => response.json());
    expect(published.article).toMatchObject({ status: "published" });
    expect(published.article.adminFeedback).toBeUndefined();
    const publicPage = await request.get(`/news/${pendingArticle.slug}`);
    expect(publicPage.status()).toBe(200);
    expect(await publicPage.text()).toContain(title);
    expect(await (await request.get("/world")).text()).toContain(title);
    await admin.getByRole("button", { name: "Published News", exact: true }).click();
    await expect(admin.getByRole("button", { name: `View ${title}`, exact: true })).toBeVisible();
    await writer.getByRole("button", { name: "Published", exact: true }).click();
    await writer.getByRole("button", { name: `View ${title}`, exact: true }).click();
    await expect(writer.getByText("This article is read-only.")).toBeVisible();

    const token = await writer.evaluate(() => sessionStorage.getItem("journalistToken"));
    const headers = { Authorization: `Bearer ${token}` };
    const rejectedTitle = "Editorial rejection verification";
    const rejected = await request.post("/api/articles", { headers, data: {
      title: rejectedTitle, summary: "A separate story for rejection coverage.", content: articleText, category: "Culture",
    } });
    const { article: rejectedArticle } = await rejected.json();
    const { id: rejectedId } = rejectedArticle;
    expect((await request.post(`/api/articles/${rejectedId}/submit`, { headers })).status()).toBe(200);
    await admin.getByRole("button", { name: "News Submissions", exact: true }).click();
    await admin.getByRole("button", { name: `Review ${rejectedTitle}`, exact: true }).click();
    const reason = "There is insufficient evidence for the main claim.";
    await review.getByRole("textbox", { name: "Editorial feedback" }).fill(reason);
    await review.getByRole("button", { name: "Reject", exact: true }).click();
    await expect(admin.getByText("Article rejected.", { exact: true })).toBeVisible();
    expect((await request.get(`/api/articles/${rejectedId}`)).status()).toBe(404);
    expect((await request.get(`/news/${rejectedArticle.slug}`)).status()).toBe(404);
    await writer.getByRole("button", { name: "Dashboard", exact: true }).click();
    await expect(writer.getByText(reason, { exact: true })).toBeVisible();
    await writer.getByRole("button", { name: `View ${rejectedTitle}`, exact: true }).click();
    await expect(writer.getByRole("heading", { name: "Rejection reason" })).toBeVisible();
    await expect(writer.getByText("This article is read-only.")).toBeVisible();

    for (let index = 1; index <= 11; index++) {
      const item = await request.post("/api/articles", { headers, data: {
        title: `Admin pagination fixture ${index}`, summary: "A separate story for pagination coverage.", content: articleText, category: "Sports",
      } });
      expect(item.status()).toBe(201);
    }
    await admin.getByRole("button", { name: "News Submissions", exact: true }).click();
    await admin.getByRole("searchbox", { name: "Search by title" }).fill("Admin pagination fixture");
    await admin.getByRole("button", { name: "Search", exact: true }).click();
    await expect(admin.getByText("Page 1 of 2 · 11 articles")).toBeVisible();
    await admin.getByRole("button", { name: "Next", exact: true }).click();
    await expect(admin.getByText("Page 2 of 2 · 11 articles")).toBeVisible();
    await expect(admin.locator("tbody tr")).toHaveCount(1);
    await admin.setViewportSize({ width: 390, height: 844 });
    expect(await admin.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    await admin.getByRole("button", { name: "Open sidebar", exact: true }).click();
    await admin.getByRole("button", { name: "Published News", exact: true }).click();
    await expect(admin.getByRole("button", { name: `View ${title}`, exact: true })).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    await writer.close();
    await admin.close();
  }
});
