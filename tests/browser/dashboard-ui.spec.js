import { mkdir } from "node:fs/promises";
import { test, expect } from "@playwright/test";

const phase = process.env.DAILY_BRIEF_DASHBOARD_CAPTURE;
const directory = ".recovery/ui-improvements-8.2.3";
const widths = [320, 375, 390, 430, 640, 768, 1024, 1280, 1440, 1920];
const date = "2026-12-06T09:00:00.000Z";
const title = "Hearthmere council reviews the East Quay ferry timetable as traders call for a new plan for passengers and accessibility";
const writer = { id: "222222222222222222222222", name: "Fictional Hearthmere Regional Correspondent With a Long Name",
  email: "hearthmere-correspondent-with-a-long-newsroom-address@example.test", invitationStatus: "Active", createdAt: date };
const story = { id: "444444444444444444444444", title, author: writer.id, category: "World", createdAt: date, updatedAt: date,
  submittedAt: date, adminFeedback: "Confirm the timetable with the ferry operator before resubmitting." };

async function screenshot(page, name) {
  if (!["before", "after"].includes(phase)) return;
  await mkdir(directory, { recursive: true });
  await page.screenshot({ path: `${directory}/${phase}-${name}.png` });
}

async function openWorkspace(page, role) {
  await page.route(/^https:\/\//, route => route.abort());
  const login = await page.request.post("/api/auth/login", { data: {
    email: role === "admin" ? "admin@example.test" : "writer@example.test", password: "Browser-test-password-123",
  } });
  expect(login.status()).toBe(200);
  const { token } = await login.json();
  await page.addInitScript(({ role, token }) => sessionStorage.setItem(`${role}Token`, token), { role, token });
  await page.goto(`/${role}/dashboard`);
  await expect(page.getByRole("button", { name: "Dashboard", exact: true })).toBeVisible();
}

for (const role of ["journalist", "admin"]) {
  test(`${role} dashboard keeps narrow article actions visible and preserves desktop tables`, async ({ page }) => {
    test.setTimeout(120000);
    const admin = role === "admin";
    const article = { ...story, status: admin ? "pending_review" : "changes_requested" };
    let rows = [article];
    let requests = 0;
    await page.route(/\/api\/articles\?/, route => {
      requests++;
      return route.fulfill({ json: { articles: rows, pagination: { page: 1, total: rows.length ? 12345678 : 0, totalPages: rows.length ? 2 : 0 } } });
    });
    await page.route("**/api/journalists", route => route.fulfill({ json: { journalists: [writer] } }));
    await page.setViewportSize({ width: 1440, height: 900 });
    await openWorkspace(page, role);
    const stats = page.getByRole("region", { name: "Article statistics" });
    await expect(stats.getByText("12345678", { exact: true }).first()).toBeVisible();
    await page.setViewportSize({ width: 320, height: 568 });
    await screenshot(page, `${role}-overview-320`);
    if (phase !== "before") {
      expect(await stats.locator("h2").evaluateAll(labels => labels.every(label => label.scrollWidth <= label.clientWidth))).toBe(true);
      const first = await stats.getByRole("heading").nth(0).boundingBox();
      const second = await stats.getByRole("heading").nth(1).boundingBox();
      expect(second.x).toBeGreaterThan(first.x);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole("button", { name: admin ? "News Submissions" : "My Articles", exact: true }).click();
    const label = `${admin ? "Review" : "Edit"} ${title}`;
    const primary = page.getByRole("button", { name: label, exact: true });
    await expect(primary).toHaveCount(1);
    const initialRequests = requests;

    for (const width of widths) {
      await page.setViewportSize({ width, height: width <= 430 ? 568 : 900 });
      if ([320, 1440].includes(width)) await screenshot(page, `${role}-articles-${width}`);
      if (phase === "before") continue;
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await expect(primary).toHaveCount(1);
      if (width <= 768) {
        await expect(page.getByRole("table")).toHaveCount(0);
        await expect(page.getByText(admin ? "Pending Review" : "Changes Requested", { exact: true }).filter({ visible: true })).toBeVisible();
        const box = await primary.boundingBox();
        expect(box.x + box.width).toBeLessThanOrEqual(width);
        expect(box.height).toBeGreaterThanOrEqual(44);
        if (!admin) await expect(page.getByRole("button", { name: `Delete ${title}`, exact: true })).toBeVisible();
      }
      if (width >= 1280) await expect(page.getByRole("table")).toBeVisible();
    }
    expect(requests).toBe(initialRequests);
    if (!admin && phase !== "before") {
      await page.setViewportSize({ width: 320, height: 568 });
      page.once("dialog", dialog => dialog.dismiss());
      const remove = page.getByRole("button", { name: `Delete ${title}` });
      await remove.click();
      await expect(primary).toBeVisible();
      await remove.focus();
      await page.keyboard.press("Shift+Tab");
      await expect(primary).toBeFocused();
      expect(await primary.evaluate(node => getComputedStyle(node).outlineStyle)).not.toBe("none");
    }
    if (admin) {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.getByRole("button", { name: "Journalists", exact: true }).click();
      await expect(page.getByText(writer.email, { exact: true }).filter({ visible: true })).toBeVisible();
      await screenshot(page, "admin-journalists-1440");
      await page.setViewportSize({ width: 320, height: 568 });
      await page.getByText(writer.email, { exact: true }).filter({ visible: true }).scrollIntoViewIfNeeded();
      await screenshot(page, "admin-journalists-320");
      if (phase !== "before") {
        await expect(page.getByText(writer.name, { exact: true }).filter({ visible: true })).toBeVisible();
        await expect(page.getByText("Active", { exact: true }).filter({ visible: true })).toBeVisible();
        expect(await page.getByText(writer.email, { exact: true }).filter({ visible: true }).evaluate(node => node.scrollWidth)).toBeLessThanOrEqual(288);
      }
    } else if (phase !== "before") {
      rows = [];
      await page.getByRole("searchbox", { name: "Search articles" }).fill("unmatched fictional article");
      await page.getByRole("button", { name: "Search", exact: true }).click();
      await expect(page.getByText("No articles match these filters.")).toBeVisible();
    }
  });
}
