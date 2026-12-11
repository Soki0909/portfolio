import { expect, test, type Page } from "@playwright/test";

/** キャラクターの表示・非表示（#264）：ワンタップの切り替え、保存、ページを移っても続く、入口でも切り替えられる */

const button = (page: Page) => page.locator("[data-character-button]:visible").first();
const companion = (page: Page) => page.locator("[data-companion]");

test("押すと消え、ページを移っても再読み込みしても消えたまま。もう一度押すと戻ってくる", async ({
  page,
}) => {
  await page.goto("/works");
  await expect(companion(page)).toHaveClass(/is-on/);
  await expect(button(page)).toHaveAttribute("aria-pressed", "true");
  await button(page).click();
  await expect(page.locator("html")).toHaveAttribute("data-character", "off");
  await expect(companion(page)).toBeHidden();
  await expect(page.locator("[data-buddy]").first()).toBeHidden();
  await expect(button(page)).toHaveAttribute("aria-pressed", "false");
  expect(await page.evaluate(() => localStorage.getItem("kume-character"))).toBe("off");

  await page.goto("/about");
  await expect(page.locator("html")).toHaveAttribute("data-character", "off");
  await expect(companion(page)).toBeHidden();
  await page.reload();
  await expect(companion(page)).toBeHidden();
  // 消したまま開いたページでは動き出さない
  await page.waitForTimeout(1500);
  await expect(companion(page)).not.toHaveClass(/is-on/);

  await button(page).click();
  await expect(page.locator("html")).not.toHaveAttribute("data-character");
  await expect(companion(page)).toHaveClass(/is-on/, { timeout: 8000 });
  await expect(companion(page)).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("kume-character"))).toBeNull();
});

test("入口でも切り替えられ、押しても Home へは進まない", async ({ page }) => {
  await page.goto("/");
  await button(page).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator("html")).toHaveAttribute("data-character", "off");
  await expect(companion(page)).toBeHidden();
  await page.getByRole("link", { name: /Open/ }).click();
  await expect(page).toHaveURL(/\/home$/);
  await expect(companion(page)).toBeHidden();
});
