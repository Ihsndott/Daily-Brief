import { test, expect } from "@playwright/test";

const widths = [320, 375, 390, 430, 768, 1024, 1280, 1440, 1920];
const menuLabels = ["Home", "Politics", "Business", "Technology", "World", "Culture", "Sports", "Journalist Login", "Subscribe"];
const password = "Browser-test-password-123";
const headline = "A deliberately long Daily Brief technology headline for verifying the news ticker on small phones and large displays, with room for every word in the published story";
const slug = "responsive-public-header-test";
const articlePage = `/news/${slug}`;
const homeNews = "/#latest-news";

async function login(request, email) {
  const response = await request.post("/api/auth/login", { data: { email, password } });
  expect(response.status()).toBe(200);
  return (await response.json()).token;
}

async function publish(request, writer, admin, title, slug) {
  const created = await request.post("/api/articles", { headers: writer, data: {
    title, slug, category: "Technology", summary: "A published story used only by the isolated responsive header test.",
    content: "<p>Daily Brief readers can scroll across this complete article while the navigation and breaking-news ticker stay visible.</p>".repeat(16),
  } });
  expect(created.status()).toBe(201);
  const { article } = await created.json();
  const path = `/api/articles/${article.id}`;
  const submitted = await request.post(`${path}/submit`, { headers: writer });
  expect(submitted.status()).toBe(200);
  const approved = await request.post(`${path}/approve`, { headers: admin, data: { expectedUpdatedAt: (await submitted.json()).article.updatedAt } });
  expect(approved.status()).toBe(200);
  const live = await request.post(`${path}/publish`, { headers: admin, data: { expectedUpdatedAt: (await approved.json()).article.updatedAt } });
  expect(live.status()).toBe(200);
}

test.beforeAll(async ({ request }) => {
  const writer = { Authorization: `Bearer ${await login(request, "writer@example.test")}` };
  const admin = { Authorization: `Bearer ${await login(request, "admin@example.test")}` };
  await publish(request, writer, admin, "Responsive ticker companion story", "responsive-ticker-companion");
  await publish(request, writer, admin, headline, slug);
});

test.beforeEach(async ({ page }) => {
  await page.route("https://fonts.googleapis.com/**", route => route.abort());
  await page.route("https://fonts.gstatic.com/**", route => route.abort());
});

test("public header stays aligned at nine widths across home, category, article and subscribe", async ({ page }) => {
  test.setTimeout(180000);
  const header = page.locator("[data-public-header]");
  const navbar = header.getByRole("navigation", { name: "Main navigation" });
  const ticker = header.getByRole("navigation", { name: "Breaking news" });
  const toggle = navbar.getByRole("button", { name: "Open navigation" });
  const menu = navbar.locator("#mobile-navigation");
  const label = ticker.getByRole("link", { name: "Breaking News", exact: true });

  for (const width of widths) {
    await page.setViewportSize({ width, height: 800 });
    for (const path of ["/", "/technology", articlePage, "/subscribe"]) {
      const response = await page.goto(path, { waitUntil: "domcontentloaded" });
      expect(response.status(), `${path} at ${width}px`).toBe(200);
      await expect(label).toBeVisible();
      const active = { "/": "Home", "/technology": "Technology", "/subscribe": "Subscribe" }[path];

      if (width >= 1280) {
        await expect(toggle).toBeHidden();
        const links = [];
        for (const name of menuLabels) {
          const link = navbar.getByRole("link", { name, exact: true });
          await expect(link).toBeVisible();
          const bounds = await link.boundingBox();
          expect(bounds.x).toBeGreaterThanOrEqual(0);
          expect(bounds.x + bounds.width).toBeLessThanOrEqual(width + 1);
          links.push(bounds);
          if (active === name) await expect(link).toHaveAttribute("aria-current", "page");
        }
        const brand = await navbar.getByRole("link", { name: "Daily Brief" }).boundingBox();
        const row = [brand, ...links];
        for (let index = 1; index < row.length; index++) {
          expect(row[index].x, `desktop link spacing at ${width}px`).toBeGreaterThanOrEqual(row[index - 1].x + row[index - 1].width);
        }
      } else await expect(toggle).toBeVisible();

      await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).scrollPaddingTop)).not.toBe("0px");
      const before = await header.boundingBox();
      expect(before.y).toBeCloseTo(0, 0);
      await page.evaluate(() => window.scrollTo(0, 480));
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
      const [sticky, top, below, badge] = await Promise.all([header.boundingBox(), navbar.boundingBox(), ticker.boundingBox(), label.boundingBox()]);
      expect(sticky.y, `sticky header on ${path} at ${width}px`).toBeCloseTo(0, 0);
      expect(below.y).toBeCloseTo(top.y + top.height, 0);
      expect(badge.x).toBeGreaterThanOrEqual(0);
      const clipX = await ticker.locator(".breaking-news-viewport").evaluate(el => el.getBoundingClientRect().left);
      expect(clipX).toBeGreaterThanOrEqual(badge.x + badge.width);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 1);
    }
    if (width < 1280) {
      await toggle.click();
      await expect(menu).toBeVisible();
      for (const name of menuLabels) await expect(menu.getByRole("link", { name, exact: true })).toBeVisible();
      await expect(menu.getByRole("link", { name: "Subscribe", exact: true })).toHaveAttribute("aria-current", "page");
      const badge = await label.boundingBox();
      expect(await menu.evaluate((el, point) => el.contains(document.elementFromPoint(point.x, point.y)), { x: badge.x + 5, y: badge.y + 6 })).toBe(true);
      await page.keyboard.press("Escape");
      await expect(menu).toHaveCount(0);
      await expect(toggle).toBeFocused();
      await toggle.click();
      await menu.getByRole("link", { name: "Technology", exact: true }).click();
      await expect(page).toHaveURL(/\/technology$/);
      await expect(menu).toHaveCount(0);
      await toggle.click();
      await expect(menu.getByRole("link", { name: "Technology", exact: true })).toHaveAttribute("aria-current", "page");
      await page.keyboard.press("Escape");
    }
  }

});

test("ticker animation, reduced motion and Latest News link work with a long headline", async ({ page }) => {
  const header = page.locator("[data-public-header]");
  const navbar = header.getByRole("navigation", { name: "Main navigation" });
  const ticker = header.getByRole("navigation", { name: "Breaking news" });
  const label = ticker.getByRole("link", { name: "Breaking News", exact: true });
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/");
  await page.mouse.move(10, 750);
  const track = ticker.locator(".breaking-news-track");
  await expect(track).toHaveCSS("animation-duration", "15s");
  await expect.poll(() => track.evaluate(el => new DOMMatrix(getComputedStyle(el).transform).m41)).toBeLessThan(-1);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(track).toHaveCSS("animation-name", "none");
  const scrolling = ticker.locator(".breaking-news-viewport");
  expect(await scrolling.evaluate(el => el.scrollWidth > el.clientWidth)).toBe(true);
  await scrolling.evaluate(el => { el.scrollLeft = el.scrollWidth; });
  expect(await scrolling.evaluate(el => el.scrollLeft)).toBeGreaterThan(0);
  await scrolling.evaluate(el => { el.scrollLeft = 0; });
  await ticker.getByRole("link", { name: headline, exact: true }).click({ position: { x: 12, y: 12 } });
  await expect(page).toHaveURL(new RegExp(`${articlePage}$`));
  await label.click();
  await expect(page).toHaveURL(new RegExp(`${homeNews}$`));
  const latest = page.locator("#latest-news");
  await expect(latest.getByRole("heading", { name: "Latest News" })).toBeInViewport();
  await expect.poll(async () => (await latest.boundingBox()).y - (await header.boundingBox()).height).toBeGreaterThanOrEqual(-1);

  await page.goto("/culture");
  await expect(navbar).toBeVisible();
  await expect(ticker).toHaveCount(0);
  await expect(header).toHaveCSS("position", "sticky");
});

test("private dashboards use their own headers", async ({ page }) => {
  for (const [email, role] of [["admin@example.test", "admin"], ["writer@example.test", "journalist"]]) {
    const token = await login(page.request, email);
    await page.goto("/login");
    await page.evaluate(({ role, token }) => sessionStorage.setItem(`${role}Token`, token), { role, token });
    await page.goto(`/${role}/dashboard`);
    await expect(page).toHaveURL(new RegExp(`/${role}/dashboard$`));
    await expect(page.locator("[data-public-header]")).toHaveCount(0);
    await expect(page.getByRole("navigation", { name: "Breaking news" })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: role === "admin" ? "Admin Overview" : "Good morning, Journalist" })).toBeVisible();
  }
});
