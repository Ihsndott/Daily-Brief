import { expect, test } from "@playwright/test";
import jwt from "jsonwebtoken";

const roles = [
  { path: "/admin/dashboard", email: "admin@example.test", key: "adminToken", section: "News Submissions", region: "Article management", id: "111111111111111111111111", role: "Admin" },
  { path: "/journalist/dashboard", email: "writer@example.test", key: "journalistToken", section: "My Articles", region: "Article results", id: "222222222222222222222222", role: "Journalist" },
];

async function signIn(page, role) {
  await page.goto("/login");
  await page.locator("#email").fill(role.email);
  await page.locator('input[type="password"]').fill("Browser-test-password-123");
  await page.locator('main form button[type="submit"]').click();
  await expect(page).toHaveURL(new RegExp(`${role.path}$`));
  await expect(page.getByRole("region", { name: "Article statistics" })).toBeVisible();
}

async function deadline(page, key) {
  return page.evaluate(storageKey => {
    const token = sessionStorage.getItem(storageKey);
    return token ? JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).exp * 1000 : 0;
  }, key);
}

for (const role of roles) {
  test(`${role.role} restores the tab session, survives inactivity and refresh, then warns and expires`, async ({ page, context }) => {
    test.setTimeout(90_000);
    await context.route("https://fonts.googleapis.com/**", route => route.abort());
    await context.route("https://fonts.gstatic.com/**", route => route.abort());
    await signIn(page, role);
    const expires = await deadline(page, role.key);
    expect(expires).toBeGreaterThan(Date.now());
    const cookie = (await context.cookies()).find(item => item.name === "dailyBriefSession");
    expect(cookie).toMatchObject({ httpOnly: true, sameSite: "Lax", secure: true });
    expect(Math.abs(cookie.expires * 1000 - expires)).toBeLessThan(3000);

    const fresh = await context.newPage();
    const restored = fresh.waitForResponse(response => response.url().endsWith("/api/auth/session") && response.request().method() === "POST", { timeout: 8000 });
    await fresh.goto(role.path);
    expect((await restored).status()).toBe(200);
    await expect(fresh.getByRole("region", { name: "Article statistics" })).toBeVisible();
    expect(await deadline(fresh, role.key)).toBe(expires);
    await fresh.close();

    await page.clock.install();
    await page.clock.fastForward(10 * 60 * 1000);
    await page.getByRole("button", { name: role.section, exact: true }).click();
    const section = role.role === "Admin" ? page.getByRole("region", { name: role.region, exact: true })
      : page.getByRole("searchbox", { name: "Search articles", exact: true });
    await expect(section).toBeVisible();
    await page.reload();
    await expect(page).toHaveURL(new RegExp(`${role.path}$`));
    await expect(page.getByRole("region", { name: "Article statistics" })).toBeVisible();
    expect(await deadline(page, role.key)).toBe(expires);
    const warning = page.getByText(/Your session expires within five minutes/);
    await expect(warning).toBeHidden();
    await page.clock.fastForward(expires - await page.evaluate(() => Date.now()) - (5 * 60 * 1000) + 1000);
    await expect(warning).toBeVisible();
    await page.clock.fastForward(expires - await page.evaluate(() => Date.now()) + 1000);
    await expect(page).toHaveURL(/\/login\?expired=1$/);
    await expect(page.getByText("Your session has expired. Please log in again.", { exact: true })).toBeVisible();
    expect(await deadline(page, role.key)).toBe(0);
  });

  test(`${role.role} logout clears the cookie and open tabs; the server rejects expired JWTs`, async ({ page, context }) => {
    await context.route("https://fonts.googleapis.com/**", route => route.abort());
    await context.route("https://fonts.gstatic.com/**", route => route.abort());
    await signIn(page, role);
    const fresh = await context.newPage();
    await fresh.goto(role.path);
    await expect.poll(() => deadline(fresh, role.key)).toBeGreaterThan(Date.now());
    await page.getByRole("button", { name: "Logout", exact: true }).click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(fresh).toHaveURL(/\/login$/);
    expect(await deadline(page, role.key)).toBe(0);
    expect(await deadline(fresh, role.key)).toBe(0);
    expect((await context.cookies()).some(cookie => cookie.name === "dailyBriefSession")).toBe(false);
    await fresh.goto(role.path);
    await expect(fresh).toHaveURL(/\/login$/);

    const expired = jwt.sign({ userId: role.id, role: role.role }, "browser-test-only-jwt-secret", { expiresIn: -1, algorithm: "HS256" });
    await context.addCookies([{ name: "dailyBriefSession", value: expired, url: "http://127.0.0.1:3001", httpOnly: true, sameSite: "Lax" }]);
    await page.goto(role.path);
    await expect(page).toHaveURL(/\/login\?expired=1$/);
    await expect(page.getByText("Your session has expired. Please log in again.", { exact: true })).toBeVisible();
    expect((await page.request.get("/api/auth/session", { headers: { Authorization: `Bearer ${expired}` } })).status()).toBe(401);
  });
}
