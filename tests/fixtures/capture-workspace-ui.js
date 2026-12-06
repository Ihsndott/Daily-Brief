import { mkdir } from "node:fs/promises";

import { expect } from "@playwright/test";

export async function captureWorkspace(locator, name) {
  const phase = process.env.DAILY_BRIEF_STAGE824_CAPTURE;
  if (phase !== "before" && phase !== "after") return;
  const page = locator.page();
  const original = page.viewportSize();
  const directory = ".recovery/ui-improvements-8.2.4";
  await mkdir(directory, { recursive: true });
  try {
    for (const width of [390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const show = locator.getByRole("button", { name: /^(Show tools|Show assistant)$/ });
      if (await show.isVisible()) await show.click();
      if (phase === "after") {
        expect(await page.evaluate(() => document.documentElement.scrollWidth), `${name} at ${width}px`).toBeLessThanOrEqual(width);
      }
      await locator.screenshot({ path: `${directory}/${phase}-${name}-${width}.png` });
    }
  } finally {
    await page.setViewportSize(original);
  }
}
