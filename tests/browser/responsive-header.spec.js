import { test, expect } from "@playwright/test";

const widths = [320, 375, 390, 430, 768, 1024, 1280, 1440, 1920];
const menuLabels = ["Home", "Politics", "Business", "Technology", "World", "Culture", "Sports", "Journalist Login", "Subscribe"];
const password = "Browser-test-password-123";
const headline = "A deliberately long Daily Brief technology headline for verifying the news ticker on small phones and large displays, with room for every word in the published story";
const cultureHeadline = "Culture ticker verifies category-specific navigation";
const slug = "responsive-public-header-test";
const articlePage = `/news/${slug}`;
const homeNews = "/#latest-news";

async function login(request, email) {
  const response = await request.post("/api/auth/login", { data: { email, password } });
  expect(response.status()).toBe(200);
  return (await response.json()).token;
}

async function publish(request, writer, admin, title, slug, category = "Technology") {
  const created = await request.post("/api/articles", { headers: writer, data: {
    title, slug, category, summary: "A published story used only by the isolated responsive header test.",
    content: "<p>Daily Brief readers can scroll across this complete article while the navigation and breaking-news ticker stay visible.</p>".repeat(16),
  } });
  if (created.status() === 409) {
    expect((await request.get(`/news/${slug}`)).status()).toBe(200);
    return;
  }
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
  await publish(request, writer, admin, cultureHeadline, "responsive-culture-ticker", "Culture");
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
  await expect(track).toHaveCSS("animation-direction", "normal");
  await expect(track).toHaveCSS("animation-timing-function", "linear");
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
  await expect(ticker.getByRole("link", { name: cultureHeadline, exact: true })).toBeVisible();
  await expect(ticker.getByRole("link", { name: headline, exact: true })).toHaveCount(0);
  await expect(header).toHaveCSS("position", "sticky");
});

test("breaking news label stays compact and aligned below 640px", async ({ page }) => {
  await page.goto("/");
  const ticker = page.getByRole("navigation", { name: "Breaking news" });
  const label = ticker.getByRole("link", { name: "Breaking News", exact: true });
  for (const width of [320, 375, 390, 430, 640, 768, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    const mobile = width < 640;
    await expect(label).toHaveCSS("font-size", mobile ? "11px" : "14px");
    await expect(label).toHaveCSS("padding-inline-start", mobile ? "6px" : "8px");
    await expect(label).toHaveCSS("padding-top", mobile ? "4px" : "0px");
    await expect(label).toHaveCSS("white-space", "nowrap");
    await expect(label.locator("svg:visible")).toHaveCount(mobile ? 1 : 2);
    if (mobile) await expect(label.locator("svg").first()).toHaveCSS("height", "12px");
    const badge = await label.boundingBox();
    const track = await ticker.locator(".breaking-news-viewport").boundingBox();
    if (mobile) {
      expect(badge.width).toBeGreaterThanOrEqual(105);
      expect(badge.width).toBeLessThanOrEqual(115);
    } else expect(badge.height).toBeGreaterThanOrEqual(36);
    expect(badge.y + badge.height / 2).toBeCloseTo(track.y + track.height / 2, 0);
    expect(track.x).toBeGreaterThanOrEqual(badge.x + badge.width);
    expect(await label.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
});

test("ticker advances left at constant speed across multiple seamless cycles", async ({ page }) => {
  await page.goto("/");
  const ticker = page.getByRole("navigation", { name: "Breaking news" });
  const label = ticker.getByRole("link", { name: "Breaking News", exact: true });
  const track = ticker.locator(".breaking-news-track");
  for (const width of [320, 768, 1440, 1920]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(track).toHaveAttribute("data-loop", "ready");
    await expect.poll(() => track.evaluate(element => {
      const first = element.firstElementChild;
      const width = first.getBoundingClientRect().width;
      const duration = element.getAnimations()[0]?.effect.getTiming().duration;
      return width >= element.parentElement.clientWidth && Math.abs(width - duration * 0.04) < 0.1;
    })).toBeTruthy();
    const left = (await label.boundingBox()).x;
    const sampled = await track.evaluate(element => {
      const animation = element.getAnimations()[0];
      animation.pause();
      const duration = animation.effect.getTiming().duration;
      const position = time => {
        animation.currentTime = time;
        return new DOMMatrix(getComputedStyle(element).transform).m41;
      };
      return {
        groups: [...element.children].map(group => group.getBoundingClientRect().width),
        duration,
        first: position(0),
        steps: [0, 1, 2, 3].map(cycle => [position(cycle * duration + 100), position(cycle * duration + 600)]),
        before: position(duration - 1),
        restart: position(duration),
      };
    });
    expect(sampled.groups[0]).toBeCloseTo(sampled.groups[1], 3);
    for (const [start, end] of sampled.steps) expect(start - end).toBeCloseTo(20, 1);
    expect(sampled.before + sampled.groups[0]).toBeCloseTo(sampled.first, 1);
    expect(sampled.restart).toBeCloseTo(sampled.first, 2);
    expect((await label.boundingBox()).x).toBeCloseTo(left);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
});

for (const [email, role, section] of [["admin@example.test", "Admin", "News Submissions"], ["writer@example.test", "Journalist", "Drafts"]]) {
  test(`${role} dashboard uses only its own header at nine widths`, async ({ page, context }) => {
    test.setTimeout(90000);
    const path = `/${role.toLowerCase()}/dashboard`;
    await context.addInitScript(() => {
      window.dashboardHeaderOverlap = false;
      new MutationObserver(() => {
        if (document.querySelector("header[aria-label$=' dashboard']") && document.querySelector("[data-public-header]")) {
          window.dashboardHeaderOverlap = true;
        }
      }).observe(document, { childList: true, subtree: true });
    });
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto("/login");
    await expect(page.locator("[data-public-header]")).toBeVisible();
    await page.locator("#email").fill(email);
    await page.locator('input[type="password"]').fill(password);
    await page.locator('main form button[type="submit"]').click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));

    async function check(tab, width) {
      const header = tab.getByRole("banner", { name: `${role} dashboard` });
      await expect(header).toBeVisible();
      await expect(tab.locator("[data-public-header]")).toHaveCount(0);
      await expect(tab.getByRole("navigation", { name: "Main navigation" })).toHaveCount(0);
      await expect(tab.getByRole("navigation", { name: "Breaking news" })).toHaveCount(0);
      expect((await header.boundingBox()).y).toBeCloseTo(0, 0);
      expect(await tab.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      expect(await tab.evaluate(() => window.dashboardHeaderOverlap)).toBe(false);
      return header;
    }
    await check(page, 320);
    const html = await page.request.get(path);
    expect(html.status()).toBe(200);
    expect(await html.text()).not.toContain("data-public-header");
    await page.reload();
    await check(page, 320);
    const fresh = await context.newPage();
    await fresh.setViewportSize({ width: 320, height: 800 });
    await fresh.goto(path);
    await check(fresh, 320);
    await expect(fresh.getByRole("region", { name: "Article statistics" })).toBeVisible();
    await fresh.close();

    for (const width of widths) {
      await page.setViewportSize({ width, height: 800 });
      const header = await check(page, width);
      const hamburger = header.getByRole("button", { name: "Open sidebar" });
      if (width < 1024) {
        await hamburger.click();
        await expect(page.getByRole("button", { name: "Close sidebar", exact: true })).toBeVisible();
        await page.getByRole("button", { name: section, exact: true }).click();
        await expect(page.getByRole("button", { name: "Close sidebar", exact: true })).toBeHidden();
      } else {
        await expect(hamburger).toBeHidden();
        await page.getByRole("button", { name: section, exact: true }).click();
      }
      await check(page, width);
      const profile = header.getByLabel(`${role} profile menu`);
      await profile.click();
      await expect(header.getByRole("button", { name: "Sign out" })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await profile.press("Escape");
      await expect(header.getByRole("button", { name: "Sign out" })).toBeHidden();
    }
    const profile = page.getByLabel(`${role} profile menu`);
    await profile.click();
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.locator("[data-public-header]")).toBeVisible();
  });
}
