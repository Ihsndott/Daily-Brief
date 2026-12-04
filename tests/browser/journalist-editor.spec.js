import { test, expect } from "@playwright/test";

const body = "A detailed test article with sufficient context for the journalist editing workflow.";
const password = "Browser-test-password-123";

test("journalist edits, recovers a draft save, submits, and manages owned articles", async ({ page, request }) => {
  test.setTimeout(90000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("/login");
  await page.locator("#email").fill("writer@example.test");
  await page.locator('input[type="password"]').fill(password);
  await page.locator('main form button[type="submit"]').click();
  await expect(page).toHaveURL(/\/journalist\/dashboard$/);

  const stats = page.getByRole("region", { name: "Article statistics" });
  await expect(stats.getByRole("heading")).toHaveCount(7);
  await expect(stats.getByRole("heading", { name: "Changes Requested" }).locator("..")).toContainText("1");
  await expect(page.getByText("Add a quote from the curator.")).toBeVisible();
  await page.getByRole("button", { name: "Returned for Revision", exact: true }).click();
  await page.getByRole("button", { name: "Edit Returned culture feature" }).click();
  await expect(page.getByText("Add a quote from the curator.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Save Changes" })).toBeVisible();

  await page.getByRole("button", { name: "Create Article", exact: true }).click();
  const editorPanel = page.getByRole("region", { name: "Article editor" });
  await page.getByRole("textbox", { name: "Article title" }).fill("Editor browser workflow");
  await page.getByRole("textbox", { name: "Short summary" }).fill("A summary for the isolated browser editor test.");
  await page.getByRole("combobox", { name: "Category" }).selectOption("World");
  const image = page.getByRole("textbox", { name: "Featured image URL" });
  await image.fill("javascript:alert(1)");
  await page.getByRole("button", { name: "Preview image" }).click();
  await expect(editorPanel.getByRole("alert")).toContainText("HTTP(S) image URL");
  await image.fill("/images/world.jpg");
  await page.getByRole("textbox", { name: "Image attribution" }).fill("Daily Brief archive");
  await page.getByRole("button", { name: "Preview image" }).click();
  await expect.poll(() => page.getByRole("img", { name: "Featured image preview" }).evaluate(element => element.naturalWidth)).toBeGreaterThan(0);

  const editor = page.getByRole("textbox", { name: "Article content" });
  await editor.fill(body);
  await page.getByRole("button", { name: "Heading 2" }).click();
  await expect(editor.locator("h2")).toHaveText(body);
  await expect(page.getByText(`${body.split(" ").length} words`)).toBeVisible();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(editor.locator("h2")).toHaveCount(0);
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await expect(editor.locator("h2")).toHaveText(body);
  await editor.press("Control+a");
  await page.getByRole("button", { name: "Bold", exact: true }).click();
  await expect(editor.locator("strong")).toHaveText(body);
  await page.getByRole("button", { name: "Italic", exact: true }).click();
  await expect(editor.locator("em")).toHaveText(body);
  page.once("dialog", dialog => dialog.accept("https://example.test/source"));
  await page.getByRole("button", { name: "Link", exact: true }).click();
  await expect(editor.locator("a")).toHaveAttribute("href", "https://example.test/source");
  await editor.press("End");
  await editor.press("Enter");
  await page.keyboard.type("Sources and context");
  await page.getByRole("button", { name: "Bullet list", exact: true }).click();
  await expect(editor.locator("ul li")).toHaveText("Sources and context");
  await page.getByRole("button", { name: "Numbered list", exact: true }).click();
  await expect(editor.locator("ol li")).toHaveText("Sources and context");

  let articleId;
  await page.route("**/api/articles", async route => {
    const response = await route.fetch();
    expect(response.status()).toBe(201);
    articleId = (await response.json()).article.id;
    await route.abort();
  }, { times: 1 });
  await page.getByRole("button", { name: "Save Draft" }).click();
  await expect(editorPanel.getByRole("alert")).toContainText("could not be reached");
  await page.getByRole("button", { name: "Save Draft" }).click();
  await expect(page.getByText("Draft saved.", { exact: true })).toBeVisible();

  const token = await page.evaluate(() => sessionStorage.getItem("journalistToken"));
  const headers = { Authorization: `Bearer ${token}` };
  const matching = await request.get("/api/articles?q=Editor%20browser%20workflow", { headers });
  const { articles } = await matching.json();
  expect(articles.map(article => article.id)).toEqual([articleId]);
  expect((await request.get(`/api/articles/${articleId}`)).status()).toBe(404);
  const other = await request.post("/api/auth/login", { data: { email: "other-writer@example.test", password } });
  const otherHeaders = { Authorization: `Bearer ${(await other.json()).token}` };
  expect((await request.patch(`/api/articles/${articleId}`, { headers: otherHeaders, data: { title: "Unauthorized edit" } })).status()).toBe(404);
  expect((await request.delete(`/api/articles/${articleId}`, { headers: otherHeaders })).status()).toBe(404);

  await page.getByRole("button", { name: "Back to articles" }).click();
  await expect(page.getByText("Another writer’s private draft")).toHaveCount(0);
  await page.getByRole("button", { name: "Edit Editor browser workflow", exact: true }).click();
  await expect(editor.locator("h2")).toHaveText(body);
  await page.getByRole("textbox", { name: "Article title" }).fill("Editor submitted workflow");
  page.once("dialog", dialog => dialog.accept());
  await page.getByRole("button", { name: "Submit for Review" }).click();
  await expect(page.getByText("Article submitted for review.", { exact: true })).toBeVisible();
  await expect(page.getByText("This article is read-only.")).toBeVisible();
  await expect(editor).toHaveAttribute("contenteditable", "false");
  await expect(page.getByRole("button", { name: "Submit for Review" })).toHaveCount(0);
  const submitted = await request.get(`/api/articles/${articleId}`, { headers });
  expect((await submitted.json()).article).toMatchObject({ title: "Editor submitted workflow", status: "pending_review" });
  await page.getByRole("button", { name: "Submitted for Review", exact: true }).click();
  await expect(page.getByRole("button", { name: "View Editor submitted workflow" })).toBeVisible();

  for (let index = 1; index <= 11; index++) {
    const result = await request.post("/api/articles", { headers, data: {
      title: `Pagination sample ${index}`, summary: "Sample content for pagination and filters.", content: body, category: "Sports",
    } });
    expect(result.status()).toBe(201);
  }
  await page.getByRole("button", { name: "My Articles", exact: true }).click();
  await page.getByRole("searchbox", { name: "Search articles" }).fill("Pagination sample");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page.getByRole("combobox", { name: "Category" }).selectOption("Sports");
  await page.getByRole("combobox", { name: "Status" }).selectOption("draft");
  await expect(page.getByText("Page 1 of 2 · 11 articles")).toBeVisible();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByText("Page 2 of 2 · 11 articles")).toBeVisible();
  await expect(page.locator("tbody tr")).toHaveCount(1);
  page.once("dialog", dialog => dialog.dismiss());
  await page.getByRole("button", { name: /Delete Pagination sample/ }).click();
  await expect(page.locator("tbody tr")).toHaveCount(1);
  page.once("dialog", dialog => dialog.accept());
  await page.getByRole("button", { name: /Delete Pagination sample/ }).click();
  await expect(page.getByText("Article deleted.", { exact: true })).toBeVisible();
  await expect(page.getByText("Page 1 of 1 · 10 articles")).toBeVisible();

  await page.evaluate(() => sessionStorage.setItem("journalistToken", "expired-test-token"));
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  expect(errors).toEqual([]);
});
