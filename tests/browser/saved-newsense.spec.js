import { expect, test } from "@playwright/test";

const title = "Obsidian microscope calibration";
const otherTitle = "Samarium isotope observations";
const text = "Unusual zircon crystals fluoresced during controlled microscopy. Technicians calibrated spectral readings with paired optical filters.";
const password = "Browser-test-password-123";

async function signIn(request, email) {
  const response = await request.post("/api/auth/login", { data: { email, password } });
  expect(response.status()).toBe(200);
  return (await response.json()).token;
}

test("saved duplicate analysis survives hiding, refresh, article switching and admin sign-in", async ({ page }) => {
  test.setTimeout(90_000);
  await page.route("https://fonts.googleapis.com/**", route => route.abort());
  await page.route("https://fonts.gstatic.com/**", route => route.abort());
  const request = page.request;
  const generated = [];
  page.on("request", call => {
    if (call.method() === "POST" && /\/api\/admin\/newsense\/(?:analyze|duplicates)$/.test(call.url())) generated.push(call.url());
  });
  const writer = { Authorization: `Bearer ${await signIn(request, "other-writer@example.test")}` };
  async function submit(headline) {
    const draft = await request.post("/api/articles", { headers: writer, data: {
      title: headline, category: "Technology", summary: "A laboratory examined unusual minerals under controlled conditions.", content: `<p>${text}</p>`,
    } });
    expect(draft.status()).toBe(201);
    const { article } = await draft.json();
    const submitted = await request.post(`/api/articles/${article.id}/submit`, { headers: writer });
    expect(submitted.status()).toBe(200);
    return (await submitted.json()).article;
  }
  const subject = await submit(title);
  const other = await submit(otherTitle);
  let admin;
  async function openDashboard() {
    admin = { Authorization: `Bearer ${await signIn(request, "admin@example.test")}` };
    await page.goto("/login");
    await page.evaluate(token => sessionStorage.setItem("adminToken", token), admin.Authorization.slice(7));
    await page.goto("/admin/dashboard");
  }
  const review = page.getByRole("region", { name: "Article review" });
  const assistant = page.getByRole("complementary", { name: "NewsSense AI" });
  const duplicate = assistant.getByRole("region", { name: "Duplicate Article Detection" });
  const open = headline => page.getByRole("button", { name: `Review ${headline}`, exact: true }).click();
  await page.setViewportSize({ width: 1440, height: 900 });
  await openDashboard();
  await open(title);
  await duplicate.getByRole("button", { name: "Check for Duplicates" }).click();
  await expect(duplicate.getByText("Saved Analysis Current.")).toBeVisible();
  await duplicate.getByRole("button", { name: "Clear Results", exact: true }).click();
  await expect(duplicate.getByText("Saved Analysis Current.")).toBeHidden();
  await duplicate.getByRole("button", { name: "Show Saved Duplicate Analysis" }).click();
  await expect(duplicate.getByText("Saved Analysis Current.")).toBeVisible();
  await review.getByRole("button", { name: "Back to articles" }).click();
  await open(otherTitle);
  await expect(duplicate.getByRole("button", { name: "Check for Duplicates" })).toBeVisible();
  await expect(duplicate.getByText("Saved Analysis Current.")).toHaveCount(0);
  await page.reload();
  await open(title);
  await expect(duplicate.getByText("Saved Analysis Current.")).toBeVisible();
  await page.getByRole("button", { name: "Logout", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  await openDashboard();
  await open(title);
  await expect(duplicate.getByText("Saved Analysis Current.")).toBeVisible();

  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    if (width !== 1440) await assistant.getByRole("button", { name: "Show assistant" }).click();
    await expect(duplicate.getByText("Saved Analysis Current.")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if (width !== 1440) await assistant.getByRole("button", { name: "Hide assistant" }).click();
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  const current = await request.get(`/api/articles/${subject.id}`, { headers: admin }).then(response => response.json());
  const approved = await request.post(`/api/articles/${subject.id}/approve`, { headers: admin, data: { expectedUpdatedAt: current.article.updatedAt } });
  expect(approved.status()).toBe(200);
  const { article } = await approved.json();
  expect((await request.post(`/api/articles/${subject.id}/revoke-approval`, { headers: admin, data: { expectedUpdatedAt: article.updatedAt } })).status()).toBe(200);
  await page.reload();
  await open(title);
  await expect(duplicate.getByText("Saved Analysis Outdated.")).toBeVisible();
  expect(generated).toHaveLength(1);

  for (const item of [subject, other]) {
    const response = await request.get(`/api/articles/${item.id}`, { headers: admin }).then(result => result.json());
    expect((await request.post(`/api/articles/${item.id}/request-changes`, { headers: admin, data: {
      expectedUpdatedAt: response.article.updatedAt, feedback: "Isolated browser test cleanup.",
    } })).status()).toBe(200);
    expect((await request.delete(`/api/articles/${item.id}`, { headers: writer })).status()).toBe(200);
    expect((await request.get(`/api/admin/newsense/analysis/${item.id}`, { headers: admin })).status()).toBe(404);
  }
});
