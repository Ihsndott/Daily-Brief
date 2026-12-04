import fs from "node:fs";
import { test, expect } from "@playwright/test";

const email = "browser-reader@example.test";
const title = "Published newsletter browser selection";
const subject = "Browser Daily Brief roundup";
const password = "Browser-test-password-123";
const mailFor = (to, subject) => fs.readFileSync(".tmp-browser-newsletter.jsonl", "utf8").trim().split("\n").filter(Boolean)
  .map(line => JSON.parse(line)).findLast(message => message.to === to && message.subject === subject);
const link = (message, action) => new URL(message.text.match(new RegExp(`http[^\\s]+/newsletter/${action}#token=[A-Za-z0-9_-]+`))[0]);
const nextSubscription = page => page.waitForResponse(response =>
  new URL(response.url()).pathname === "/api/newsletter/subscribe" && response.request().method() === "POST");

test("reader confirms, receives an admin campaign, and explicitly unsubscribes", async ({ page, request }) => {
  test.setTimeout(120000);
  await page.route("https://fonts.googleapis.com/**", route => route.abort());
  await page.route("https://fonts.gstatic.com/**", route => route.abort());
  async function login(address, client = request) {
    const response = await client.post("/api/auth/login", { data: { email: address, password } });
    expect(response.status()).toBe(200);
    return (await response.json()).token;
  }
  const journalist = { Authorization: `Bearer ${await login("writer@example.test")}` };
  const adminToken = await login("admin@example.test", page.request);
  const admin = { Authorization: `Bearer ${adminToken}` };
  const written = await request.post("/api/articles", { headers: journalist, data: {
    title, category: "Politics", summary: "A newsletter browser integration article for public selection.",
    content: "This published article is long enough for browser newsletter and editorial workflow testing.",
  } });
  expect(written.status()).toBe(201);
  const { article } = await written.json();
  const path = `/api/articles/${article.id}`;
  const submitted = (await (await request.post(`${path}/submit`, { headers: journalist })).json()).article;
  const approved = (await (await request.post(`${path}/approve`, { headers: admin, data: { expectedUpdatedAt: submitted.updatedAt } })).json()).article;
  expect((await request.post(`${path}/publish`, { headers: admin, data: { expectedUpdatedAt: approved.updatedAt } })).status()).toBe(200);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/subscribe");
  const form = page.locator("#newsletter-form form");
  const legacyEmail = "browser-missing-consent@example.test";
  const legacy = await request.post("/api/newsletter/subscribe", { data: {
    email: legacyEmail, categories: ["Politics"], frequency: "Weekly",
  } });
  expect(legacy.status()).toBe(400);
  expect((await legacy.json()).message).toBe("Confirm that you want to receive newsletter emails.");
  expect(mailFor(legacyEmail, "Confirm your Daily Brief subscription")).toBeUndefined();
  for (const category of ["Business", "Technology", "World", "Culture", "Sports"]) {
    await form.getByRole("checkbox", { name: category, exact: true }).uncheck();
  }
  await form.getByRole("radio", { name: "Weekly" }).check();
  await form.getByRole("textbox", { name: "Email Address" }).fill(email);
  const signup = nextSubscription(page);
  await form.getByRole("button", { name: "Subscribe to Newsletter" }).click();
  const signupResponse = await signup;
  expect(signupResponse.status()).toBe(202);
  expect(signupResponse.request().postDataJSON()).toEqual({ email, categories: ["Politics"], frequency: "Weekly", consent: true });
  await expect(form.getByRole("status")).toContainText("If this address is eligible", { timeout: 12000 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  const confirmation = link(mailFor(email, "Confirm your Daily Brief subscription"), "confirm");
  const subscriberList = () => request.get(`/api/admin/newsletter/subscribers?q=${encodeURIComponent(email)}`, { headers: admin })
    .then(response => response.json());
  await page.goto(confirmation.href);
  expect((await subscriberList()).subscribers[0].status).toBe("pending");
  await page.getByRole("button", { name: "Confirm Subscription" }).click();
  await expect(page.getByRole("status").filter({ hasText: "subscription is confirmed" })).toBeVisible();
  expect((await subscriberList()).subscribers[0].status).toBe("active");

  await page.goto("/");
  const teaser = page.locator("main").getByRole("form", { name: "Newsletter subscription" });
  const footer = page.locator("footer").getByRole("form", { name: "Newsletter subscription" });
  await teaser.getByRole("textbox").fill("browser-teaser@example.test");
  const teaserSignup = nextSubscription(page);
  await teaser.getByRole("button").click();
  const teaserResponse = await teaserSignup;
  expect(teaserResponse.status()).toBe(202);
  expect(teaserResponse.request().postDataJSON()).toEqual({ email: "browser-teaser@example.test", consent: true });
  await footer.getByRole("textbox").fill("browser-footer@example.test");
  const footerSignup = nextSubscription(page);
  await footer.getByRole("button").click();
  const footerResponse = await footerSignup;
  expect(footerResponse.status()).toBe(202);
  expect(footerResponse.request().postDataJSON()).toEqual({ email: "browser-footer@example.test", consent: true });
  await expect(page.getByText(/If this address is eligible/)).toHaveCount(2, { timeout: 12000 });
  for (const address of ["browser-teaser@example.test", "browser-footer@example.test"]) {
    expect(mailFor(address, "Confirm your Daily Brief subscription")?.to).toBe(address);
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/login");
  await page.evaluate(token => sessionStorage.setItem("adminToken", token), adminToken);
  await page.goto("/admin/dashboard");
  await page.getByRole("button", { name: "Newsletter", exact: true }).click();
  const workspace = page.getByRole("region", { name: "Newsletter workspace" });
  const subscriber = workspace.getByRole("row", { name: new RegExp(email) });
  await expect(subscriber).toContainText("active");
  await workspace.getByRole("button", { name: "Campaigns", exact: true }).click();
  await workspace.getByRole("button", { name: "New Campaign" }).click();
  await workspace.getByRole("textbox", { name: "Email subject" }).fill(subject);
  await workspace.getByRole("textbox", { name: "Newsletter introduction" }).fill("<p>A <strong>verified</strong> collection of Daily Brief news.</p>");
  await workspace.getByRole("checkbox", { name: title }).check();
  await workspace.getByRole("button", { name: "Save Draft" }).click();
  await expect(workspace.getByText("Newsletter draft saved.", { exact: true })).toBeVisible();
  await workspace.getByRole("button", { name: "Preview Newsletter" }).click();
  const preview = workspace.getByRole("region", { name: "Newsletter preview" });
  await expect(preview.getByRole("heading", { name: title })).toBeVisible();
  await expect(preview.locator("strong")).toHaveText("verified");
  await workspace.getByRole("textbox", { name: "Test email address" }).fill("browser-preview@example.test");
  await workspace.getByRole("button", { name: "Send Test Email" }).click();
  await expect(workspace.getByText("The mail server accepted the test email.", { exact: true })).toBeVisible();
  expect(mailFor("browser-preview@example.test", `[Test] ${subject}`).text).toContain(title);
  page.once("dialog", dialog => dialog.accept());
  await workspace.getByRole("button", { name: "Send Newsletter", exact: true }).click();
  await expect(workspace.getByText("Campaign processing finished.", { exact: true })).toBeVisible();
  await expect(workspace.getByRole("region", { name: "Campaign delivery results" })).toContainText("1 accepted by SMTP");
  const sent = mailFor(email, subject);
  expect(sent.to).toBe(email);
  expect(sent.headers["List-Unsubscribe"]).toContain("/newsletter/unsubscribe#token=");
  expect(mailFor("browser-teaser@example.test", subject)).toBeUndefined();
  const removal = link(sent, "unsubscribe");
  await page.goto(removal.href);
  expect((await subscriberList()).subscribers[0].status).toBe("active");
  await page.getByRole("button", { name: "Confirm Unsubscribe" }).click();
  await expect(page.getByText("You are unsubscribed from Daily Brief newsletters.", { exact: true })).toBeVisible();
  expect((await subscriberList()).subscribers[0].status).toBe("unsubscribed");
});
