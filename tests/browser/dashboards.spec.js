import fs from "node:fs";
import { test, expect } from "@playwright/test";

const password = "Browser-test-password-123";
test.beforeEach(async ({ page }) => {
  await page.route("https://fonts.googleapis.com/**", route => route.abort());
  await page.route("https://fonts.gstatic.com/**", route => route.abort());
});

async function login(page, email) {
  await page.goto("/login");
  // A working password toggle confirms the login form has hydrated.
  await expect(async () => {
    const show = page.getByRole("button", { name: "Show password", exact: true });
    if (await show.isVisible()) await show.click();
    await expect(page.getByRole("button", { name: "Hide password", exact: true })).toBeVisible({ timeout: 400 });
  }).toPass({ timeout: 10000 });
  await page.getByRole("button", { name: "Hide password", exact: true }).click();
  await page.locator("#email").fill(email);
  await page.locator('input[type="password"]').fill(password);
  await page.locator('main form button[type="submit"]').click();
}

test("admin role routing, live article overview, journalist listing/invitation and logout", async ({ page }) => {
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await login(page, "admin@example.test");
  await expect(page).toHaveURL(/\/admin\/dashboard$/);
  await expect(page.getByText("Admin Workspace", { exact: true })).toBeVisible();
  await page.screenshot({ path: ".recovery/verification/admin-desktop.png", fullPage: true });
  expect(await page.evaluate(() => Boolean(sessionStorage.getItem("adminToken")))).toBe(true);
  await page.goto("/journalist/dashboard");
  await expect(page).toHaveURL(/\/admin\/dashboard$/);
  await page.getByRole("button", { name: "Journalists", exact: true }).click();
  await expect(page.getByText("writer@example.test", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /Add Journalist/i }).click();
  const form = page.locator("form").filter({ has: page.locator('input[type="email"]') }).first();
  await form.locator('input[type="text"]').fill("Invited Test Writer");
  await form.locator('input[type="email"]').fill("invited@example.test");
  await form.locator('button[type="submit"]').click();
  await expect(page.getByText("invited@example.test", { exact: true })).toBeVisible();
  // Mail was captured by the explicit fake SMTP preload, never sent.
  const mail = JSON.parse(fs.readFileSync(".tmp-browser-mail.json", "utf8"));
  expect(mail.to).toBe("invited@example.test");
  const setupUrl = mail.text.split("\n").find(line => line.startsWith("http"));
  const token = new URL(setupUrl).searchParams.get("token");
  const activate = await page.request.post("/api/journalists/set-password", { data: { token, password } });
  expect(activate.status()).toBe(200);
  expect((await page.request.post("/api/journalists/set-password", { data: { token, password } })).status()).toBe(400);
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await expect(page.getByRole("region", { name: "Article statistics" }).getByRole("heading")).toHaveCount(7);
  await expect(page.getByRole("heading", { name: "Recent Submissions" })).toBeVisible();
  await page.getByRole("button", { name: /Log\s?out/i }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/admin/dashboard");
  await expect(page).toHaveURL(/\/login$/);
  expect(errors).toEqual([]);
});

test("journalist role routing, article search, mobile dashboard menu and logout", async ({ page }) => {
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await login(page, "writer@example.test");
  await expect(page).toHaveURL(/\/journalist\/dashboard$/);
  await expect(page.getByText("Journalist Workspace", { exact: true }).last()).toBeVisible();
  await page.goto("/admin/dashboard");
  await expect(page).toHaveURL(/\/journalist\/dashboard$/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  await page.getByPlaceholder(/Search/i).fill("no-such-article-unique");
  await page.getByRole("button", { name: "Search my articles", exact: true }).click();
  await expect(page.getByText("No articles match these filters.")).toBeVisible();
  await page.getByPlaceholder(/Search/i).fill("");
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await page.screenshot({ path: ".recovery/verification/journalist-desktop.png", fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  await page.screenshot({ path: ".recovery/verification/journalist-mobile.png", fullPage: true });
  await page.getByRole("button", { name: "Create New Article", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Article title" })).toBeVisible();
  // The dashboard's original mobile sidebar button is separate from public nav.
  const menu = page.getByRole("button", { name: "Open sidebar", exact: true });
  await menu.click();
  await page.getByRole("button", { name: /Log\s?out/i }).click();
  await expect(page).toHaveURL(/\/login$/);
  expect(errors).toEqual([]);
});
