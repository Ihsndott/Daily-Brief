import { test, expect } from "@playwright/test";

const password = "Browser-test-password-123";
const pagination = { page: 1, limit: 10, total: 0, totalPages: 0 };

async function openWorkspace(page, role, email) {
  await page.route("https://fonts.googleapis.com/**", route => route.abort());
  await page.route("https://fonts.gstatic.com/**", route => route.abort());
  await page.setViewportSize({ width: 1440, height: 900 });
  const login = await page.request.post("/api/auth/login", { data: { email, password } });
  expect(login.status()).toBe(200);
  const { token } = await login.json();
  await page.goto("/login");
  await page.evaluate(({ role, token }) => sessionStorage.setItem(`${role}Token`, token), { role, token });
  await page.goto(`/${role}/dashboard`);
  await expect(page).toHaveURL(new RegExp(`/${role}/dashboard$`));
}

async function verifyLoadingAndRetry(page, { endpoint, open, loading, retry, empty, result }) {
  const gate = Promise.withResolvers();
  let attempts = 0;
  const intercept = async route => {
    if (++attempts === 1) {
      await gate.promise;
      await route.fulfill({ status: 503, json: { message: "The workspace is temporarily unavailable." } });
    } else await route.fulfill({ json: result });
  };
  await page.route(endpoint, intercept);
  try {
    await open();
    await expect(page.getByText(loading, { exact: true })).toBeVisible();
    gate.resolve();
    await expect(page.getByText("The workspace is temporarily unavailable.", { exact: false })).toBeVisible();
    await page.getByRole("button", { name: retry, exact: true }).click();
    await expect(page.getByText(empty, { exact: true })).toBeVisible();
  } finally {
    gate.resolve();
    await page.unroute(endpoint, intercept);
  }
}

test("journalist article list recovers from a failed load and displays an empty result", async ({ page }) => {
  await openWorkspace(page, "journalist", "writer@example.test");
  await verifyLoadingAndRetry(page, {
    endpoint: /\/api\/articles\?page=1&limit=10$/,
    open: () => page.getByRole("button", { name: "My Articles", exact: true }).click(),
    loading: "Loading articles…", retry: "Reload articles", empty: "No articles match these filters.",
    result: { articles: [], pagination },
  });
});

test("admin journalist and newsletter workspaces handle empty data and retry subscriber loading", async ({ page }) => {
  await openWorkspace(page, "admin", "admin@example.test");
  await page.route("**/api/journalists", route => route.fulfill({ json: { journalists: [] } }));
  await page.getByRole("button", { name: "Journalists", exact: true }).click();
  await expect(page.getByText("No journalist accounts found.", { exact: true })).toBeVisible();
  await verifyLoadingAndRetry(page, {
    endpoint: /\/api\/admin\/newsletter\/subscribers\?page=1$/,
    open: () => page.getByRole("button", { name: "Newsletter", exact: true }).click(),
    loading: "Loading subscribers…", retry: "Retry", empty: "No subscribers match these filters.",
    result: { subscribers: [], pagination },
  });
});
