import { mkdir } from "node:fs/promises";
import { expect, test } from "@playwright/test";

const widths = [320, 375, 390, 430, 640, 768, 1024, 1280, 1440, 1920];
const phase = process.env.DAILY_BRIEF_UI_CAPTURE;
const evidence = ".recovery/ui-improvements-8.2.2";
const longTitle = "Hearthmere council approves six-week East Quay ferry trial as traders request more details about accessibility, evening departures, connections, and the new operating timetable";
const mediumTitle = "Hearthmere council sets out the ferry trial timetable";
const shortTitle = "Hearthmere ferry trial";
const stories = [["Politics", 0], ["Technology", 1], ["Culture", 2], ["Sports", 6], ["Business", 7], ["World", 1]];
const articleText = `<h2>What the council announced</h2><p>The Hearthmere council approved a six-week ferry trial after public discussions. The published notice describes accessibility improvements and a timetable for the East Quay route.</p><p>The committee will hear from traders before finalizing the service. Residents can submit feedback on the trial at the public library.</p><ul><li>One six-week trial</li><li>One public consultation</li></ul><p>Read the <a href="https://example.test/hearthmere/abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyz">transport notice</a>.</p>`;

async function shot(page, name) {
  if (phase === "restored") {
    if (!/^home-(320|768|1440)$/.test(name)) return;
    const folder = ".recovery/homepage-hero-restoration";
    await mkdir(folder, { recursive: true });
    await expect.poll(() => page.locator("main img").evaluateAll(images => images
      .filter(image => image.getBoundingClientRect().top < window.innerHeight)
      .every(image => image.complete && image.naturalWidth > 0))).toBe(true);
    await page.screenshot({ path: `${folder}/restored-${name}.png` });
    return;
  }
  if (phase !== "before" && phase !== "after") return;
  await mkdir(evidence, { recursive: true });
  await page.screenshot({ path: `${evidence}/${phase}-${name}.png` });
}

async function login(request, email) {
  const response = await request.post("/api/auth/login", { data: { email, password: "Browser-test-password-123" } });
  expect(response.status()).toBe(200);
  return { Authorization: `Bearer ${(await response.json()).token}` };
}

async function publish(request, writer, admin, title, category, slug) {
  const created = await request.post("/api/articles", { headers: writer, data: {
    title, slug, category, summary: "A fictional audit story about the council, the new operating timetable, and details that residents may want to check before traveling.",
    content: articleText, featuredImage: "/images/world.jpg", imageAttribution: "Daily Brief archive",
  } });
  expect(created.status()).toBe(201);
  const path = `/api/articles/${(await created.json()).article.id}`;
  let result = await request.post(`${path}/submit`, { headers: writer });
  expect(result.status()).toBe(200);
  result = await request.post(`${path}/approve`, { headers: admin, data: { expectedUpdatedAt: (await result.json()).article.updatedAt } });
  expect(result.status()).toBe(200);
  result = await request.post(`${path}/publish`, { headers: admin, data: { expectedUpdatedAt: (await result.json()).article.updatedAt } });
  expect(result.status()).toBe(200);
}

test.beforeEach(async ({ page }) => {
  await page.route(/^https:\/\//, route => route.abort());
  await page.emulateMedia({ reducedMotion: "reduce" });
});

test("mobile login exposes fields and sign-in in keyboard order on short screens", async ({ page }) => {
  await page.goto("/login");
  for (const width of widths) {
    const height = width <= 430 ? 568 : 900;
    await page.setViewportSize({ width, height });
    const form = page.locator("main form");
    if ([320, 390, 1440].includes(width)) await shot(page, `login-${width}`);
    if (phase === "before") continue;
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if (width > 430) continue;
    const email = form.getByLabel("Email Address");
    const password = form.getByLabel("Password", { exact: true });
    const signIn = form.getByRole("button", { name: "Sign In" });
    for (const field of [email, password, signIn]) await expect(field).toBeInViewport({ ratio: 1 });
    await email.focus();
    await expect.poll(() => email.evaluate(input => getComputedStyle(input).boxShadow)).not.toBe("none");
    await page.keyboard.press("Tab");
    await expect(password).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(form.getByRole("button", { name: "Show password" })).toBeFocused();
    await email.blur();
    await page.evaluate(() => window.scrollTo(0, 0));
  }
});

test("headline, category card, reader and empty-state layouts fit the public width matrix", async ({ page, request }) => {
  test.setTimeout(180000);
  const writer = await login(request, "writer@example.test");
  const admin = await login(request, "admin@example.test");
  if (phase) {
    await page.setViewportSize({ width: 320, height: 900 });
    await page.goto("/politics");
    await expect(page.getByText("No published politics articles yet.")).toBeVisible();
    await shot(page, "empty-category-320");
  }
  for (const [category, count] of stories.filter(([category]) => category !== "World")) {
    for (let index = 0; index < count; index++) {
      const title = category === "Technology" ? mediumTitle : category === "Culture" && index === count - 1 ? shortTitle :
        `Hearthmere ${category} briefing ${index + 1} describes the council's plans and residents' questions`;
      await publish(request, writer, admin, title, category, `stage822-${category.toLowerCase()}-${index}`);
    }
    if (phase && category === "Technology") {
      await page.goto("/");
      await shot(page, "home-sparse-320");
    }
  }
  await publish(request, writer, admin, "Hearthmere Politics briefing considers the proposed council timetable", "Politics", "stage822-politics");
  await publish(request, writer, admin, longTitle, "World", "stage822-world-0");

  if (phase === "after") {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto("/login");
    await expect(page.getByRole("navigation", { name: "Breaking news" })).toBeVisible();
    await expect(page.locator("main form").getByRole("button", { name: "Sign In" })).toBeInViewport({ ratio: 1 });
    await shot(page, "login-with-ticker-320");
  }

  const reader = "/news/stage822-world-0";
  for (const route of ["/", ...stories.map(([name]) => `/${name.toLowerCase()}`), reader]) {
    await page.goto(route);
    await expect(page.getByRole("main").first()).toBeVisible();
    if (route === reader) await expect(page.getByRole("heading", { name: longTitle, exact: true })).toBeVisible();
    if (phase && route !== "/" && route !== reader) {
      const category = route.slice(1);
      const count = stories.find(([name]) => name.toLowerCase() === category)[1] || 1;
      await expect(page.locator(`#latest-${category} article`)).toHaveCount(Math.min(count, 6));
    }
    if (route === "/") await expect(page.getByLabel("Latest in each category", { exact: true }).locator("article")).toHaveCount(6);
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      const key = route === "/" ? "home" : route === reader ? "reader" : route.slice(1);
      if (([320, 1440].includes(width) || (phase === "restored" && width === 768)) && (key === "home" || key === "technology")) await shot(page, `${key}-${width}`);
      if (key === "reader" && width === 1920) {
        await page.locator("[data-article-content]").scrollIntoViewIfNeeded();
        await shot(page, "reader-prose-1920");
      }
      if (phase === "before") continue;
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${route} at ${width}px`).toBeLessThanOrEqual(width);
      if (route === "/technology" || route === "/culture" || route === "/world") {
        const headline = page.locator("main article h2").first();
        const headlineFits = await headline.evaluate(node => {
          const range = document.createRange();
          range.selectNodeContents(node);
          return range.getBoundingClientRect().bottom <= node.getBoundingClientRect().bottom + 1;
        });
        expect(headlineFits, `Lead headline on ${route} at ${width}px`).toBe(true);
      }
      if (route === "/") {
        const cards = page.getByLabel("Latest in each category", { exact: true });
        await expect(cards).toHaveCSS("flex-direction", "column");
        await expect(cards).toHaveCSS("height", "420px");
        await expect(cards).toHaveCSS("overflow-y", "auto");
        const hero = page.locator("main article").first();
        await expect(hero.getByRole("heading", { level: 2 })).toHaveCSS("-webkit-line-clamp", "3");
        await expect(hero.getByRole("link")).toHaveCSS("height", `${width >= 1024 ? 420 : width >= 768 ? 400 : 320}px`);
      }
      if (route === "/technology" && width >= 1024 && phase === "after") {
        const trending = page.getByRole("complementary").filter({ hasText: "Trending in Technology" });
        expect((await trending.boundingBox()).height).toBeLessThan(190);
      }
    }
  }
  await page.goto("/news/stage822-unknown");
  await page.setViewportSize({ width: 320, height: 568 });
  await shot(page, "not-found-320");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await page.goto("/business");
  await page.getByRole("link", { name: "Load More News" }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(page.getByRole("link", { name: "Previous Page" })).toBeVisible();
});
