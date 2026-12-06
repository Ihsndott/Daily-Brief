import { captureWorkspace } from "../fixtures/capture-workspace-ui.js";
import { expect, test } from "@playwright/test";

const body = "The council have released the transport report after a public meeting.";
const literal = "<img src=x onerror=alert(1)> Council report released";
const results = {
  "suggest-headlines": { headlines: [literal, "Council publishes transport report", "Transport report follows public meeting"] },
  "check-grammar": { corrections: [
    { original: "council have", replacement: "council has", explanation: "Use singular subject agreement." },
    { original: "the trnasport report", replacement: "the transport report", explanation: "Fix the misspelled noun." },
    { original: "coun", replacement: "count", explanation: "This fixture attempts to replace part of a word." },
  ] },
  "generate-summary": { summary: "The council released a transport report after a public meeting." },
  "suggest-category": { category: "Politics", explanation: "The report concerns local government." },
  "improve-readability": { suggestions: [{ topic: "Clarity", advice: "Identify what the report covers.", example: "Name its main sections if reported." }] },
  "improve-content": { suggestions: [{ topic: "Missing context", advice: "Verify who attended the meeting.", example: "" }] },
};

test("NewsSense previews, applies, dismisses and rejects stale suggestions without saving", async ({ page }) => {
  test.setTimeout(90000);
  await page.goto("/login");
  await page.locator("#email").fill("writer@example.test");
  await page.locator('input[type="password"]').fill("Browser-test-password-123");
  await page.locator('main form button[type="submit"]').click();
  await expect(page).toHaveURL(/\/journalist\/dashboard$/);
  await page.getByRole("button", { name: "Open NewsSense" }).click();
  const panel = page.getByRole("complementary", { name: "NewsSense AI" });
  const editor = page.getByRole("textbox", { name: "Article content" });
  const title = page.getByRole("textbox", { name: "Article title" });
  const summary = page.getByRole("textbox", { name: "Short summary" });
  await title.fill("Original unsaved headline");
  await summary.fill("Original unsaved summary.");

  for (const [width, sideBySide] of [[1920, true], [1440, true], [1280, false], [1024, false], [768, false], [430, false], [390, false], [375, false], [320, false]]) {
    await page.setViewportSize({ width, height: 900 });
    const form = page.getByRole("region", { name: "Article editor" }).locator("form");
    await expect(panel).toBeVisible();
    const formBox = await form.boundingBox();
    const panelBox = await panel.boundingBox();
    if (sideBySide) {
      expect(panelBox.x).toBeGreaterThan(formBox.x + formBox.width);
      expect(Math.abs(panelBox.y - formBox.y)).toBeLessThan(2);
      expect(formBox.width / (formBox.width + panelBox.width)).toBeCloseTo(0.65, 2);
      await expect(panel.getByRole("button", { name: "Show tools" })).toBeHidden();
    } else {
      expect(panelBox.y).toBeGreaterThan(formBox.y + formBox.height);
      await panel.getByRole("button", { name: "Show tools" }).press("Enter");
      await expect(panel.getByRole("button", { name: "Suggest Headlines" })).toBeVisible();
      await panel.getByRole("button", { name: "Hide tools" }).click();
      await expect(panel.getByRole("button", { name: "Suggest Headlines" })).toBeHidden();
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await expect(page.locator("[data-public-header]")).toHaveCount(0);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(panel.getByText("AI-generated suggestions may contain inaccuracies.", { exact: false })).toBeVisible();
  await expect(panel.getByText("AI suggestions will appear here after selecting a writing tool.")).toBeVisible();
  await panel.getByRole("button", { name: "Suggest Headlines" }).click();
  await expect(panel.getByRole("alert")).toContainText("at least 50 characters");

  let calls = 0;
  let writes = 0;
  let fail = false;
  let abstain = false;
  let release;
  let requestStarted;
  await page.route(/\/api\/articles(?:[/?]|$)/, async route => {
    if (["POST", "PATCH", "DELETE"].includes(route.request().method())) writes++;
    await route.continue();
  });
  await page.route("**/api/journalist/newsense/analyze", async route => {
    calls++;
    const data = route.request().postDataJSON();
    expect(Object.keys(data).sort()).toEqual(["action", "text"]);
    expect(route.request().headers().authorization).toMatch(/^Bearer /);
    if (requestStarted) {
      const wait = new Promise(resolve => { release = resolve; });
      requestStarted();
      await wait;
    }
    if (fail) {
      fail = false;
      await route.fulfill({ status: 504, json: { message: "NewsSense took too long to respond. Try again." } });
    } else await route.fulfill({ json: { action: data.action, result: abstain ? { headlines: [] } : results[data.action] } });
  });

  await editor.fill(body.replace("the transport report", "the trnasport report"));
  await editor.press("Control+a");
  await page.getByRole("button", { name: "Bold", exact: true }).click();
  await panel.getByRole("button", { name: "Check Grammar & Spelling" }).click();
  const partialCorrection = panel.getByRole("article").filter({ hasText: "This fixture attempts to replace part of a word." });
  await expect(partialCorrection.getByRole("button", { name: "Apply Correction" })).toBeDisabled();
  await partialCorrection.getByRole("button", { name: "Dismiss" }).click();
  await panel.getByRole("button", { name: "Apply Correction" }).first().click();
  await expect(editor.locator("strong")).toHaveText(/council has/);
  await panel.getByRole("button", { name: "Apply Correction" }).click();
  await expect(editor.locator("strong")).toHaveText(body.replace("council have", "council has"));

  await page.setViewportSize({ width: 320, height: 568 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await panel.getByRole("button", { name: "Show tools" }).press("Enter");
  const headlineTool = panel.getByRole("button", { name: "Suggest Headlines" });
  await headlineTool.press("Enter");
  await expect(panel.getByRole("button", { name: "View AI Results" })).toBeVisible();
  await expect(headlineTool).toBeFocused();
  await panel.getByRole("button", { name: "View AI Results" }).press("Enter");
  const heading = panel.getByRole("heading", { name: "AI results", exact: true });
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport();
  await panel.getByRole("button", { name: "Return to Article Editor" }).press("Enter");
  await expect(editor).toBeFocused();
  await expect(editor).toBeInViewport();

  await expect(panel.getByText(literal, { exact: true })).toBeVisible();
  await expect(panel.locator("img")).toHaveCount(0);
  await panel.getByRole("button", { name: "Dismiss", exact: true }).first().click();
  await expect(panel.getByText(literal, { exact: true })).toHaveCount(0);
  page.once("dialog", dialog => dialog.dismiss());
  await panel.getByRole("button", { name: "Use Headline" }).first().click();
  await expect(title).toHaveValue("Original unsaved headline");
  page.once("dialog", dialog => dialog.accept());
  await panel.getByRole("button", { name: "Use Headline" }).first().click();
  await expect(title).toHaveValue("Council publishes transport report");
  await captureWorkspace(panel, "journalist-newsense");

  const started = new Promise(resolve => { requestStarted = resolve; });
  await panel.getByRole("button", { name: "Generate Summary" }).click();
  await started;
  await expect(panel.getByText("Analyzing article…")).toBeVisible();
  await expect(panel.getByRole("button", { name: "Suggest Category" })).toBeDisabled();
  await editor.press("End");
  await page.keyboard.type(" Updated.");
  requestStarted = null;
  release();
  await expect(panel.getByText(/suggestions are outdated/)).toBeVisible();
  await expect(panel.getByRole("button", { name: "Use Summary" })).toBeDisabled();
  await expect(summary).toHaveValue("Original unsaved summary.");
  await panel.getByRole("button", { name: "Generate Summary" }).click();
  page.once("dialog", dialog => dialog.accept());
  await panel.getByRole("button", { name: "Use Summary" }).click();
  await expect(summary).toHaveValue(results["generate-summary"].summary);

  fail = true;
  await panel.getByRole("button", { name: "Suggest Category" }).click();
  await expect(panel.getByRole("alert")).toContainText("too long");
  await panel.getByRole("button", { name: "Retry" }).click();
  await panel.getByRole("button", { name: "Use Category" }).click();
  await expect(page.getByRole("combobox", { name: "Category" })).toHaveValue("Politics");
  await panel.getByRole("button", { name: "Improve Readability" }).click();
  await expect(panel.getByText("Identify what the report covers.")).toBeVisible();
  await panel.getByRole("button", { name: "Improve Content" }).click();
  await expect(panel.getByText("Verify who attended the meeting.")).toBeVisible();
  abstain = true;
  await panel.getByRole("button", { name: "Suggest Headlines" }).click();
  await expect(panel.getByText("There is not enough source information for three grounded headlines.")).toBeVisible();
  await expect(panel.getByRole("button", { name: "Use Headline" })).toHaveCount(0);
  await panel.getByRole("button", { name: "Clear Results" }).click();
  await expect(panel.getByText("AI suggestions will appear here after selecting a writing tool.")).toBeVisible();
  expect(calls).toBe(9);
  expect(writes).toBe(0);
  await expect(editor.locator("strong")).toContainText("council has");

  page.once("dialog", dialog => dialog.accept());
  await page.getByRole("button", { name: "Submit for Review" }).click();
  await expect(page.getByLabel("Article status")).toHaveText("Pending Review");
  await expect(panel).toHaveCount(0);
  expect(writes).toBe(2);
});

test("compiled NewsSense route checks the journalist role, ownership and status before contacting Gemini", async ({ request }) => {
  async function login(email) {
    const response = await request.post("/api/auth/login", { data: { email, password: "Browser-test-password-123" } });
    expect(response.status()).toBe(200);
    return { Authorization: `Bearer ${(await response.json()).token}` };
  }
  const journalist = await login("writer@example.test");
  const admin = await login("admin@example.test");
  const probe = (headers, articleId) => request.post("/api/journalist/newsense/analyze", {
    headers, data: { action: "suggest-headlines", text: body, ...(articleId && { articleId }) },
  });
  expect((await probe({})).status()).toBe(401);
  expect((await probe(admin)).status()).toBe(403);
  expect((await probe(journalist, "666666666666666666666666")).status()).toBe(404);
  const created = await request.post("/api/articles", { headers: journalist,
    data: { title: "NewsSense endpoint article", summary: body, category: "Politics", content: `<p>${body}</p>` } });
  expect(created.status()).toBe(201);
  const { article } = await created.json();
  const unavailable = await probe(journalist, article.id);
  expect(unavailable.status()).toBe(503);
  expect(await unavailable.json()).toEqual({ message: "NewsSense is temporarily unavailable. You can keep editing your article." });
  expect((await request.post(`/api/articles/${article.id}/submit`, { headers: journalist })).status()).toBe(200);
  expect((await probe(journalist, article.id)).status()).toBe(409);
});
