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
    // タイトルは「ページ名 — kume」（入口は「kume — Portfolio」）。本名は出さない（#186）
    await expect(page).toHaveTitle(/^(.+ — kume|kume — Portfolio)$/);
    // 共有用の画像（OGP）があり、配信されている
    const og = await page.locator('meta[property="og:image"]').getAttribute("content");
    expect(og).toMatch(/\/og\/.+\.png$/);
    const img = await page.request.get(new URL(og!).pathname);
    expect(img.status()).toBe(200);
    expect(img.headers()["content-type"]).toContain("image/png");

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, "横方向のはみ出し(px)").toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
  });
}
