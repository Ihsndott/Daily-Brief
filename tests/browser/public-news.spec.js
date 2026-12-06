import { test, expect } from "@playwright/test";

const password = "Browser-test-password-123";
const summary = "A published news summary for the isolated public news test.";
const html = '<h2>Public reading section</h2><p>Our <strong>verified coverage</strong> includes an <em>editorial perspective</em> and a <a href="https://example.test/source">source</a>.</p><ul><li>Published evidence</li></ul><script>alert("untrusted")</script>';

async function bearer(request, email) {
  const response = await request.post("/api/auth/login", { data: { email, password } });
  expect(response.status()).toBe(200);
  return { Authorization: `Bearer ${(await response.json()).token}` };
}

test("published news reaches the homepage, category, article, ticker, metadata and sitemap", async ({ page, request, baseURL }) => {
  test.setTimeout(120000);
  await page.route("https://fonts.googleapis.com/**", route => route.abort());
  await page.route("https://fonts.gstatic.com/**", route => route.abort());
  await page.emulateMedia({ reducedMotion: "reduce" });
  const writer = await bearer(request, "writer@example.test");
  const admin = await bearer(request, "admin@example.test");
  const robots = await request.get("/robots.txt");
  expect(robots.ok()).toBe(true);
  const directives = await robots.text();
  expect(directives).toContain(`Sitemap: ${baseURL}/sitemap.xml`);
  for (const path of ["/admin/", "/journalist/", "/api/"]) {
    expect(directives).toContain(`Disallow: ${path}`);
  }
  async function create(title, slug, category, image = "/images/technology.jpg") {
    const result = await request.post("/api/articles", { headers: writer, data: {
      title, slug, category, summary, content: html, featuredImage: image, imageAttribution: "Daily Brief archive",
    } });
    expect(result.status()).toBe(201);
    return (await result.json()).article;
  }
  async function approve(article) {
    const submitted = await request.post(`/api/articles/${article.id}/submit`, { headers: writer });
    expect(submitted.status()).toBe(200);
    const { updatedAt } = (await submitted.json()).article;
    const approved = await request.post(`/api/articles/${article.id}/approve`, {
      headers: admin, data: { expectedUpdatedAt: updatedAt, feedback: "Private public-news test feedback" },
    });
    expect(approved.status()).toBe(200);
    return (await approved.json()).article;
  }
  async function publish(article) {
    const result = await request.post(`/api/articles/${article.id}/publish`, {
      headers: admin, data: { expectedUpdatedAt: article.updatedAt },
    });
    expect(result.status()).toBe(200);
  }
  const lead = await create("Public technology spotlight", "public-technology-spotlight", "Technology");
  const related = await create("Related technology reporting", "related-technology-reporting", "Technology", "/images/stage5-missing-test.jpg");
  await publish(await approve(related));
  const draft = await create("Private technology draft", "private-technology-draft", "Technology");
  expect((await request.get(`/news/${draft.slug}`)).status()).toBe(404);
  const approved = await approve(lead);
  const path = `/news/${lead.slug}`;
  expect((await request.get(path)).status()).toBe(404);
  expect((await request.get("/news/INVALID-slug")).status()).toBe(404);
  expect((await request.get("/news/no-such-published-slug")).status()).toBe(404);
  expect(await (await request.get("/sitemap.xml")).text()).not.toContain(path);
  await page.goto("/");
  await expect(page.getByRole("link", { name: /Public technology spotlight/ })).toHaveCount(0);

  await publish(approved);
  await page.reload();
  await expect(page.locator("#latest-news article h3").first()).toHaveText(lead.title);
  const heroImage = page.locator("main article").first().locator("img");
  await expect(heroImage).toBeVisible();
  expect((await heroImage.boundingBox()).height).toBeGreaterThan(300);
  const ticker = page.getByRole("navigation", { name: "Breaking news" });
  await expect(ticker.getByRole("link", { name: lead.title, exact: true })).toHaveCount(1);
  await expect(ticker.getByRole("link", { name: lead.title, exact: true })).toHaveAttribute("href", path);
  await page.goto("/technology");
  await expect(page.locator("#latest-technology article h3").first()).toHaveText(lead.title);
  await page.goto("/business");
  await expect(page.getByText(lead.title, { exact: true })).toHaveCount(0);
  await expect(page.getByText("No published business articles yet.", { exact: true })).toBeVisible();
  await page.goto(path);
  await expect(page).toHaveTitle(`${lead.title} | Daily Brief`);
  await expect(page.getByRole("heading", { level: 1, name: lead.title })).toBeVisible();
  const main = page.getByRole("main");
  await expect(main.getByText("Test Writer", { exact: true }).first()).toBeVisible();
  await expect(main.locator("time").first()).toHaveAttribute("datetime", /T/);
  await expect(main.getByText("Daily Brief archive", { exact: true })).toBeVisible();
  await expect(main.getByRole("img", { name: lead.title }).first()).toBeVisible();
  await expect(main.getByRole("heading", { name: "Public reading section" })).toBeVisible();
  await expect(main.locator("[data-article-content] strong")).toHaveText("verified coverage");
  await expect(main.locator("[data-article-content] em")).toHaveText("editorial perspective");
  await expect(main.locator("[data-article-content] ul li")).toHaveText("Published evidence");
  await expect(main.locator(":scope > article").getByText(summary, { exact: true })).toBeVisible();
  await expect(main.getByRole("link", { name: "source", exact: true })).toHaveAttribute("href", "https://example.test/source");
  await expect(main.locator("[data-article-content] script")).toHaveCount(0);
  await expect(main.getByText("Private public-news test feedback")).toHaveCount(0);
  const relatedSection = main.getByRole("region", { name: "Related Technology News" });
  await expect(relatedSection.getByRole("link", { name: /Related technology reporting/ })).toBeVisible();
  await expect(relatedSection.getByRole("link", { name: /Public technology spotlight/ })).toHaveCount(0);
  await relatedSection.scrollIntoViewIfNeeded();
  await expect(relatedSection.locator("[data-image-fallback]")).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `${baseURL}${path}`);
  await expect(page.locator('meta[property="og:type"]')).toHaveAttribute("content", "article");
  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute("content", "summary_large_image");
  const structured = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent());
  expect(structured).toMatchObject({ "@type": "NewsArticle", headline: lead.title, author: { name: "Test Writer" } });
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain(`${baseURL}${path}`);
  expect(sitemap).toContain(`${baseURL}/sports`);
  expect(sitemap).not.toContain("/admin/");
  expect(sitemap).not.toContain("returned-culture-feature");

  for (let index = 1; index <= 7; index++) {
    await publish(await approve(await create(`Sports wire story ${index}`, `sports-wire-story-${index}`, "Sports", "")));
  }
  await page.goto("/sports");
  await expect(page.locator("#latest-sports article h3").first()).toHaveText("Sports wire story 7");
  await page.getByRole("link", { name: "Load More News" }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(page.locator("#latest-sports article h3")).toHaveText(["Sports wire story 1"]);
  await page.getByRole("link", { name: "Previous Page" }).click();
  await expect(page.locator("#latest-sports article h3").first()).toHaveText("Sports wire story 7");
  await page.goto("/sports?page=-1");
  await expect(page.locator("#latest-sports article h3").first()).toHaveText("Sports wire story 7");
  await page.goto("/sports?page=10000");
  await expect(page.getByText("There are no articles on this page.")).toBeVisible();

  for (const category of ["Politics", "Business", "World", "Culture"]) {
    const categoryPath = category.toLowerCase();
    const older = await create(`Stage 8.1 ${category} earlier story`, `stage81-${categoryPath}-older`, category);
    const newer = await create(`Stage 8.1 ${category} newest story`, `stage81-${categoryPath}-newer`, category);
    await publish(await approve(older));
    await publish(await approve(newer));
    await page.goto(`/${categoryPath}?page=invalid`);
    const articles = page.locator(`#latest-${categoryPath} article h3`);
    await expect(articles.nth(0)).toHaveText(newer.title);
    await expect(articles.nth(1)).toHaveText(older.title);
    await expect(page.getByText(lead.title, { exact: true })).toHaveCount(0);
    await page.locator(`#latest-${categoryPath}`).getByRole("link", { name: newer.title, exact: false }).first().click();
    await expect(page.getByRole("heading", { level: 1, name: newer.title })).toBeVisible();
  }
  await page.goto("/");
  const home = page.getByRole("main");
  await expect(home.getByRole("heading", { name: "Featured Stories" })).toBeVisible();
  const leads = home.getByLabel("Latest in each category", { exact: true });
  for (const title of ["Stage 8.1 World newest story", "Stage 8.1 Business newest story", "Sports wire story 7"]) {
    await expect(leads.getByRole("link", { name: title, exact: false })).toBeVisible();
  }
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  await page.goto(path);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
});
