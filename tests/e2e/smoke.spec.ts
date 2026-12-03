import { expect, test } from "@playwright/test";

test("トップページが表示される", async ({ page }) => {
  const res = await page.goto("/");
  expect(res?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("久米 蒼輝");
});
