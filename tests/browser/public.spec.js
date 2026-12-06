import { test, expect } from "@playwright/test";

const routes = ["/", "/politics", "/business", "/technology", "/world", "/culture", "/sports", "/login", "/subscribe", "/set-password"];

test("public footer links resolve and the logo, history and latest news navigation work", async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const footer = page.getByRole("contentinfo");
  const paths = await footer.getByRole("link").evaluateAll(links =>
    [...new Set(links.map(link => link.getAttribute("href")))].filter(path => path?.startsWith("/")));
  const results = await Promise.all(paths.map(async path => [path, (await request.get(path)).status()]));
  expect(results.filter(([, status]) => status !== 200)).toEqual([]);
  await expect(footer).not.toContainText("+94 XX XXX XXXX");
  await footer.getByRole("link", { name: "Journalist Login" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await page.goForward();
  await expect(page).toHaveURL(/\/login$/);
  await page.getByRole("navigation", { name: "Main navigation" }).locator('a[href="/"]').first().click();
  await expect(page).toHaveURL(/\/$/);
  await page.getByRole("link", { name: "Explore Latest News" }).click();
  await expect(page).toHaveURL(/#latest-news$/);
  await footer.getByRole("link", { name: "Subscribe", exact: true }).click();
  await expect(page).toHaveURL(/\/subscribe$/);
});

test("public pages hydrate without JS errors, broken images or horizontal overflow", async ({ page }) => {
  // Keep the local regression independent of external font requests.
  await page.route("https://fonts.googleapis.com/**", route => route.abort());
  await page.route("https://fonts.gstatic.com/**", route => route.abort());
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => {
    if (message.type() === "error" && !message.text().startsWith("Failed to load resource:")) errors.push(message.text());
  });
  for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport);
    for (const route of routes) {
      const response = await page.goto(route);
      expect(response.status(), route).toBe(200);
      await page.locator("body").waitFor();
      // Force lazy images to load without changing page behavior.
      await page.locator("img").evaluateAll(images => images.forEach(image => { image.loading = "eager"; }));
      await expect.poll(() => page.locator("img").evaluateAll(images => images.every(image => image.complete && image.naturalWidth > 0)), { message: `Images on ${route}` }).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `Overflow on ${route} at ${viewport.width}`).toBe(true);
      if (route === "/") await page.screenshot({ path: `.recovery/verification/home-${viewport.width}.png`, fullPage: true });
    }
  }
  expect(errors).toEqual([]);
});

test("mobile menu follows Next navigation and retains ticker and page interactions", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const toggle = page.getByRole("button", { name: "Open navigation" });
  await toggle.click();
  await expect(page.getByRole("button", { name: "Close navigation" })).toHaveAttribute("aria-expanded", "true");
  await page.locator("#mobile-navigation").getByRole("link", { name: "World", exact: true }).click();
  await expect(page).toHaveURL(/\/world$/);
  await expect(page.locator("#mobile-navigation")).toHaveCount(0);
  const ticker = page.getByRole("navigation", { name: "Breaking news" });
  if (await ticker.count()) await expect(ticker.getByRole("link", { name: "Breaking News", exact: true })).toBeVisible();
  const scroll = page.getByRole("link", { name: "View All ›", exact: true });
  if (await scroll.count()) await scroll.click();
  else await page.locator("#latest-world").scrollIntoViewIfNeeded();
  await expect(page.locator("#latest-world")).toBeInViewport();
});

test("legacy routes redirect and private dashboards reject unauthenticated users", async ({ request }) => {
  for (const route of ["Politics", "Business", "Technology", "World", "Culture", "Sports", "Subscribe", "JournalistLogin", "journalist-login"]) {
    const response = await request.get(`/${route}`, { maxRedirects: 0 });
    expect(response.status()).toBe(308);
    expect(new URL(response.headers().location, "http://127.0.0.1:3001").pathname).toBe(["JournalistLogin", "journalist-login"].includes(route) ? "/login" : `/${route.toLowerCase()}`);
  }
  for (const route of ["/admin/dashboard", "/journalist/dashboard"]) {
    const response = await request.get(route, { maxRedirects: 0 });
    expect(response.status()).toBe(307);
    expect(response.headers().location).toBe("/login");
  }
});

test("HTTP security headers preserve public pages and block framing", async ({ request }) => {
  const response = await request.get("/");
  expect(response.status()).toBe(200);
  expect(response.headers()).toMatchObject({
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY",
    "referrer-policy": "no-referrer",
    "permissions-policy": "camera=(), microphone=(), geolocation=()",
  });
  expect(response.headers()["content-security-policy-report-only"]).toContain("frame-ancestors 'none'");
  expect(response.headers()["content-security-policy"]).toBeUndefined();
});

test("live API rejects unsafe requests before any production writes or email", async ({ request }) => {
  expect((await request.post("/api/auth/login", { data: {} })).status()).toBe(400);
  expect((await request.post("/api/auth/login", { data: {}, headers: { "Sec-Fetch-Site": "cross-site" } })).status()).toBe(403);
  expect((await request.post("/api/auth/login", { data: "{", headers: { "Content-Type": "application/json" } })).status()).toBe(400);
  expect((await request.get("/api/journalists")).status()).toBe(401);
  expect((await request.get("/api/journalists", { headers: { Authorization: "Bearer invalid" } })).status()).toBe(401);
  expect((await request.post("/api/journalists/invite", { data: { name: "No account", email: "nobody@example.test" } })).status()).toBe(401);
  expect((await request.post("/api/journalists/set-password", { data: { token: "", password: "short" } })).status()).toBe(400);
  expect((await request.post("/api/newsletter/subscribe", { data: {} })).status()).toBe(400);
  expect((await request.post("/api/auth/logout", { headers: { Origin: "https://other.example.test" } })).status()).toBe(403);
  expect((await request.post("/api/auth/logout", { headers: { "Sec-Fetch-Site": "cross-site" } })).status()).toBe(403);
  const logout = await request.post("/api/auth/logout");
  expect(logout.status()).toBe(200);
  expect(logout.headers()["set-cookie"]).toContain("Max-Age=0");
});

test("login errors, password validation and newsletter status remain interactive", async ({ page }) => {
  await page.route("**/api/auth/login", route => route.fulfill({ status: 401, json: { message: "Invalid email or password" } }));
  await page.goto("/login");
  await page.locator('#email').fill("nobody@example.test");
  await page.locator('input[type="password"]').fill("test-only-password");
  await page.locator('main form button[type="submit"]').click();
  await expect(page.getByText("Invalid email or password", { exact: true })).toBeVisible();
  await page.goto("/set-password?token=fake-test-token");
  const passwords = page.locator('input[type="password"]');
  await passwords.nth(0).fill("A-long-test-password");
  await passwords.nth(1).fill("A-different-password");
  await page.locator('form button[type="submit"]').first().click();
  await expect(page.getByText("Passwords do not match.", { exact: true })).toBeVisible();
  await page.goto("/subscribe");
  const form = page.locator("#newsletter-form form");
  await form.locator('input[type="email"]').fill("nobody@example.test");
  await form.locator('button[type="submit"]').click();
  await expect(form.getByRole("status")).toContainText("If this address is eligible", { timeout: 12000 });
});
