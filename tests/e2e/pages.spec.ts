import { expect, test } from "@playwright/test";
import { allPages } from "./helpers";

for (const path of allPages) {
  test(`${path} が表示され、横にはみ出さない`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

    const res = await page.goto(path);
    expect(res?.status()).toBe(200);
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page).toHaveTitle(/久米 蒼輝/);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, "横方向のはみ出し(px)").toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
  });
}
